# Krikbuzz Live — API & WebSocket Documentation

Base URL (local): `http://localhost:4000/api`
WebSocket endpoint (local): `ws://localhost:4000/ws`

---

## 1. Health & Diagnostics

### `GET /api/health`
Returns server liveness.
```json
{ "status": "ok" }
```

### `GET /api/status`
Returns extended runtime status (`database` engine, `pubsub` mode, `demoSimulator` state, uptime).

---

## 2. Authentication (M1)

### `POST /api/auth/signup`
Creates a new fan account (`role` is always forced to `"fan"` server-side).
```json
{
  "name": "Cricket Fan",
  "email": "fan@example.com",
  "password": "securepassword"
}
```
**201 Created**
```json
{
  "token": "<jwt>",
  "user": { "id": "...", "name": "Cricket Fan", "email": "fan@example.com", "role": "fan" }
}
```
Errors: `400` validation failure, `409` duplicate email.

### `POST /api/auth/login`
```json
{
  "email": "fan@example.com",
  "password": "securepassword"
}
```
**200 OK** returns `{ "token": "...", "user": { "id", "name", "email", "role" } }`.
Errors: `401` invalid credentials.

### `GET /api/auth/me`
Requires `Authorization: Bearer <token>`. Returns `{ "user": { ... } }`.

---

## 3. Matches & Live Feed (M2)

### `GET /api/matches`
Returns all matches (including `demo`) with authoritative `scoreboard` snapshots.

### `GET /api/matches/:id`
Returns `{ match, scoreboard, recentBalls, summaries, simulator }`.

### `GET /api/matches/:id/balls?since=105`
Returns every delivery with `seq > since` in strict ascending order.
```json
{
  "balls": [
    {
      "id": "...",
      "matchId": "demo",
      "seq": 106,
      "innings": 1,
      "overNumber": 18,
      "ballNumber": 4,
      "runs": 4,
      "extras": 0,
      "extraType": null,
      "wickets": 0,
      "isLegal": true,
      "batter": "Aarav Sharma",
      "nonStriker": "Rohan Verma",
      "bowler": "Tarun Balaji",
      "commentary": "...",
      "commentarySource": "fallback",
      "createdAt": "..."
    }
  ]
}
```

### `POST /api/matches/:id/simulate` (Admin Only)
Requires Bearer JWT with `role === "admin"`.
- Fan token -> `403 Forbidden`
- Missing/invalid token -> `401 Unauthorized`

Body:
```json
{ "action": "start", "intervalMs": 2500 }
```
Supported actions: `"start"`, `"pause"`, `"stop"`, `"step"`, `"reset"`.

---

## 4. Predictions & Leaderboard (M4)

### `POST /api/matches/:id/predictions` (Auth Required)
```json
{
  "innings": 1,
  "over": 5,
  "bucket": "6-10"
}
```
Allowed buckets: `"0-5"`, `"6-10"`, `"11+"` (en-dash variants normalized server-side).
- Locks once the target over starts -> `409 Conflict`.
- Duplicate prediction for same user/match/innings/over -> `409 Conflict`.
- Scoring on over completion: Exact `10`, Adjacent `3`, Non-adjacent `0`.

### `GET /api/matches/:id/predictions/me` (Auth Required)
Returns the authenticated user's predictions for the match.

### `GET /api/matches/:id/leaderboard`
Returns ranked leaderboard:
```json
{
  "leaderboard": [
    {
      "rank": 1,
      "userId": "...",
      "username": "Alpha Fan",
      "totalPoints": 10,
      "correctPredictions": 1,
      "totalScored": 1,
      "totalPredictions": 1
    }
  ]
}
```

---

## 5. Fan Chat & Moderation (M5)

### `GET /api/matches/:id/chat?limit=50`
Returns recent chat messages with `user: { id, name, role }` and `createdAt`.

### `POST /api/matches/:id/chat` (Auth Required)
```json
{ "text": "What a fantastic six!" }
```
- **201 Created**: Message persisted and broadcast to match room.
- **422 Unprocessable Entity**: Blocked by AI/local moderation policy (not persisted, not broadcast).
- **429 Too Many Requests**: Exceeded 5 messages per user per 10 seconds.

---

## 6. AI Features (M6 & G2)

### `POST /api/matches/:id/ask`
```json
{ "question": "Who is the top scorer?" }
```
Returns:
```json
{
  "answer": "In innings 1, the top scorer is Aarav Sharma with 24 runs off 12 balls...",
  "supported": true,
  "intent": "top_scorer",
  "source": "db-grounded",
  "facts": { ... }
}
```
Unsupported questions and prompt-extraction attempts return `supported: false` with a clear refusal message.

### `GET /api/matches/:id/summaries`
Returns generated innings summaries (G2) with `summary`, `highlights[]`, `topBatters`, `topBowlers`, `totalRuns`, `wickets`, `overs`, `source`.

---

## 7. WebSocket Contract (`/ws`) (M3)

Connect using Socket.IO client:
```js
io('http://localhost:4000', {
  path: '/ws',
  query: { matchId: 'demo', since: '105' },
});
```

### Server -> Client Events
| Event | Description |
| --- | --- |
| `ball` | Delivery object `{ type: "ball", seq, matchId, innings, overNumber, ballNumber, runs, extras, extraType, wickets, isLegal, batter, nonStriker, bowler, commentary, commentarySource, badge, createdAt, scoreboard? }` |
| `replay_complete` | Emitted after all missed historical deliveries and buffered live deliveries are flushed in order |
| `commentary_update` | Sent asynchronously when AI commentary enriches an already-broadcast ball |
| `leaderboard_update` | Sent after over completion scores predictions |
| `prediction_scored` | Summary notice when an over finishes and predictions are scored |
| `chat_message` | Accepted fan chat message broadcast to match room |
| `innings_summary` | Innings summary generated on innings break or match completion |
| `match_state` | Innings break, new edition rollover, or admin reset notice |

### Client -> Server Events
| Event | Payload | Description |
| --- | --- | --- |
| `sync` | `{ matchId, since }` | Request ordered replay recovery after reconnect |
