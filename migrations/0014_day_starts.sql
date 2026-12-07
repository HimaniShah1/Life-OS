-- The count each weekly goal had when a day began, so that day's share stays fixed while it is worked on.
CREATE TABLE day_starts (
  goal_id INTEGER NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  start_current REAL NOT NULL,
  PRIMARY KEY (goal_id, day)
);
