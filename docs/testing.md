# Krikbuzz Live — Testing & Demonstration Guide

## Running Automated Tests

All backend unit, integration, API contract, and WebSocket tests run with **Vitest + Supertest + Socket.IO Client** against an isolated in-memory **PGlite PostgreSQL** instance:

```bash
cd server
npm test
```

## Covered Test Suites

| File | Milestone | Verified Behaviors |
| --- | --- | --- |
| `tests/auth.test.js` | M1 | `/api/health` exact contract, signup, password hashing, forged role ignored, duplicate email 409, login success/failure 401, protected routes 401, admin-only RBAC 403/200 |
| `tests/scoring.test.js` | M2 | Monotonic `seq`, legal/illegal deliveries (`WD`, `NB`, `B`, `LB`), wickets, cricket overs notation, CRR calculation including 0 overs, `/api/matches`, `/api/matches/:id/balls?since=...` |
| `tests/realtime.test.js` | M3 | Reconnect replay recovery strictly ascending with zero duplicates before live balls, **50 simultaneous WebSocket clients** receiving broadcast delivery within ~1s |
| `tests/predictions.test.js` | M4 | `10 / 3 / 0` bucket scoring, duplicate prevention 409, lock enforcement once over starts 409, transaction-safe idempotent double-scoring, leaderboard order |
| `tests/chat.test.js` | M5 | Clean message persistence, abusive content blocked with HTTP 422 and never persisted, 5-messages-per-10s rate limit returning HTTP 429 |
| `tests/ai.test.js` | M6 & G2 | Async non-blocking commentary, grounded Ask the Match queries (top scorer, run rate), unsupported question refusal, prompt injection refusal, innings summary with 3 highlights |

## Technical Evaluation Demo Checklist

1. Start backend (`cd server && npm start`) and frontend (`cd client && npm run dev`).
2. Open `http://localhost:5173` — confirm live preview scoreboard updates automatically.
3. Open `/match/demo` in **two browser windows** side by side — confirm both receive identical live balls with increasing `seq`.
4. Verify `http://localhost:4000/api/health` returns `{"status":"ok"}`.
5. Sign up a new fan account at `/signup`.
6. Submit a prediction for the upcoming over on `/predictions` — confirm locked status, duplicate prevention, and automatic points + leaderboard update when the over completes.
7. Test `/chat`: send a normal cheering message (appears live in both windows); try sending an abusive message (blocked with HTTP 422 error alert); send >5 messages in 10 seconds (blocked with HTTP 429).
8. Test `/ask`: click *"Who is the top scorer?"* (verified DB stats returned), then ask *"What is the weather tomorrow?"* (cleanly refused as unsupported).
9. Test reconnect recovery: check `GET /api/matches/demo/balls?since=<N>` returns strictly balls with `seq > N`.
10. Test admin controls: log in with the configured admin account (`ADMIN_EMAIL` / `ADMIN_PASSWORD` from `server/.env`) and open `/admin` to pause, step, adjust speed, or reset the simulator.
