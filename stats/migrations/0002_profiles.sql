-- Keep a timestamped tombstone on removal so a delayed retry cannot restore a name.
CREATE TABLE profiles (
  installation TEXT PRIMARY KEY NOT NULL,
  nickname TEXT NOT NULL CHECK(length(nickname) <= 24),
  changed_ms INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
