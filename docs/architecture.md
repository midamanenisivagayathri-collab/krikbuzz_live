# Krikbuzz Live — Architecture & Scalability (G1)

## 1. High-Level System Architecture

```mermaid
flowchart LR
  subgraph Client["React + Vite SPA (Vercel)"]
    UI["Scoreboard / Commentary / Predictions / Chat / Ask AI"]
    WS["Socket.IO Client (/ws)"]
    HTTP["Axios REST Client (/api)"]
  end

  subgraph Backend["Node.js + Express + Socket.IO Instances"]
    API1["API Instance A"]
    API2["API Instance B"]
    SIM["Demo Match Simulator (Leader)"]
    SCORE["scoreService (Single Source of Truth)"]
    AI["aiService (Gemini + Fallback)"]
  end

  subgraph Data["Data & Messaging Layer"]
    PG[("PostgreSQL (Prisma ORM)")]
    REDIS[("Redis Pub/Sub")]
  end

  HTTP --> API1
  WS <--> API1
  WS <--> API2
  SIM --> SCORE
  SCORE --> PG
  API1 --> PG
  API2 --> PG
  API1 <--> REDIS
  API2 <--> REDIS
  API1 -. "async non-blocking" .-> AI
```

## 2. Clean Separation of Concerns (`server/src/`)

| Layer | Responsibility |
| --- | --- |
| `routes/` | HTTP paths, Zod validation schemas, auth & RBAC middleware bindings |
| `controllers/` | Request parsing, calling services, returning consistent HTTP status codes |
| `services/` | Core domain logic (`authService`, `scoreService`, `matchService`, `predictionService`, `chatService`, `aiService`, `moderationService`, `pubsubService`) |
| `db/` | Repository abstraction supporting **Prisma ORM + PostgreSQL** (production) and **embedded PGlite PostgreSQL WASM** (local fallback when external Postgres is unavailable) |
| `simulator/` | Continuous cricket delivery engine generating legal/illegal deliveries, wickets, over progression, innings transitions, persist-before-broadcast |
| `sockets/` | Socket.IO server mounted at `/ws` with race-free per-client replay synchronization and sequence deduplication |
| `middleware/` | JWT authentication, server-side RBAC, Zod body validation, API rate limiting, centralized error handling |

## 3. Persist-Before-Broadcast & Race-Free Replay

Every delivery follows this strict pipeline:
1. Simulator computes the next delivery outcome (`runs`, `extras`, `extraType`, `wickets`, `isLegal`, `batter`, `nonStriker`, `bowler`).
2. `db.createBall(...)` persists the delivery with a unique `(matchId, seq)` constraint in PostgreSQL.
3. Only **after** persistence succeeds does `scoreService.calculateMatchScoreboard(...)` compute the authoritative scoreboard and publish the event via `pubsubService`.
4. AI commentary (`generateBallCommentary`) runs asynchronously via `setImmediate` — it **never blocks** score persistence or live broadcast. When AI enriches a line, it updates PostgreSQL and emits `commentary_update`.

When a client reconnects to `/ws?matchId=demo&since=105`:
1. The socket joins `match:demo` immediately with `replaying = true` and a per-client `buffer = []`.
2. Any live balls arriving during the database query are queued in `buffer`.
3. Historical balls with `seq > 105` are read in ascending `seq` order and emitted sequentially.
4. `buffer` is sorted ascending and flushed, skipping any `seq <= lastSentSeq`.
5. `replaying` becomes `false` and `replay_complete` is emitted.

This guarantees zero missed deliveries, zero duplicates, and strict ascending ordering.

## 4. Horizontal Scaling with Redis Pub/Sub (G1)

### How two backend instances communicate
- `server/src/services/pubsubService.js` opens a dedicated Redis **publisher** (`pub`) and **subscriber** (`sub`) connection via `ioredis` whenever `REDIS_URL` is configured.
- When Instance A persists a new delivery, chat message, prediction result, or leaderboard update, it calls `pubsub.publish(matchId, payload)` which publishes a JSON envelope to channel `krikbuzz:match:<matchId>`.
- Both Instance A and Instance B receive the `pmessage` event from Redis and fan it out to their locally connected Socket.IO room clients.

### How duplicate events are prevented
- Each published envelope includes a globally unique `eventId` (`<instanceId>-<timestamp>-<random>`).
- Each backend instance maintains a bounded TTL cache (`seenEventIds`, pruned every 30s) and ignores any duplicate `eventId`.
- Additionally, every WebSocket client and server per-socket state enforces monotonic `seq` tracking (`seq <= lastSentSeq` is dropped).

### How PostgreSQL handles persistent data & connection pooling
- PostgreSQL is the single source of truth for users, matches, deliveries, predictions, chat messages, and innings summaries.
- Uniqueness constraints prevent corruption across concurrent instances:
  - `UNIQUE (matchId, seq)` on `balls`
  - `UNIQUE (userId, matchId, innings, over)` on `predictions`
  - `UPDATE ... WHERE scoredAt IS NULL` inside a DB transaction guarantees idempotent prediction scoring.
- In production with multiple instances, place **PgBouncer** (transaction pooling mode) or a managed pooler (Neon/Supabase/Render pooler) in front of PostgreSQL and bound Prisma's `connection_limit` query parameter so total connections remain below Postgres `max_connections`.

### Honest Bottleneck Analysis at 100,000 Concurrent Fans
> Note: This application has **been automated-tested with 50 concurrent WebSocket clients** in Vitest. It has **NOT** been load-tested at 100,000 concurrent users.

If scaled toward 100,000 simultaneous fans, the expected bottlenecks would be:
1. **Single-node Socket.IO memory & event loop**: ~10k–30k idle WebSocket connections per Node process typically require horizontal scaling behind an L7 load balancer (sticky sessions or pure WebSocket transport) across multiple containers.
2. **PostgreSQL read storms on reconnect**: If 50,000 clients reconnect simultaneously after a brief outage and query `GET /balls?since=...`, DB CPU would spike. Mitigation: Redis sorted-set ring buffer of the latest 2,000 deliveries per match + CDN edge caching + jittered client reconnect backoff.
3. **Fan-out bandwidth**: Broadcasting full scoreboard snapshots inside every ball JSON to 100k sockets multiplies outbound egress. Mitigation: emit compact ball deltas and throttle heavy snapshot updates.
4. **Multiple simulator timers**: Only one designated leader process/worker (via Redis distributed lock or dedicated worker service) should run `matchSimulator` to prevent duplicate delivery attempts.
5. **AI provider rate limits**: Per-delivery Gemini commentary should remain strictly async with queue/batching and fallback lines so LLM rate limits never stall match updates.
