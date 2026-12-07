-- Task priority: 0 none, 1 low, 2 medium, 3 high. Repeating rules carry it to every session they make.
ALTER TABLE goals ADD COLUMN priority INTEGER NOT NULL DEFAULT 0 CHECK (priority BETWEEN 0 AND 3);
ALTER TABLE recurrence_rules ADD COLUMN priority INTEGER NOT NULL DEFAULT 0 CHECK (priority BETWEEN 0 AND 3);
