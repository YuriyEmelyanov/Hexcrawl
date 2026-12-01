CREATE TABLE vtt_room_launches (
  master_key TEXT PRIMARY KEY,
  player_path TEXT NOT NULL UNIQUE,
  snapshot TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
