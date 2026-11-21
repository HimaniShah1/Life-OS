-- Core model: life areas and images become data, tasks gain states and minutes,
-- recurring rules and an activity log are added. Photo files stay in R2 under their old keys.
--
-- Naming: goals.horizon is the goal "type" (year, month, week, day) and goals.end_date is its due date.
PRAGMA defer_foreign_keys = on;

CREATE TABLE life_areas (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  key         TEXT UNIQUE,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  image_id    INTEGER REFERENCES images(id) ON DELETE SET NULL,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  active      INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE images (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT NOT NULL,
  type         TEXT NOT NULL DEFAULT 'photo' CHECK (type IN ('photo','hero','library')),
  url          TEXT NOT NULL DEFAULT '',
  r2_key       TEXT,
  aspect       TEXT NOT NULL DEFAULT 'portrait' CHECK (aspect IN ('portrait','landscape','square')),
  life_area_id INTEGER REFERENCES life_areas(id) ON DELETE SET NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Existing photos become images. The R2 object keys do not change.
INSERT INTO images (name, type, r2_key, updated_at)
SELECT label, 'photo', r2_key, COALESCE(updated_at, datetime('now')) FROM photo_slots WHERE r2_key IS NOT NULL;
UPDATE images SET url = '/api/images/' || id;

-- Starter life areas. These are rows, so they can be renamed, reordered or replaced in Settings.
INSERT INTO life_areas (key, name, sort_order, image_id) VALUES
  ('career',        'Career',        1, (SELECT id FROM images WHERE r2_key = 'slots/career.webp')),
  ('coding',        'Coding',        2, (SELECT id FROM images WHERE r2_key = 'slots/coding.webp')),
  ('health',        'Health',        3, (SELECT id FROM images WHERE r2_key = 'slots/fitness.webp')),
  ('life',          'Life',          4, (SELECT id FROM images WHERE r2_key = 'slots/travel.webp')),
  ('relationships', 'Relationships', 5, (SELECT id FROM images WHERE r2_key = 'slots/relationship.webp')),
  ('finance',       'Finance',       6, (SELECT id FROM images WHERE r2_key = 'slots/financial-freedom.webp')),
  ('learn',         'Learn',         7, (SELECT id FROM images WHERE r2_key = 'slots/study.webp')),
  ('watch',         'Watch',         8, (SELECT id FROM images WHERE r2_key = 'slots/watch.webp')),
  ('read',          'Read',          9, (SELECT id FROM images WHERE r2_key = 'slots/read.webp')),
  ('do',            'Do',           10, (SELECT id FROM images WHERE r2_key = 'slots/do.webp'));
UPDATE images SET life_area_id = (SELECT id FROM life_areas WHERE life_areas.image_id = images.id);

-- Where an image is used outside a goal or area: the Home hero and the Library tiles.
CREATE TABLE image_bindings (
  key      TEXT PRIMARY KEY,
  image_id INTEGER REFERENCES images(id) ON DELETE SET NULL
);
INSERT INTO image_bindings (key, image_id) VALUES
  ('hero',          (SELECT id FROM images WHERE r2_key = 'slots/vision.webp')),
  ('library:learn', (SELECT id FROM images WHERE r2_key = 'slots/study.webp')),
  ('library:watch', (SELECT id FROM images WHERE r2_key = 'slots/watch.webp')),
  ('library:read',  (SELECT id FROM images WHERE r2_key = 'slots/read.webp')),
  ('library:do',    (SELECT id FROM images WHERE r2_key = 'slots/do.webp'));

DROP TABLE photo_slots;

-- Recurring tasks: a rule makes real day tasks, one row per occurrence.
CREATE TABLE recurrence_rules (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  title             TEXT NOT NULL,
  description       TEXT NOT NULL DEFAULT '',
  life_area_id      INTEGER REFERENCES life_areas(id) ON DELETE SET NULL,
  parent_id         INTEGER REFERENCES goals(id) ON DELETE SET NULL,
  image_id          INTEGER REFERENCES images(id) ON DELETE SET NULL,
  estimated_minutes INTEGER NOT NULL DEFAULT 0,
  frequency         TEXT NOT NULL CHECK (frequency IN ('daily','weekdays','weekly','monthly')),
  weekdays          TEXT NOT NULL DEFAULT '',   -- ISO days, Monday = 1, comma separated
  day_of_month      INTEGER,
  start_date        TEXT NOT NULL,
  end_date          TEXT,
  active            INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at        TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE goals_new (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  parent_id         INTEGER REFERENCES goals(id) ON DELETE CASCADE,
  horizon           TEXT NOT NULL CHECK (horizon IN ('year','month','week','day')),
  title             TEXT NOT NULL,
  description       TEXT NOT NULL DEFAULT '',
  life_area_id      INTEGER REFERENCES life_areas(id) ON DELETE SET NULL,
  status            TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','in_progress','completed','skipped','dropped','carried_forward')),
  start_date        TEXT NOT NULL,
  end_date          TEXT NOT NULL,
  estimated_minutes INTEGER NOT NULL DEFAULT 0,
  actual_minutes    INTEGER NOT NULL DEFAULT 0,
  target            REAL NOT NULL DEFAULT 1,
  current           REAL NOT NULL DEFAULT 0,
  unit              TEXT NOT NULL DEFAULT '',
  completed_at      TEXT,
  image_id          INTEGER REFERENCES images(id) ON DELETE SET NULL,
  sort_order        INTEGER NOT NULL DEFAULT 0,
  recurrence_id     INTEGER REFERENCES recurrence_rules(id) ON DELETE SET NULL,
  carried_from_id   INTEGER REFERENCES goals(id) ON DELETE SET NULL,
  client_op_id      TEXT,
  created_at        TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO goals_new (id, parent_id, horizon, title, life_area_id, status, start_date, end_date, estimated_minutes, actual_minutes,
                       target, current, unit, completed_at, sort_order, client_op_id, created_at, updated_at)
SELECT g.id, g.parent_id, g.horizon, g.title,
       (SELECT id FROM life_areas WHERE key = g.area),
       CASE WHEN g.target > 0 AND g.current >= g.target THEN 'completed' ELSE 'planned' END,
       g.start_date, g.end_date, CAST(ROUND(g.est_hours * 60) AS INTEGER), CAST(ROUND(g.actual_hours * 60) AS INTEGER),
       g.target, g.current, g.unit, g.completed_at, g.id, g.client_op_id, g.created_at, g.created_at
FROM goals g;

-- Dropping goals cascades to notes and xp_events, so park their rows and put them back afterwards.
CREATE TABLE _notes_bak AS SELECT * FROM notes;
CREATE TABLE _xp_bak AS SELECT * FROM xp_events;
DROP TABLE goals;
ALTER TABLE goals_new RENAME TO goals;
INSERT INTO notes SELECT * FROM _notes_bak;
DROP TABLE _notes_bak;

CREATE INDEX idx_goals_parent ON goals(parent_id, sort_order);
CREATE INDEX idx_goals_horizon ON goals(horizon, start_date);
CREATE INDEX idx_goals_status ON goals(status);
CREATE UNIQUE INDEX idx_goals_client_op ON goals(client_op_id);
-- One task per rule per day: generating twice never duplicates.
CREATE UNIQUE INDEX idx_goals_recurrence ON goals(recurrence_id, start_date) WHERE recurrence_id IS NOT NULL;

-- Activity log: append only. Completed work, carries, drops and skips are recorded as they happen.
CREATE TABLE activity_events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  kind       TEXT NOT NULL CHECK (kind IN ('completed','reopened','carried','dropped','skipped','started')),
  goal_id    INTEGER REFERENCES goals(id) ON DELETE SET NULL,
  title      TEXT NOT NULL,
  minutes    INTEGER NOT NULL DEFAULT 0,
  day        TEXT NOT NULL,
  detail     TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_activity_day ON activity_events(day, id);

-- The XP ledger now refers to the goal it came from but survives a deleted goal.
CREATE TABLE xp_events_new (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  goal_id    INTEGER UNIQUE REFERENCES goals(id) ON DELETE CASCADE,
  reason     TEXT NOT NULL,
  points     INTEGER NOT NULL,
  day        TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO xp_events_new (id, goal_id, reason, points, day, created_at) SELECT id, goal_id, reason, points, day, created_at FROM _xp_bak;
DROP TABLE _xp_bak;
DROP TABLE xp_events;
ALTER TABLE xp_events_new RENAME TO xp_events;
CREATE INDEX idx_xp_day ON xp_events(day);

INSERT OR IGNORE INTO settings (key, value) VALUES ('week_start_day', '1');
INSERT OR IGNORE INTO settings (key, value) VALUES ('timezone', '');
INSERT OR IGNORE INTO settings (key, value) VALUES ('streak_enabled', 'on');
INSERT OR IGNORE INTO settings (key, value) VALUES ('xp_enabled', 'on');
