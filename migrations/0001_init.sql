CREATE TABLE goals (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  parent_id   INTEGER REFERENCES goals(id) ON DELETE CASCADE,
  horizon     TEXT NOT NULL CHECK (horizon IN ('year','month','week')),
  title       TEXT NOT NULL,
  start_date  TEXT NOT NULL,           -- YYYY-MM-DD
  end_date    TEXT NOT NULL,           -- YYYY-MM-DD (inclusive)
  target      REAL NOT NULL DEFAULT 1, -- 1 = simple checkbox goal
  current     REAL NOT NULL DEFAULT 0,
  unit        TEXT NOT NULL DEFAULT '',
  est_hours   REAL NOT NULL DEFAULT 0, -- used for weekly capacity check
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_goals_parent ON goals(parent_id);
CREATE INDEX idx_goals_horizon ON goals(horizon, start_date);

CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT INTO settings (key, value) VALUES ('weekly_capacity_hours', '10');

CREATE TABLE reviews (
  week_start TEXT PRIMARY KEY,
  wins       TEXT NOT NULL DEFAULT '',
  blockers   TEXT NOT NULL DEFAULT '',
  next_focus TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
