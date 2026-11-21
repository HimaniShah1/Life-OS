-- Rebuild goals: SQLite cannot alter a CHECK constraint.
PRAGMA defer_foreign_keys = on;

CREATE TABLE goals_new (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  parent_id    INTEGER REFERENCES goals(id) ON DELETE CASCADE,
  horizon      TEXT NOT NULL CHECK (horizon IN ('year','month','week','day')),
  title        TEXT NOT NULL,
  start_date   TEXT NOT NULL,
  end_date     TEXT NOT NULL,
  target       REAL NOT NULL DEFAULT 1,
  current      REAL NOT NULL DEFAULT 0,
  unit         TEXT NOT NULL DEFAULT '',
  est_hours    REAL NOT NULL DEFAULT 0,
  actual_hours REAL NOT NULL DEFAULT 0,
  area         TEXT NOT NULL DEFAULT 'life',
  completed_at TEXT,
  client_op_id TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO goals_new (id, parent_id, horizon, title, start_date, end_date, target, current, unit, est_hours, created_at)
SELECT id, parent_id, horizon, title, start_date, end_date, target, current, unit, est_hours, created_at FROM goals;

UPDATE goals_new SET completed_at = datetime('now') WHERE target > 0 AND current >= target;

DROP TABLE goals;
ALTER TABLE goals_new RENAME TO goals;

CREATE INDEX idx_goals_parent ON goals(parent_id);
CREATE INDEX idx_goals_horizon ON goals(horizon, start_date);
CREATE UNIQUE INDEX idx_goals_client_op ON goals(client_op_id);

-- Library
CREATE TABLE topics (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  kind       TEXT NOT NULL CHECK (kind IN ('learn','watch','read','do')),
  title      TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE library_items (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id     INTEGER REFERENCES topics(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL CHECK (kind IN ('learn','watch','read','do')),
  title        TEXT NOT NULL,
  link         TEXT NOT NULL DEFAULT '',
  link_status  TEXT NOT NULL DEFAULT 'none' CHECK (link_status IN ('none','verified','unverified')),
  status       TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','done')),
  position     INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT,
  client_op_id TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_items_topic ON library_items(topic_id, position);
CREATE UNIQUE INDEX idx_items_client_op ON library_items(client_op_id);

CREATE TABLE notes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  goal_id    INTEGER REFERENCES goals(id) ON DELETE CASCADE,
  topic_id   INTEGER REFERENCES topics(id) ON DELETE CASCADE,
  item_id    INTEGER REFERENCES library_items(id) ON DELETE CASCADE,
  body       TEXT NOT NULL,
  client_op_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX idx_notes_client_op ON notes(client_op_id);

-- Photos: files live in R2, this table records which slot has one.
CREATE TABLE photo_slots (
  slot       TEXT PRIMARY KEY,
  label      TEXT NOT NULL,
  is_custom  INTEGER NOT NULL DEFAULT 0,
  r2_key     TEXT,
  updated_at TEXT
);

-- XP: one event per goal, so completing twice awards once and unticking removes it.
CREATE TABLE xp_events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  goal_id    INTEGER NOT NULL UNIQUE REFERENCES goals(id) ON DELETE CASCADE,
  reason     TEXT NOT NULL,
  points     INTEGER NOT NULL,
  day        TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_xp_day ON xp_events(day);

INSERT INTO settings (key, value) VALUES ('daily_capacity_hours', '1.43');
INSERT INTO settings (key, value) VALUES ('gamification', 'on');
