-- Each week remembers its own last day, so changing the week-start setting never closes a week early
-- or opens a second week over the same days.
ALTER TABLE week_plans ADD COLUMN week_end TEXT;
UPDATE week_plans SET week_end = date(week_start, '+6 days') WHERE week_end IS NULL;
