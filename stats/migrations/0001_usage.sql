CREATE TABLE usage (
  installation TEXT NOT NULL, day TEXT NOT NULL, provider TEXT NOT NULL,
  model TEXT NOT NULL, tokens INTEGER NOT NULL CHECK(tokens BETWEEN 1 AND 1000000000000),
  PRIMARY KEY(installation, day, provider, model)
) STRICT, WITHOUT ROWID;
CREATE INDEX usage_by_day ON usage(day,provider,model);
CREATE TABLE weekly (
  week TEXT NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL, tokens INTEGER NOT NULL,
  PRIMARY KEY(week,provider,model)
) STRICT, WITHOUT ROWID;
