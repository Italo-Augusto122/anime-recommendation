import { View } from './View.js';

export class UserView extends View {
    #userSelect = document.querySelector('#userSelect');
    #userAge = document.querySelector('#userAge');
    #pastPurchasesList = document.querySelector('#pastPurchasesList');

    #purchaseTemplate;
    #onUserSelect;
    #onPurchaseRemove;
    #pastPurchaseElements = [];

    #currentPage = 1;
    #itemsPerPage = 6;
    #allPurchases = [];

    constructor() {
        super();
        this.init();
    }

    async init() {
        this.#purchaseTemplate = await this.loadTemplate('./src/view/templates/past-purchase.html');
        this.attachUserSelectListener();
    }

    registerUserSelectCallback(callback) {
        this.#onUserSelect = callback;
    }

    registerPurchaseRemoveCallback(callback) {
        this.#onPurchaseRemove = callback;
    }

    renderUserOptions(users) {
        const options = users.map(user => {
            return `<option value="${user.id}">${user.nome}</option>`;
        }).join('');

        this.#userSelect.innerHTML += options;
    }

    renderUserDetails(user) {
        this.#userAge.value = user.idade;
    }

    renderPastPurchases(pastPurchases) {
        if (!this.#purchaseTemplate) return;

        if (!pastPurchases || pastPurchases.length === 0) {
            this.#pastPurchasesList.innerHTML = '<p>No past purchases found.</p>';
            return;
        }

        this.#allPurchases = pastPurchases;
        this.#currentPage = 1;

        this.renderPage();
    }

    renderPage() {

        const start = (this.#currentPage - 1) * this.#itemsPerPage;
        const end = start + this.#itemsPerPage;

        const pageItems = this.#allPurchases.slice(start, end);

        const html = pageItems.map(product => {
            return this.replaceTemplate(this.#purchaseTemplate, {
                ...product
            });
        }).join('');

        this.#pastPurchasesList.innerHTML = html + this.renderPagination();

        this.attachPurchaseClickHandlers();
        this.attachPaginationListeners();
    }

    renderPagination() {

        const totalPages = Math.ceil(this.#allPurchases.length / this.#itemsPerPage);

        return `
        <div class="d-flex justify-content-between mt-3">
            <button id="prevPage" class="btn btn-sm btn-secondary" 
                ${this.#currentPage === 1 ? "disabled" : ""}>
                Previous
            </button>

            <span>Page ${this.#currentPage} of ${totalPages}</span>

            <button id="nextPage" class="btn btn-sm btn-secondary"
                ${this.#currentPage === totalPages ? "disabled" : ""}>
                Next
            </button>
        </div>
    `;
    }

    addPastPurchase(product) {

        if (this.#pastPurchasesList.innerHTML.includes('No past purchases found')) {
            this.#pastPurchasesList.innerHTML = '';
        }

        const purchaseHtml = this.replaceTemplate(this.#purchaseTemplate, {
            ...product,
            product: encodeURIComponent(JSON.stringify(product))
        });

        this.#pastPurchasesList.insertAdjacentHTML('afterbegin', purchaseHtml);

        const newPurchase = this.#pastPurchasesList.firstElementChild.querySelector('.past-purchase');
        newPurchase.classList.add('past-purchase-highlight');

        setTimeout(() => {
            newPurchase.classList.remove('past-purchase-highlight');
        }, 1000);

        this.attachPurchaseClickHandlers();
    }

    attachUserSelectListener() {
        this.#userSelect.addEventListener('change', (event) => {
            const userId = event.target.value ? Number(event.target.value) : null;

            if (userId) {
                if (this.#onUserSelect) {
                    this.#onUserSelect(userId);
                }
            } else {
                this.#userAge.value = '';
                this.#pastPurchasesList.innerHTML = '';
            }
        });
    }

    attachPurchaseClickHandlers() {

        this.#pastPurchasesList.onclick = (event) => {

            const removeBtn = event.target.closest('.bi-x-circle');

            if (!removeBtn) return;

            const purchaseElement = removeBtn.closest('.past-purchase');

            const animeId = Number(purchaseElement.dataset.animeId);
            const userId = this.getSelectedUserId();
            const element = purchaseElement.closest('.col-md-6');

            if (this.#onPurchaseRemove) {
                this.#onPurchaseRemove({ element, userId, animeId });
            }

            element.style.transition = 'opacity 0.5s ease';
            element.style.opacity = '0';

            setTimeout(() => {
                element.remove();

                if (document.querySelectorAll('.past-purchase').length === 0) {
                    this.renderPastPurchases([]);
                }

            }, 500);
        };
    }

    attachPaginationListeners() {

        const prev = document.querySelector("#prevPage");
        const next = document.querySelector("#nextPage");

        if (prev) {
            prev.onclick = () => {
                this.#currentPage--;
                this.renderPage();
            };
        }

        if (next) {
            next.onclick = () => {
                this.#currentPage++;
                this.renderPage();
            };
        }
    }

    getSelectedUserId() {
        return this.#userSelect.value ? Number(this.#userSelect.value) : null;
    }
}
