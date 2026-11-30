-- One image, up to three framings. Each shape (portrait, wide, square) keeps its own cropped file, so framing one
-- shape never changes the others. An image with no variants keeps working: its single file is served for every shape.
CREATE TABLE image_variants (
  image_id INTEGER NOT NULL REFERENCES images(id) ON DELETE CASCADE,
  aspect   TEXT NOT NULL CHECK (aspect IN ('portrait','landscape','square')),
  r2_key   TEXT NOT NULL,
  PRIMARY KEY (image_id, aspect)
);
