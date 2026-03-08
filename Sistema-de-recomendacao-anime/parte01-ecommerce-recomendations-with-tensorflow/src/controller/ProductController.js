export class ProductController {
    #productView;
    #currentUser = null;
    #events;
    #productService;
    #currentPage = 1;
    #allProducts = [];
    #itemsPerPage = 20;
    constructor({
        productView,
        events,
        productService
    }) {
        this.#productView = productView;
        this.#productService = productService;
        this.#events = events;
        this.init();
    }

    static init(deps) {
        return new ProductController(deps);
    }

    async init() {
        this.setupCallbacks();
        this.setupEventListeners();
        this.setupScrollListener();

        this.#allProducts = await this.#productService.getProducts();
        this.#currentPage = 1;
        this.#itemsPerPage = 20;

        this.appendNextPage();
    }

    setupEventListeners() {

        this.#events.onUserSelected((user) => {
            this.#currentUser = user;
            this.#productView.onUserSelected(user);
            this.#events.dispatchRecommend(user)
        })

        this.#events.onRecommendationsReady(({ recommendations }) => {
            this.#productView.render(recommendations, false);
        });
    }

    setupCallbacks() {
        this.#productView.registerBuyProductCallback(this.handleBuyProduct.bind(this));
    }

    setupScrollListener() {
        window.addEventListener('scroll', () => {
            if (window.innerHeight + window.scrollY >= document.body.offsetHeight - 200) {
                this.#currentPage++;
                this.appendNextPage();
            }
        });
    }

    async handleBuyProduct(animeId) {
        const user = this.#currentUser;
        this.#events.dispatchPurchaseAdded({ user, animeId });
    }

    appendNextPage() {
        const start = (this.#currentPage - 1) * this.#itemsPerPage;
        const end = start + this.#itemsPerPage;

        const paginated = this.#allProducts.slice(start, end);
        this.#productView.append(paginated);
    }

}
