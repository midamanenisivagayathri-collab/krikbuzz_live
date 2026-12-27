-- CreateTable: users
CREATE TABLE IF NOT EXISTS "users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'fan',
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "users_email_key" ON "users"("email");
CREATE INDEX IF NOT EXISTS "users_role_idx" ON "users"("role");

-- CreateTable: matches
CREATE TABLE IF NOT EXISTS "matches" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'live',
    "currentInnings" INTEGER NOT NULL DEFAULT 1,
    "battingTeam" TEXT NOT NULL,
    "bowlingTeam" TEXT NOT NULL,
    "totalOvers" INTEGER NOT NULL DEFAULT 20,
    "edition" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "matches_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "matches_status_idx" ON "matches"("status");

-- CreateTable: balls
CREATE TABLE IF NOT EXISTS "balls" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "innings" INTEGER NOT NULL,
    "overNumber" INTEGER NOT NULL,
    "ballNumber" INTEGER NOT NULL,
    "runs" INTEGER NOT NULL DEFAULT 0,
    "extras" INTEGER NOT NULL DEFAULT 0,
    "extraType" TEXT,
    "wickets" INTEGER NOT NULL DEFAULT 0,
    "isLegal" BOOLEAN NOT NULL DEFAULT true,
    "batter" TEXT NOT NULL,
    "nonStriker" TEXT NOT NULL DEFAULT '',
    "bowler" TEXT NOT NULL,
    "commentary" TEXT NOT NULL,
    "commentarySource" TEXT NOT NULL DEFAULT 'fallback',
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "balls_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "balls_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "balls_matchId_seq_key" ON "balls"("matchId", "seq");
CREATE INDEX IF NOT EXISTS "balls_matchId_innings_overNumber_idx" ON "balls"("matchId", "innings", "overNumber");
CREATE INDEX IF NOT EXISTS "balls_matchId_seq_idx" ON "balls"("matchId", "seq");

-- CreateTable: predictions
CREATE TABLE IF NOT EXISTS "predictions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "innings" INTEGER NOT NULL,
    "over" INTEGER NOT NULL,
    "bucket" TEXT NOT NULL,
    "points" INTEGER,
    "actualRuns" INTEGER,
    "scoredAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "predictions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "predictions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "predictions_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "predictions_userId_matchId_innings_over_key" ON "predictions"("userId", "matchId", "innings", "over");
CREATE INDEX IF NOT EXISTS "predictions_matchId_innings_over_idx" ON "predictions"("matchId", "innings", "over");
CREATE INDEX IF NOT EXISTS "predictions_matchId_userId_idx" ON "predictions"("matchId", "userId");

-- CreateTable: chat_messages
CREATE TABLE IF NOT EXISTS "chat_messages" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "chat_messages_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "chat_messages_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "chat_messages_matchId_createdAt_idx" ON "chat_messages"("matchId", "createdAt");

-- CreateTable: innings_summaries
CREATE TABLE IF NOT EXISTS "innings_summaries" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "innings" INTEGER NOT NULL,
    "edition" INTEGER NOT NULL DEFAULT 1,
    "summary" TEXT NOT NULL,
    "highlights" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "topBatters" JSONB NOT NULL,
    "topBowlers" JSONB NOT NULL,
    "totalRuns" INTEGER NOT NULL,
    "wickets" INTEGER NOT NULL,
    "overs" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'fallback',
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "innings_summaries_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "innings_summaries_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "innings_summaries_matchId_edition_innings_key" ON "innings_summaries"("matchId", "edition", "innings");
CREATE INDEX IF NOT EXISTS "innings_summaries_matchId_idx" ON "innings_summaries"("matchId");
