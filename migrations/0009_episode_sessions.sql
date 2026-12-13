-- Additive only: no existing table or row is changed.
-- One row per viewing session of a series: a day, a season and a range of episodes.
-- The worker also creates this table on first use (same statements), so the site
-- keeps working even if this migration has not been applied to the remote D1.
CREATE TABLE IF NOT EXISTS episode_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  movie_id INTEGER NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  watched_on TEXT NOT NULL,
  season_number INTEGER NOT NULL CHECK (season_number BETWEEN 1 AND 200),
  episode_from INTEGER NOT NULL CHECK (episode_from BETWEEN 1 AND 999),
  episode_to INTEGER NOT NULL CHECK (episode_to BETWEEN episode_from AND 999),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS episode_sessions_movie_idx ON episode_sessions(movie_id, watched_on DESC);
CREATE INDEX IF NOT EXISTS episode_sessions_day_idx ON episode_sessions(watched_on);
