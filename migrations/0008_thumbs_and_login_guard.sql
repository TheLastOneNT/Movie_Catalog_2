-- Additive only: no existing table or row is changed.
-- Small WebP copies of uploaded / archived posters for the catalog grid.
CREATE TABLE IF NOT EXISTS movie_poster_thumbs (
  movie_id INTEGER PRIMARY KEY REFERENCES movies(id) ON DELETE CASCADE,
  content_type TEXT NOT NULL,
  image BLOB NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Failed access-key attempts per client IP (brute-force guard).
CREATE TABLE IF NOT EXISTS login_failures (
  ip TEXT PRIMARY KEY,
  failures INTEGER NOT NULL DEFAULT 0,
  first_failed_at INTEGER NOT NULL
);
