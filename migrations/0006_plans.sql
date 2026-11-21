-- A goal's plan: the strategy it was built from, and the recurring systems that feed it.
-- Milestones are ordinary child goals, so progress, pace and history work on them unchanged.
CREATE TABLE goal_plans (
  goal_id     INTEGER PRIMARY KEY REFERENCES goals(id) ON DELETE CASCADE,
  module_key  TEXT NOT NULL,
  level       TEXT NOT NULL DEFAULT 'some',
  context     TEXT NOT NULL DEFAULT '',
  constraints TEXT NOT NULL DEFAULT '',
  strategy    TEXT NOT NULL DEFAULT '[]',   -- JSON: [{ title, detail }]
  done_when   TEXT NOT NULL DEFAULT '[]',   -- JSON: string[]
  metrics     TEXT NOT NULL DEFAULT '[]',   -- JSON: string[]
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- A recurring system: "2 posts a week, 45 minutes each". It owns one recurrence rule while enabled.
CREATE TABLE plan_systems (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  goal_id       INTEGER NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  per_week      INTEGER NOT NULL CHECK (per_week BETWEEN 1 AND 7),
  minutes       INTEGER NOT NULL DEFAULT 30 CHECK (minutes >= 0),
  enabled       INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  recurrence_id INTEGER REFERENCES recurrence_rules(id) ON DELETE SET NULL,
  sort_order    INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_plan_systems_goal ON plan_systems(goal_id);
