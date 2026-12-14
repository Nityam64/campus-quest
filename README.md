# CampusQuest — Gamified Learning Platform

A full-stack, mobile-first gamified learning platform built with **MongoDB Atlas (Mongoose)**, **Express + TypeScript**, and **Next.js 15 PWA**, featuring an immutable XP ledger, admin-configurable XP rules engine, daily micro-quizzes with faculty approval queue, streak freeze tokens, ~20-student level-matched leagues, live team battles (SSE), and anti-gaming controls.

## MongoDB Atlas Setup
1. **Create a Cluster:** Provision a MongoDB Atlas cluster (M0 Free Tier or higher).
2. **Create a Database User:** In Atlas **Database Access**, create a user with `readWrite` permissions on the `campusquest` database.
3. **Allowlist Your IP:** In Atlas **Network Access**, add your local/server IP address (or `0.0.0.0/0` for temporary testing).
4. **Configure `.env`:** Copy `.env.example` to `.env` and set `MONGODB_ATLAS_URI` and `MONGODB_URI` to your `mongodb+srv://...` connection string.
5. **Sync Indexes:** Run `npm --prefix backend run db:sync-indexes` to ensure all compound and unique indexes are created idempotently.

## Quick Start

### Option 1: Docker Compose (with MongoDB Atlas)
```bash
cp .env.example .env
# Edit .env with your MongoDB Atlas SRV URI
docker compose up --build
```
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:4000`

### Option 2: Local Development
```bash
npm install
npm --prefix backend install
npm --prefix frontend install
npm run seed   # Seeds 1,000 students across 4 campuses, leagues, quiz banks, and live battle
npm run dev    # Starts API (:4000) and Web (:3000)
```

## Verification & Load Testing
- **Automated Test Suite:** `npm test` (Vitest + `USE_IN_MEMORY_DB=true`)
- **Production Build:** `npm run build`
- **Load Test (k6):** `k6 run loadtest/k6-battle-burst.js` (100, 300, and 500 concurrent users)
