-- The coach's honest weekly and monthly reviews. Written once per period and never rewritten.
CREATE TABLE coach_reviews (
  kind         TEXT NOT NULL CHECK (kind IN ('week','month')),
  period_start TEXT NOT NULL,
  facts        TEXT NOT NULL,   -- JSON: the ReviewFacts the words were written from
  headline     TEXT NOT NULL,
  body         TEXT NOT NULL,
  order_text   TEXT NOT NULL,
  source       TEXT NOT NULL CHECK (source IN ('ai','template')),
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (kind, period_start)
);
