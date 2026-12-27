# Krikbuzz Live — Deployment Guide

## Recommended Stack
- **Frontend**: Vercel (static Vite build)
- **Backend**: Render or Railway (Node.js web service supporting WebSockets)
- **Database**: Managed PostgreSQL (Render Postgres, Neon, Supabase, or Railway Postgres)
- **Pub/Sub (Optional horizontal scaling)**: Managed Redis (Upstash, Render Redis, or Railway Redis)

---

## 1. Database (Managed PostgreSQL)

1. Provision a PostgreSQL 15+ database and copy its `DATABASE_URL` connection string.
2. From `server/`:
   ```bash
   DATABASE_URL="postgresql://..." npx prisma migrate deploy
   DATABASE_URL="postgresql://..." npm run seed
   ```
   This applies `prisma/migrations/20261227000000_init/migration.sql`, creates all indexes and unique constraints, and seeds the initial admin user and `demo` match.

---

## 2. Backend (Render)

You can deploy directly using `server/render.yaml`, or create a Web Service manually:
- **Root Directory**: `server`
- **Build Command**: `npm install && npx prisma generate && npx prisma migrate deploy`
- **Start Command**: `npm start`
- **Health Check Path**: `/api/health`

Required environment variables:
- `NODE_ENV=production`
- `DATABASE_URL=<managed-postgres-url>`
- `JWT_SECRET=<strong-random-32+-char-secret>`
- `CORS_ORIGIN=https://your-frontend.vercel.app`
- `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (for initial admin seeding)
- `DEMO_MATCH_INTERVAL_MS=2500`
- `ENABLE_AUTO_SIMULATOR=true`

Optional environment variables:
- `GEMINI_API_KEY=<your-google-ai-studio-key>` (`AI_PROVIDER=gemini`, `GEMINI_MODEL=gemini-1.5-flash`)
- `REDIS_URL=<managed-redis-url>` (enables Redis Pub/Sub across multiple instances)

---

## 3. Frontend (Vercel)

1. Import the repository into Vercel.
2. Set **Root Directory** to `client`.
3. Framework preset: **Vite** (`npm run build`, output directory `dist`).
4. Set environment variables:
   - `VITE_API_URL=https://your-backend.onrender.com/api`
   - `VITE_WS_URL=https://your-backend.onrender.com`
5. `client/vercel.json` is already configured with SPA rewrites so direct navigation to `/match/demo`, `/predictions`, `/leaderboard`, `/chat`, and `/ask` works cleanly.

---

## 4. Post-Deploy Verification

1. `curl https://your-backend.onrender.com/api/health` -> `{"status":"ok"}`
2. `curl https://your-backend.onrender.com/api/status` -> confirm `"database": "prisma-postgresql"` and `"demoSimulator": { "running": true }`.
3. Open your Vercel URL and confirm live scoreboard ticks every ~2.5s.
