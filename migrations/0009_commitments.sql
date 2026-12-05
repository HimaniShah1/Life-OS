-- Earned capacity: each week's limit and the tasks promised for it.
-- A week opens and closes lazily (lib/db/commitments.ts ensureWeek). committed and kept are frozen when it closes.
CREATE TABLE week_plans (
  week_start  TEXT PRIMARY KEY,
  task_limit  INTEGER NOT NULL CHECK (task_limit >= 1),
  committed   INTEGER NOT NULL DEFAULT 0,
  kept        INTEGER NOT NULL DEFAULT 0,
  provisional INTEGER NOT NULL DEFAULT 1 CHECK (provisional IN (0,1)),
  auto_picked INTEGER NOT NULL DEFAULT 0 CHECK (auto_picked IN (0,1)),
  opened_on   TEXT NOT NULL,             -- the day the row was made; the coach's pick locks after it
  closed_at   TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- A promise. The title is kept so a closed week reads the same after its task is deleted.
CREATE TABLE week_commitments (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  week_start TEXT NOT NULL REFERENCES week_plans(week_start) ON DELETE CASCADE,
  goal_id    INTEGER REFERENCES goals(id) ON DELETE SET NULL,
  title      TEXT NOT NULL,
  kept       INTEGER CHECK (kept IN (0,1)),  -- set when the week closes
  UNIQUE (week_start, goal_id)
);
CREATE INDEX idx_commitments_goal ON week_commitments(goal_id);
