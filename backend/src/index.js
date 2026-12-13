const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const fs = require("fs");
const path = require("path");
const https = require("https");
const nodemailer = require("nodemailer");

const app = express();
const PORT = 4000;
const SECRET = "banking_secret_2024";
const DB_PATH = path.join(__dirname, "bank.json");

app.use(cors());
app.use(express.json());

let store = { users: [], accounts: [], transactions: [], nextId: { user: 1, account: 1, txn: 1 }, crypto_holdings: {}, pending: {} };
if (fs.existsSync(DB_PATH)) { try { store = JSON.parse(fs.readFileSync(DB_PATH, "utf8")); } catch {} }
if (!store.crypto_holdings) store.crypto_holdings = {};
if (!store.pending) store.pending = {};

function save() { fs.writeFileSync(DB_PATH, JSON.stringify(store, null, 2)); }
function findUser(email) { return store.users.find(function(u) { return u.email === email; }); }
function findAccount(userId) { return store.accounts.find(function(a) { return a.user_id === userId; }); }
function findAccountByNum(num) { return store.accounts.find(function(a) { return a.account_number === num; }); }

if (store.users.length === 0) {
  var demos = [
    { name: "Alice Smith", email: "alice@bank.com", password: "alice", balance: 10000 },
    { name: "Bob Jones",   email: "bob@bank.com",   password: "bob123", balance: 10000 },
    { name: "John Doe",    email: "john@bank.com",  password: "john123", balance: 10000 }
  ];
  for (var i = 0; i < demos.length; i++) {
    var d = demos[i];
    var uid = store.nextId.user++;
    store.users.push({ id: uid, name: d.name, email: d.email, password: bcrypt.hashSync(d.password, 10), verified: true });
    var accNum = "ACC" + String(uid).padStart(6, "0");
    store.accounts.push({ id: store.nextId.account++, user_id: uid, account_number: accNum, balance: d.balance });
    store.transactions.push({ id: store.nextId.txn++, from_account: null, to_account: accNum, amount: d.balance, type: "credit", description: "Opening balance (EUX)", created_at: new Date().toISOString() });
  }
  save();
}

function auth(req, res, next) {
  var token = req.headers.authorization && req.headers.authorization.split(" ")[1];
  if (!token) return res.status(401).json({ error: "No token" });
  try { req.user = jwt.verify(token, SECRET); next(); }
  catch(e) { res.status(401).json({ error: "Invalid token" }); }
}

// --- Ethereal mailer (created once on startup) ---
var mailer = null;
nodemailer.createTestAccount(function(err, account) {
  if (err) { console.log("Ethereal setup failed:", err.message); return; }
  mailer = nodemailer.createTransport({
    host: "smtp.ethereal.email", port: 587, secure: false,
    auth: { user: account.user, pass: account.pass }
  });
  console.log("Ethereal inbox: https://ethereal.email/messages");
  console.log("Login: " + account.user + " / " + account.pass);
});

function sendVerificationEmail(email, code, cb) {
  if (!mailer) return cb(new Error("Mailer not ready"));
  mailer.sendMail({
    from: '"BankApp" <noreply@bankapp.com>',
    to: email,
    subject: "Verify your BankApp account",
    html: "<h2>Your verification code</h2><p style='font-size:32px;font-weight:bold;letter-spacing:8px'>" + code + "</p><p>Expires in 10 minutes.</p>"
  }, function(err, info) {
    if (err) return cb(err);
    console.log("Verification email preview: " + nodemailer.getTestMessageUrl(info));
    cb(null, nodemailer.getTestMessageUrl(info));
  });
}

// --- Routes ---
app.post("/api/register", function(req, res) {
  var name = req.body.name, email = req.body.email, password = req.body.password;
  if (!name || !email || !password) return res.status(400).json({ error: "All fields required" });
  if (findUser(email)) return res.status(400).json({ error: "Email already exists" });
  var code = String(Math.floor(100000 + Math.random() * 900000));
  store.pending[email] = { name: name, password: bcrypt.hashSync(password, 10), code: code, expires: Date.now() + 10 * 60 * 1000 };
  save();
  sendVerificationEmail(email, code, function(err, previewUrl) {
    if (err) {
      console.log("Email error:", err.message);
      return res.status(503).json({ error: "Could not send verification email. Try again." });
    }
    res.json({ message: "Verification code sent.", preview: previewUrl });
  });
});

