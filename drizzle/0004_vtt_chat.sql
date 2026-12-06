CREATE TABLE IF NOT EXISTS vtt_chat (
  room_key TEXT PRIMARY KEY NOT NULL,
  revision INTEGER NOT NULL,
  expires_at INTEGER,
  state TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS vtt_chat_expiry ON vtt_chat(expires_at);
