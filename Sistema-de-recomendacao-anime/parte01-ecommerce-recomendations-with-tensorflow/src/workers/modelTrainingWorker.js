import 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js';
import { workerEvents } from '../events/constants.js';
let _globalCtx = {};
let _model = null;

const WEIGHTS = {
    category: 0.4,
    color: 0.3,
    price: 0.2,
    age: 0.1
}

// 🔢 Normalize continuous values (price, age) to 0–1 range
// Why? Keeps all features balanced so no one dominates training
// Formula: (val - min) / (max - min)
// Example: price=129.99, minPrice=39.99, maxPrice=199.99 → 0.56
const normalize = (value, min, max) => (value - min) / ((max - min) || 1)

function makeContext(products, users) {
    const ages = users.map(u => u.age)
    const prices = products.map(p => p.price)

    const minAge = Math.min(...ages)
    const maxAge = Math.max(...ages)

    const maxPrice = Math.max(...prices)
    const minPrice = Math.min(...prices)

    const colors = [...new Set(products.map(p => p.color))]
    const categories = [...new Set(products.map(p => p.category))]

    const colorsIndex = Object.fromEntries(
        colors.map((color, index) => {
            return [color, index]
        })
    )
    const categoriesIndex = Object.fromEntries(
        categories.map((category, index) => {
            return [category, index]
        })
    )

    // computar a média de idade dos comprador por produto
    // (ajuda a personalizar)
    const midAge = (minAge + maxAge) / 2
    const ageSums = {}
    const ageCounts = {}

    users.forEach(user => {
        user.purchases.forEach(p => {
            ageSums[p.name] = (ageSums[p.name] || 0) + user.age
            ageCounts[p.name] = (ageCounts[p.name] || 0) + 1
        })
    })

    const productsAvgAgeNorm = Object.fromEntries(
        products.map(products => {
            const avg = ageCounts[products.name] ?
                ageSums[products.name] / ageCounts[products.name] :
                midAge

            return [products.name, normalize(avg, minAge, maxAge)]
        })
    )

    return {
        products,
        users,
        colorsIndex,
        categoriesIndex,
        productsAvgAgeNorm,
        minAge,
        maxAge,
        minPrice,
        maxPrice,
        numCategories: categories.length,
        numColors: colors.length,
        // price + age + colors + categories
        dimentions: 2 + categories.length + colors.length
    }
}

const oneHotWeighted = (index, length, weight) =>
    tf.oneHot(index, length).cast('float32').mul(weight)

function encodeProduct(products, context) {
    const price = tf.tensor1d([
        normalize(
            products.price,
            context.minPrice,
            context.maxPrice
        ) * WEIGHTS.price
    ])

    const age = tf.tensor1d([
        (
            context.productsAvgAgeNorm[products.name] ?? 0.5
        ) * WEIGHTS.age
    ])

    const category = oneHotWeighted(
        context.categoriesIndex[products.category],
        context.numCategories,
        WEIGHTS.category
    )

    const color = oneHotWeighted(
        context.colorsIndex[products.color],
        context.numColors,
        WEIGHTS.color
    )

    return tf.concat1d(
        [price, age, category, color]
    )
}

function encodeUser(user, context) {
    if (user.purchases.length) {
        return tf.stack(
            user.purchases.map(
                products => encodeProduct(products, context)
            )
        ).mean(0)
            .reshape([
                1,
                context.dimentions
            ])
    }

    return tf.concat1d(
        [
        tf.zeros([1]), // preço é ignorado
        tf.tensor1d([
            normalize(user.age, context.minAge, context.maxAge)
            * WEIGHTS.age
        ]),
        tf.zeros([context.numCategories]), // categoria ignorada
        tf.zeros([context.numColors]) // cores ignoradas
        ]
    ).reshape([1, context.dimentions])
}

function createTrainingData(context) {
    const inputs = []
    const labels = []
    context.users
    .filter(u => u.purchases.length)
    .forEach(user => {
        const userVector = encodeUser(user, context).dataSync()
        context.products.forEach(product => {
            const productVector = encodeProduct(product, context).dataSync()

            const label = user.purchases.some(
                purchase => purchase.name === product.name ?
                1 :
                0
            )
            // combinar user + product
            inputs.push([...userVector, ...productVector])
            labels.push(label)
        })
    })

    return {
        xs: tf.tensor2d(inputs),
        ys: tf.tensor2d(labels, [labels.length, 1]),
        inputDimention: context.dimentions * 2
        // tamanho = userVector + product
    }
}

