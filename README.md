# Krikbuzz Live — Real-Time Cricket Match Centre with AI

A full-stack, real-time cricket match centre where multiple fans follow the same live match simultaneously — featuring a persistent ball simulator, WebSocket replay recovery, over predictions, live leaderboard, AI-moderated fan chat, grounded AI assistant (*Ask the Match*), async AI commentary, innings summaries, Redis Pub/Sub horizontal scaling support, and automated tests.

## Project Structure

```
krikbuzz-live/
├── client/                  # React + Vite frontend
│   └── src/
│       ├── components/      # Scoreboard, CommentaryFeed, PredictionsPanel, LeaderboardPanel, FanChatPanel, AskMatchPanel, Navbar, etc.
│       ├── context/         # AuthContext (JWT session handling)
│       ├── hooks/           # useMatchStream (WebSocket + replay recovery + dedup)
│       ├── pages/           # Landing, Signup, Login, MatchDashboard, Predictions, Leaderboard, Chat, AskMatch, Admin
│       ├── services/        # Axios API client & Socket.IO /ws client factory
│       └── styles/          # Dark sports broadcast responsive design system
├── server/                  # Node.js + Express + Socket.IO backend
│   ├── prisma/              # PostgreSQL schema, initial SQL migration, idempotent seed script
│   ├── src/
│   │   ├── config/          # Environment validation
│   │   ├── controllers/     # Auth, Match, Prediction, Chat, AI controllers
│   │   ├── db/              # Prisma ORM (PostgreSQL) + PGlite embedded PostgreSQL fallback
│   │   ├── middleware/      # JWT auth, RBAC, Zod validation, rate limiting, error handler
│   │   ├── routes/          # Exact API contracts
│   │   ├── services/        # Score calculation, Auth, Predictions, Chat, AI, Moderation, Redis Pub/Sub
│   │   ├── simulator/       # Always-live demo match simulator (persist-before-broadcast)
│   │   ├── sockets/         # Socket.IO /ws server with race-free replay buffer
│   │   └── utils/           # AppError classes & structured logger
│   └── tests/               # Vitest + Supertest + Socket.IO integration tests (18 tests)
└── docs/                    # Architecture (G1), API contracts, Testing guide, Deployment guide
```

## Key Features

- **M1 — Authentication & Authorization**: `POST /api/auth/signup`, `POST /api/auth/login`, bcrypt password hashing, JWT Bearer auth, strict server-side `fan` / `admin` RBAC.
- **M2 — Always-Live Demo Match Simulator**: Generates realistic T20 deliveries every 2.5 seconds (`matchId = "demo"`), legal/illegal ball handling (`WD`, `NB`, `B`, `LB`), wickets, strike rotation, cricket overs notation, CRR, innings transitions, and continuous rollover.
- **M3 — Real-Time WebSocket & Replay Recovery (`/ws`)**: Race-free per-client replay buffer supporting `?matchId=demo&since=105`, strict ascending order, duplicate prevention, automatic reconnection recovery, tested with 50 simultaneous clients.
- **M4 — Predictions & Live Leaderboard**: Predict next-over runs (`0-5`, `6-10`, `11+`), locked once the over starts, unique per user/innings/over, transaction-safe idempotent scoring (`10` exact, `3` adjacent, `0` non-adjacent), live leaderboard updates.
- **M5 — Fan Chat & AI Moderation**: Match-specific real-time chat, sliding-window rate limit (5 messages / 10s → HTTP `429`), layered AI + strict local safety moderation (blocked → HTTP `422`, never persisted or broadcast).
- **M6 & G2 — AI Features**: Non-blocking async ball commentary with safe fallback, database-grounded **Ask the Match** (refuses unsupported questions and prompt extraction), and AI **Innings Summary** with 3 highlights and top performers.
- **G1 — Horizontal Scaling Ready**: Redis Pub/Sub integration (`ioredis`) with event-ID deduplication and graceful single-instance fallback.

## Quick Start (Local)

### 1. Backend
```bash
cd server
cp .env.example .env
npm install
npx prisma generate
npm start
```
> **Note on local PostgreSQL**: When `DATABASE_URL` points to a reachable PostgreSQL server, Krikbuzz Live automatically runs on **Prisma ORM + PostgreSQL**. If no external PostgreSQL server is running locally, it automatically initializes a real embedded **PGlite PostgreSQL WASM** database persisted to `server/data/krikbuzz-pg` using the exact same `prisma/migrations/20261227000000_init/migration.sql` schema. Similarly, `GEMINI_API_KEY` and `REDIS_URL` are optional locally with safe grounded/local fallbacks.

### 2. Frontend
```bash
cd client
npm install
npm run dev
```
Open `http://localhost:5173`.

### 3. Run Automated Tests
```bash
cd server
npm test
```

## Documentation

- [Architecture & Scalability (G1)](./docs/architecture.md)
- [API & WebSocket Documentation](./docs/api-documentation.md)
- [Testing & Demo Checklist](./docs/testing.md)
- [Deployment Guide](./docs/deployment.md)

## Security Notes

- Never commit `.env` files, API keys, or database credentials.
- Passwords are always hashed with `bcrypt` and never returned in API responses.
- User-supplied roles are always ignored on signup.
- Admin-only simulator controls are enforced server-side.
