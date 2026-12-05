-- A week's limit can be 0: "no limit yet", the first week (or weeks) before there is a result to learn from.
-- SQLite can't change a CHECK in place, so both week tables are rebuilt, keeping every row.
PRAGMA defer_foreign_keys = true;

CREATE TABLE week_plans_new (
  week_start  TEXT PRIMARY KEY,
  task_limit  INTEGER NOT NULL CHECK (task_limit >= 0),  -- 0 = no limit yet
  committed   INTEGER NOT NULL DEFAULT 0,
  kept        INTEGER NOT NULL DEFAULT 0,
  provisional INTEGER NOT NULL DEFAULT 1 CHECK (provisional IN (0,1)),
  auto_picked INTEGER NOT NULL DEFAULT 0 CHECK (auto_picked IN (0,1)),
  opened_on   TEXT NOT NULL,
  closed_at   TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  week_end    TEXT
);
INSERT INTO week_plans_new (week_start, task_limit, committed, kept, provisional, auto_picked, opened_on, closed_at, created_at, week_end)
  SELECT week_start, task_limit, committed, kept, provisional, auto_picked, opened_on, closed_at, created_at, week_end FROM week_plans;

CREATE TABLE _week_commitments_bak AS SELECT * FROM week_commitments;
DROP TABLE week_commitments;
DROP TABLE week_plans;
ALTER TABLE week_plans_new RENAME TO week_plans;

CREATE TABLE week_commitments (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  week_start TEXT NOT NULL REFERENCES week_plans(week_start) ON DELETE CASCADE,
  goal_id    INTEGER REFERENCES goals(id) ON DELETE SET NULL,
  title      TEXT NOT NULL,
  kept       INTEGER CHECK (kept IN (0,1)),
  UNIQUE (week_start, goal_id)
);
INSERT INTO week_commitments (id, week_start, goal_id, title, kept) SELECT id, week_start, goal_id, title, kept FROM _week_commitments_bak;
DROP TABLE _week_commitments_bak;
CREATE INDEX idx_commitments_goal ON week_commitments(goal_id);
