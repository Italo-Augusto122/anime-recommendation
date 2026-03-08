import express from "express";
import pkg from "pg";
import cors from "cors";

const { Pool } = pkg;

const app = express();
app.use(cors());
app.use(express.json());

const pool = new Pool({
    host: "localhost",
    port: 5444,
    user: "postgres",
    password: "postgres",
    database: "anime_recommendation"
});

app.get("/animes", async (req, res) => {
    const result = await pool.query("SELECT * FROM animes LIMIT 50");
    res.json(result.rows);
});

app.get("/animes/:id", async (req, res) => {
    const result = await pool.query(
        "SELECT * FROM animes WHERE mal_id = $1",
        [req.params.id]
    );

    res.json(result.rows[0]);
});

app.get("/users", async (req, res) => {
    const result = await pool.query("SELECT * FROM users LIMIT 50");
    res.json(result.rows);
});

app.get("/users/:id", async (req, res) => {

    const userResult = await pool.query(
        "SELECT * FROM users WHERE id = $1",
        [req.params.id]
    );

    const purchasesResult = await pool.query(
        `SELECT a.*
         FROM user_watchlist uw
         JOIN animes a ON a.mal_id = uw.anime_id
         WHERE uw.user_id = $1`,
        [req.params.id]
    );

    const user = userResult.rows[0];

    user.purchases = purchasesResult.rows;

    res.json(user);
});

app.delete("/user_watchlist", async (req, res) => {

    const { user_id, anime_id } = req.body;

    await pool.query(
        "DELETE FROM user_watchlist WHERE user_id = $1 AND anime_id = $2",
        [user_id, anime_id]
    );

    res.json({ success: true });
});

app.post("/user_watchlist", async (req, res) => {

    const { user_id, anime_id } = req.body;

    await pool.query(
        `INSERT INTO user_watchlist 
        (user_id, anime_id, rating, watching_status, watched_episodes)
        VALUES ($1,$2,1,1,1)`,
        [user_id, anime_id]
    );

    res.json({ success: true });
});

app.get("/user_watchlist", async (req, res) => {
    const result = await pool.query("SELECT * FROM user_watchlist LIMIT 50");
    res.json(result.rows);
});

app.get("/user_watchlist/:id", async (req, res) => {
    const result = await pool.query(
        "SELECT * FROM user_watchlist WHERE user_id = $1",
        [req.params.id]
    );

    res.json(result.rows);
});

app.get("/watching_status", async (req, res) => {
    const result = await pool.query("SELECT * FROM watching_status LIMIT 50");
    res.json(result.rows);
});

app.get("/watching_status/:id", async (req, res) => {
    const result = await pool.query(
        "SELECT * FROM watching_status WHERE status = $1",
        [req.params.id]
    );

    res.json(result.rows[0]);
});

app.listen(3010, () => {
    console.log("API rodando em http://localhost:3010");
});