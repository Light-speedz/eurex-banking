# ?? BankApp

A full banking web app built with React + Express + SQLite.

## Features
- User registration & login (JWT auth)
- Account balance dashboard
- Transaction history
- Fund transfers between accounts
- Demo accounts pre-seeded

## Demo Accounts
| Email | Password |
|---|---|
| alice@bank.com | password123 |
| bob@bank.com | password123 |

## Setup & Run

### 1. Install backend
```bash
cd backend
npm install
npm run dev -- --host
```
Backend runs on **http://localhost:4000**

### 2. Install frontend (new terminal)
```bash
cd frontend
npm install
npm run dev -- --host
```
Frontend opens at **http://localhost:3000**

## Stack
- **Frontend:** React 18, Axios
- **Backend:** Node.js, Express 4
- **Database:** SQLite (better-sqlite3) — no setup needed, file created on first run
- **Auth:** JWT + bcrypt

## Project Structure
```
banking-app/
  backend/
    src/index.js      # Express server, all API routes
    bank.db           # SQLite DB (auto-created)
  frontend/
    src/
      App.js          # All React components
      index.js        # Entry point
      index.css       # Styles
    public/
      index.html
```

## API Endpoints
| Method | Path | Description |
|---|---|---|
| POST | /api/login | Login, returns JWT |
| POST | /api/register | Register new user |
| GET | /api/account | Get account & balance |
| GET | /api/transactions | Get last 20 transactions |
| POST | /api/transfer | Transfer funds |
