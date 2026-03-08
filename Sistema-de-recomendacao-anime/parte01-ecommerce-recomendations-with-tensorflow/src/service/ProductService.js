export class ProductService {
    async getProducts() {
        const response = await fetch('http://localhost:3010/animes');
        return await response.json();
    }

    async getProductById(id) {
        const response = await fetch(`http://localhost:3010/animes/${id}`);
        return await response.json();
    }

    async getProductsByIds(ids) {
        const products = await this.getProducts();
        return products.filter(product => ids.includes(product.mal_id));
    }
}
