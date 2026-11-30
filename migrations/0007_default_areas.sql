-- Basic starting life areas: Career, Health, Learning, Money, Relationships, Life. Everything else is the user's to add.
-- Watch, Read and Do are formats, not parts of life: they stay as Library kinds. Coding folds into Career.
-- Renaming and reordering only happen when the user has not added their own areas (key IS NULL), so edits are never overwritten.
-- An area that still has goals or repeating tasks is hidden, never deleted, so nothing loses its area.
UPDATE life_areas SET name = 'Learning' WHERE key = 'learn'   AND name = 'Learn'
   AND NOT EXISTS (SELECT 1 FROM life_areas WHERE key IS NULL);
UPDATE life_areas SET name = 'Money'    WHERE key = 'finance' AND name = 'Finance'
   AND NOT EXISTS (SELECT 1 FROM life_areas WHERE key IS NULL);

DELETE FROM life_areas
 WHERE key IN ('coding', 'watch', 'read', 'do')
   AND id NOT IN (SELECT life_area_id FROM goals WHERE life_area_id IS NOT NULL)
   AND id NOT IN (SELECT life_area_id FROM recurrence_rules WHERE life_area_id IS NOT NULL);
UPDATE life_areas SET active = 0 WHERE key IN ('coding', 'watch', 'read', 'do');

UPDATE life_areas SET sort_order = CASE key
  WHEN 'career' THEN 1 WHEN 'health' THEN 2 WHEN 'learn' THEN 3
  WHEN 'finance' THEN 4 WHEN 'relationships' THEN 5 WHEN 'life' THEN 6 ELSE sort_order END
 WHERE key IN ('career', 'health', 'learn', 'finance', 'relationships', 'life')
   AND NOT EXISTS (SELECT 1 FROM life_areas WHERE key IS NULL);
