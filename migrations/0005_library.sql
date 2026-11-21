-- Library items get four states and a link with a verification record.
-- verification_status: pending (not checked yet), verified (a server fetch succeeded), failed, manually_verified (checked by you).
PRAGMA defer_foreign_keys = on;

CREATE TABLE library_items_new (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id            INTEGER REFERENCES topics(id) ON DELETE CASCADE,
  kind                TEXT NOT NULL CHECK (kind IN ('learn','watch','read','do')),
  title               TEXT NOT NULL,
  link                TEXT NOT NULL DEFAULT '',
  domain              TEXT NOT NULL DEFAULT '',
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('verified','failed','pending','manually_verified')),
  verified_at         TEXT,
  status              TEXT NOT NULL DEFAULT 'want_to' CHECK (status IN ('want_to','in_progress','completed','dropped')),
  position            INTEGER NOT NULL DEFAULT 0,
  completed_at        TEXT,
  client_op_id        TEXT,
  created_at          TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at          TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO library_items_new (id, topic_id, kind, title, link, verification_status, verified_at, status, position, completed_at, client_op_id, created_at, updated_at)
SELECT id, topic_id, kind, title, link,
       CASE link_status WHEN 'verified' THEN 'verified' ELSE 'pending' END,
       CASE link_status WHEN 'verified' THEN created_at ELSE NULL END,
       CASE status WHEN 'done' THEN 'completed' ELSE 'want_to' END,
       position, completed_at, client_op_id, created_at, created_at
FROM library_items;

-- Notes that belong to an item would be cascaded away by the drop, so park them.
CREATE TABLE _notes_bak AS SELECT * FROM notes;
DROP TABLE library_items;
ALTER TABLE library_items_new RENAME TO library_items;
DELETE FROM notes;
INSERT INTO notes SELECT * FROM _notes_bak;
DROP TABLE _notes_bak;

CREATE INDEX idx_items_topic ON library_items(topic_id, position);
CREATE INDEX idx_items_status ON library_items(kind, status);
CREATE UNIQUE INDEX idx_items_client_op ON library_items(client_op_id);

-- A domain for the links that already exist.
UPDATE library_items SET domain = lower(
  CASE WHEN instr(substr(link, instr(link, '//') + 2), '/') > 0
       THEN substr(link, instr(link, '//') + 2, instr(substr(link, instr(link, '//') + 2), '/') - 1)
       ELSE substr(link, instr(link, '//') + 2) END)
WHERE link <> '';
