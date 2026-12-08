-- Elite File Bot — schema

CREATE TABLE IF NOT EXISTS files (
  code        TEXT PRIMARY KEY,
  kind        TEXT NOT NULL,
  file_id     TEXT NOT NULL,
  title       TEXT,
  caption     TEXT,
  chat_id     INTEGER,
  message_id  INTEGER,
  hits        INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_files_created ON files (created_at DESC);

CREATE TABLE IF NOT EXISTS deletions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id     INTEGER NOT NULL,
  message_id  INTEGER NOT NULL,
  delete_at   INTEGER NOT NULL,
  done        INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_del_pending ON deletions (done, delete_at);

CREATE TABLE IF NOT EXISTS detected_channels (
  chat_id     INTEGER PRIMARY KEY,
  title       TEXT,
  username    TEXT,
  invite_link TEXT,
  active      INTEGER NOT NULL DEFAULT 1,
  added_at    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS user_last (
  user_id  INTEGER PRIMARY KEY,
  code     TEXT NOT NULL,
  at       INTEGER NOT NULL
);
