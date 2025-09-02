import express from "express";
import fetch from "node-fetch";
import session from "express-session";
import dotenv from "dotenv";
dotenv.config();
const app = express();
const PORT = process.env.PORT || 3000;
app.use(express.static("public"));
app.use(express.json());
app.use(
  session({
    secret: process.env.SESSION_SECRET || "supersecret",
    resave: false,
    saveUninitialized: true,
  })
);
// GraphQL мутации
const MUTATIONS = {
  login: `
    mutation login($login: String!, $password: String!) {
      login(input: { login: $login, password: $password }) {
        token
        client { id balance }
      }
    }
  `,
  addBonus: `
    mutation createPayment($amount: Int!, $clubId: ID!) {
      createPayment(input: {
        method: BONUS,
        amount: $amount,
        clubId: $clubId
      }) {
        payment { id amount balance createdAt }
      }
    }
  `
};
// Универсальный запрос к SmartShell
async function smartShellQuery(query, variables, token) {
  const res = await fetch(process.env.SMARSHELL_GRAPHQL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ query, variables }),
  });
  const data = await res.json();
  if (data.errors) {
    throw new Error(JSON.stringify(data.errors));
  }
  return data.data;
}
// Авторизация
app.post("/api/login", async (req, res) => {
  try {
    const { login, password } = req.body;
    const data = await smartShellQuery(MUTATIONS.login, { login, password });
    req.session.token = data.login.token;
    req.session.client = data.login.client;
    res.json({ success: true, client: data.login.client });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});
// Получить бонус
app.post("/api/bonus", async (req, res) => {
  try {
    if (!req.session.token) return res.status(401).json({ error: "Unauthorized" });
    const data = await smartShellQuery(
      MUTATIONS.addBonus,
      { amount: 100, clubId: process.env.SMARSHELL_COMPANY_ID },
      req.session.token
    );
    res.json({ success: true, payment: data.createPayment.payment });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});
// Получить баланс
app.get("/api/me", (req, res) => {
  if (!req.session.client) return res.status(401).json({ error: "Unauthorized" });
  res.json(req.session.client);
});
// Запуск сервера
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});