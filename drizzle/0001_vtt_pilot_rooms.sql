CREATE TABLE vtt_rooms (
  master_key TEXT PRIMARY KEY,
  player_path TEXT UNIQUE,
  revision INTEGER NOT NULL,
  snapshot TEXT NOT NULL
);