app.post("/api/verify", function(req, res) {
  var email = req.body.email, code = req.body.code;
  var pending = store.pending[email];
  if (!pending) return res.status(400).json({ error: "No pending registration for this email" });
  if (Date.now() > pending.expires) { delete store.pending[email]; save(); return res.status(400).json({ error: "Code expired. Register again." }); }
  if (pending.code !== code) return res.status(400).json({ error: "Wrong code" });
  var uid = store.nextId.user++;
  store.users.push({ id: uid, name: pending.name, email: email, password: pending.password, verified: true });
  var accNum = "ACC" + String(uid).padStart(6, "0");
  store.accounts.push({ id: store.nextId.account++, user_id: uid, account_number: accNum, balance: 10000 });
  store.transactions.push({ id: store.nextId.txn++, from_account: null, to_account: accNum, amount: 10000, type: "credit", description: "Welcome bonus (EUX)", created_at: new Date().toISOString() });
  delete store.pending[email];
  save();
  var token = jwt.sign({ id: uid, name: pending.name, email: email }, SECRET, { expiresIn: "24h" });
  res.json({ token: token, name: pending.name });
});

app.post("/api/login", function(req, res) {
  var email = req.body.email, password = req.body.password;
  var user = findUser(email);
  if (!user || !bcrypt.compareSync(password, user.password))
    return res.status(401).json({ error: "Invalid email or password" });
  var token = jwt.sign({ id: user.id, name: user.name, email: user.email }, SECRET, { expiresIn: "24h" });
  res.json({ token: token, name: user.name });
});

app.get("/api/account", auth, function(req, res) {
  var acc = findAccount(req.user.id);
  if (!acc) return res.status(404).json({ error: "Account not found" });
  res.json(acc);
});

app.get("/api/transactions", auth, function(req, res) {
  var acc = findAccount(req.user.id);
  if (!acc) return res.json([]);
  var txns = store.transactions
    .filter(function(t) { return t.from_account === acc.account_number || t.to_account === acc.account_number || t.user_id === req.user.id; })
    .sort(function(a, b) { return new Date(b.created_at) - new Date(a.created_at); })
    .slice(0, 30);
  res.json(txns);
});

app.post("/api/transfer", auth, function(req, res) {
  var to_account = req.body.to_account, description = req.body.description;
  var amt = parseFloat(req.body.amount);
  if (!amt || amt <= 0) return res.status(400).json({ error: "Invalid amount" });
  var fromAcc = findAccount(req.user.id);
  var toAcc = findAccountByNum(to_account);
  if (!fromAcc) return res.status(400).json({ error: "Your account not found" });
  if (!toAcc)   return res.status(400).json({ error: "Recipient account not found" });
  if (fromAcc.account_number === to_account) return res.status(400).json({ error: "Cannot transfer to yourself" });
  if (fromAcc.balance < amt) return res.status(400).json({ error: "Insufficient funds" });
  fromAcc.balance = Math.round((fromAcc.balance - amt) * 100) / 100;
  toAcc.balance   = Math.round((toAcc.balance   + amt) * 100) / 100;
  store.transactions.push({ id: store.nextId.txn++, from_account: fromAcc.account_number, to_account: to_account, amount: amt, type: "transfer", description: description || "Transfer", created_at: new Date().toISOString() });
  save();
  res.json({ success: true, balance: fromAcc.balance });
});

function fetchJSON(url) {
  return new Promise(function(resolve, reject) {
    var req = https.get(url, { headers: { "User-Agent": "BankApp/1.0" }, timeout: 5000 }, function(res) {
      var data = "";
      res.on("data", function(chunk) { data += chunk; });
      res.on("end", function() { try { resolve(JSON.parse(data)); } catch(e) { reject(e); } });
    });
    req.on("timeout", function() { req.destroy(); reject(new Error("timeout")); });
    req.on("error", reject);
  });
}

var priceCache = { data: null, at: 0 };
function getLivePrices() {
  if (Date.now() - priceCache.at < 60000 && priceCache.data) return Promise.resolve(priceCache.data);
  var coins = ["bitcoin","ethereum","solana","binancecoin","ripple"];
  var url = "https://api.coingecko.com/api/v3/simple/price?ids=" + coins.join(",") + "&vs_currencies=inr&include_24hr_change=true";
  return fetchJSON(url).then(function(data) { priceCache = { data: data, at: Date.now() }; return data; });
}