async function configureNeuralNetAndTrain(trainData) {

    const model = tf.sequential()

    model.add(
        tf.layers.dense({
            inputShape: [trainData.inputDimention],
            units: 128,
            activation: 'relu'
        })
    )

    model.add(
        tf.layers.dense({
            units: 64,
            activation: 'relu'
        })
    )

    model.add(
        tf.layers.dense({
            units: 32,
            activation: 'relu'
        })
    )

    model.add(
        tf.layers.dense({ units: 1, activation: 'sigmoid' })
    )

    model.compile({
        optimizer: tf.train.adam(0.01),
        loss: 'binaryCrossentropy',
        metrics: ['accuracy']
    })

    await model.fit(trainData.xs, trainData.ys, {
        epochs: 100,
        batchSize: 32,
        suffle: true,
        callbacks: {
            onEpochEnd: (epoch, logs) => {
                postMessage({ 
                    type: workerEvents.trainingLog, 
                    epoch: epoch,
                    loss: logs.loss,
                    accuracy: logs.acc
                });
            }
        }
    })
    return model;
}

async function trainModel({ users }) {
    console.log('Training model with users:', users);
    postMessage({ type: workerEvents.progressUpdate, progress: { progress: 1 } });
    const products = await (await fetch('/data/products.json')).json()

    const context = makeContext(products, users)
    context.productsVectors = products.map(products => {
        return {
            name: products.name,
            meta: { ...products },
            vector: encodeProduct(products, context).dataSync()
        }
    })

    _globalCtx = context

    const trainData = createTrainingData(context)
    
    _model = await configureNeuralNetAndTrain(trainData)

    postMessage({ type: workerEvents.progressUpdate, progress: { progress: 100 } });
    postMessage({ type: workerEvents.trainingComplete });
}
function recommend({ user }) {
    if (!_model) return;
    const context = _globalCtx
    // Converta o user fornecido no vetor de features codificadas
    // (preço ignorado, idade normalizada, categorias one-hot, cores one-hot)
    // Isso transforma as informações do user no mesmo formato numérico
    // que foi usado para treinar modelo
    const userVector = encodeUser(user, context).dataSync()

    // Em aplicações reais:
    // Armazene todos os vetores de produtos em um banco de dados vetorial (como Postgres, Neo4j ou Pinecone)
    // Consulta: Encontre os 200 produtos mais proximos do vetor do usuário
    // Execute _model.predict() apenas nesses produtos

    // Crie pares de entrada: para cada produto, concatene o vetor do usuário
    // com o vetor codificado do produto.
    // Por que? O modelo prevê o "score de compatibilidade" para cada par (usuário, produto)

    const inputs = context.productsVectors.map(({vector}) => {
        return [ ...userVector, ...vector]
    })

    // Converta todos esses pates (usuário, produto) em um único tensor.
    // Formato: [numProdutos, inputDim]
    const inputTensor = tf.tensor2d(inputs)

    // Rode a rede neural treinada em todos os pares (usuário, produto) de uma vez.
    // O resultado é uma pontuação para cada produto entre 0 e 1.
    // Quanto maior, maior a probabilidade do usuário querer aquele produto.
    const predictions = _model.predict(inputTensor)

    // Extraia as pontuações para um JS normal
    const scores = predictions.dataSync()
    const recommendations = context.productsVectors.map((item, index) => {
        return {
            ...item.meta,
            name: item.name,
            score: scores[index] // previsão do modelo para este produto
        }
    })
    const sortedItems = recommendations.sort((a, b) => b.score - a.score)

    // Envie a lista ordenada de produtos recomendados
    // para a thread principal (a UI pode exibi-los agora)
    postMessage({
        type: workedEvents.recommend,
        user,
        recommendations: sortedItems
    })

}
const handlers = {
    [workerEvents.trainModel]: trainModel,
    [workerEvents.recommend]: recommend,
};

self.onmessage = e => {
    const { action, ...data } = e.data;
    if (handlers[action]) handlers[action](data);
};
