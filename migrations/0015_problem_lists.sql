-- A pasted list of problems. The app turns it into a weekly goal and today's problems.
CREATE TABLE study_lists (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  goal_id INTEGER REFERENCES goals(id) ON DELETE SET NULL, -- the longer goal it serves, if any
  title TEXT NOT NULL,
  per_week INTEGER NOT NULL CHECK (per_week > 0),
  started_on TEXT NOT NULL
);
CREATE TABLE study_items (
  list_id INTEGER NOT NULL REFERENCES study_lists(id) ON DELETE CASCADE,
  number INTEGER NOT NULL,
  topic TEXT NOT NULL,
  position INTEGER NOT NULL,
  done_on TEXT,
  PRIMARY KEY (list_id, number)
);
-- The weekly goal made for each week. A deleted goal leaves the row, so it is not made again.
CREATE TABLE study_weeks (
  list_id INTEGER NOT NULL REFERENCES study_lists(id) ON DELETE CASCADE,
  week_start TEXT NOT NULL,
  goal_id INTEGER REFERENCES goals(id) ON DELETE SET NULL,
  PRIMARY KEY (list_id, week_start)
);
