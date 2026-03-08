export class UserService {
    #storageKey = 'ew-academy-users';

    async getDefaultUsers() {
        const response = await fetch('http://localhost:3010/users');
        const users = await response.json();
        this.#setStorage(users);
        console.log(users);
        return users;
    }

    async getUsers() {

        const users = await this.getDefaultUsers();

        const usersWithPurchases = await Promise.all(
            users.map(user => this.getUserById(user.id))
        );

        return usersWithPurchases;
    }

    async getUserById(userId) {
        const response = await fetch(`http://localhost:3010/users/${userId}`);
        return await response.json();
    }

    async updateUser(user) {
        const users = this.#getStorage();
        const userIndex = users.findIndex(u => u.id === user.id);

        users[userIndex] = { ...users[userIndex], ...user };
        this.#setStorage(users);

        return users[userIndex];
    }

    async addUser(user) {
        const users = this.#getStorage();
        this.#setStorage([user, ...users]);
    }

    #getStorage() {
        const data = sessionStorage.getItem(this.#storageKey);
        return data ? JSON.parse(data) : [];
    }

    #setStorage(data) {
        sessionStorage.setItem(this.#storageKey, JSON.stringify(data));
    }

    async removePurchase(userId, animeId) {

        await fetch(`http://localhost:3010/user_watchlist`, {
            method: "DELETE",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                user_id: userId,
                anime_id: animeId
            })
        });
    }

    async addPurchase(userId, animeId) {

        await fetch(`http://localhost:3010/user_watchlist`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                user_id: userId,
                anime_id: animeId
            })
        });
    }

}