var COINS = {
  bitcoin:     { name: "Bitcoin",  symbol: "BTC" },
  ethereum:    { name: "Ethereum", symbol: "ETH" },
  solana:      { name: "Solana",   symbol: "SOL" },
  binancecoin: { name: "BNB",      symbol: "BNB" },
  ripple:      { name: "XRP",      symbol: "XRP" }
};

app.get("/api/crypto/prices", auth, function(req, res) {
  getLivePrices().then(function(prices) {
    var holdings = store.crypto_holdings[req.user.id] || {};
    var result = Object.keys(COINS).map(function(id) {
      var info = COINS[id]; var p = prices[id] || {};
      var holding = holdings[id] || 0; var price = p.inr || 0;
      return { id: id, name: info.name, symbol: info.symbol, price: price, change24h: p.inr_24h_change || 0, holding: holding, value: Math.round(holding * price * 100) / 100 };
    });
    res.json(result);
  }).catch(function() { res.status(503).json({ error: "Could not fetch prices." }); });
});

app.post("/api/crypto/buy", auth, function(req, res) {
  var coin_id = req.body.coin_id, amt = parseFloat(req.body.amount);
  if (!COINS[coin_id]) return res.status(400).json({ error: "Unknown coin" });
  if (!amt || amt <= 0) return res.status(400).json({ error: "Invalid amount" });
  var acc = findAccount(req.user.id);
  if (!acc) return res.status(400).json({ error: "Account not found" });
  getLivePrices().then(function(prices) {
    var price = prices[coin_id] && prices[coin_id].inr;
    if (!price) return res.status(503).json({ error: "Price unavailable" });
    var cost = Math.round(amt * price * 100) / 100;
    if (acc.balance < cost) return res.status(400).json({ error: "Insufficient balance" });
    acc.balance = Math.round((acc.balance - cost) * 100) / 100;
    if (!store.crypto_holdings[req.user.id]) store.crypto_holdings[req.user.id] = {};
    store.crypto_holdings[req.user.id][coin_id] = Math.round(((store.crypto_holdings[req.user.id][coin_id] || 0) + amt) * 1e8) / 1e8;
    store.transactions.push({ id: store.nextId.txn++, user_id: req.user.id, from_account: acc.account_number, to_account: "CRYPTO", amount: cost, type: "crypto_buy", description: "Bought " + amt + " " + COINS[coin_id].symbol, created_at: new Date().toISOString() });
    save();
    res.json({ success: true, balance: acc.balance, holding: store.crypto_holdings[req.user.id][coin_id], price: price });
  }).catch(function() { res.status(503).json({ error: "Price fetch failed" }); });
});

app.post("/api/crypto/sell", auth, function(req, res) {
  var coin_id = req.body.coin_id, amt = parseFloat(req.body.amount);
  if (!COINS[coin_id]) return res.status(400).json({ error: "Unknown coin" });
  if (!amt || amt <= 0) return res.status(400).json({ error: "Invalid amount" });
  var acc = findAccount(req.user.id);
  if (!acc) return res.status(400).json({ error: "Account not found" });
  var holding = (store.crypto_holdings[req.user.id] && store.crypto_holdings[req.user.id][coin_id]) || 0;
  if (holding < amt) return res.status(400).json({ error: "Not enough " + COINS[coin_id].symbol });
  getLivePrices().then(function(prices) {
    var price = prices[coin_id] && prices[coin_id].inr;
    if (!price) return res.status(503).json({ error: "Price unavailable" });
    var proceeds = Math.round(amt * price * 100) / 100;
    acc.balance = Math.round((acc.balance + proceeds) * 100) / 100;
    store.crypto_holdings[req.user.id][coin_id] = Math.round((holding - amt) * 1e8) / 1e8;
    store.transactions.push({ id: store.nextId.txn++, user_id: req.user.id, from_account: "CRYPTO", to_account: acc.account_number, amount: proceeds, type: "crypto_sell", description: "Sold " + amt + " " + COINS[coin_id].symbol, created_at: new Date().toISOString() });
    save();
    res.json({ success: true, balance: acc.balance, holding: store.crypto_holdings[req.user.id][coin_id], price: price });
  }).catch(function() { res.status(503).json({ error: "Price fetch failed" }); });
});

app.listen(PORT, function() { console.log("Backend running on http://localhost:" + PORT); });
