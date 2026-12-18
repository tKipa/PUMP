CREATE TABLE IF NOT EXISTS accounts (
  player TEXT PRIMARY KEY, cents INTEGER NOT NULL DEFAULT 0 CHECK(cents >= 0)
);
CREATE TABLE IF NOT EXISTS grants (
  digest TEXT PRIMARY KEY, player TEXT NOT NULL REFERENCES accounts, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  digest TEXT PRIMARY KEY, player TEXT NOT NULL REFERENCES accounts, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS rounds (
  id INTEGER PRIMARY KEY, start REAL NOT NULL, end REAL NOT NULL, market TEXT NOT NULL,
  model TEXT NOT NULL, history TEXT
);
CREATE TABLE IF NOT EXISTS bets (
  id INTEGER PRIMARY KEY, round_id INTEGER NOT NULL REFERENCES rounds,
  player TEXT NOT NULL REFERENCES accounts, terms TEXT NOT NULL, rounding REAL NOT NULL,
  hit_time REAL, state TEXT NOT NULL CHECK(state IN ('open','paid','cancelled','lost')),
  multiplier REAL, paid INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS one_live_bet ON bets(round_id,player) WHERE state <> 'cancelled';
CREATE INDEX IF NOT EXISTS due_bets ON bets(round_id,state,hit_time);
CREATE TABLE IF NOT EXISTS signals (
  round_id INTEGER NOT NULL REFERENCES rounds, tier INTEGER NOT NULL, payload TEXT NOT NULL,
  PRIMARY KEY(round_id,tier)
);
CREATE TABLE IF NOT EXISTS purchases (
  round_id INTEGER NOT NULL, player TEXT NOT NULL REFERENCES accounts, tier INTEGER NOT NULL,
  PRIMARY KEY(round_id,player), FOREIGN KEY(round_id,tier) REFERENCES signals(round_id,tier)
);
CREATE TABLE IF NOT EXISTS movements (
  id INTEGER PRIMARY KEY, player TEXT NOT NULL REFERENCES accounts, round_id INTEGER REFERENCES rounds,
  bet_id INTEGER REFERENCES bets, kind TEXT NOT NULL, delta INTEGER NOT NULL, at REAL NOT NULL,
  balance_after INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS player_movements ON movements(player,id);
CREATE TABLE IF NOT EXISTS commands (
  player TEXT NOT NULL REFERENCES accounts, id TEXT NOT NULL, request TEXT NOT NULL, status INTEGER NOT NULL,
  PRIMARY KEY(player,id)
);
CREATE TABLE IF NOT EXISTS metadata (id INTEGER PRIMARY KEY CHECK(id=1), watermark REAL NOT NULL);
INSERT OR IGNORE INTO metadata VALUES(1,0);
PRAGMA user_version = 1;
