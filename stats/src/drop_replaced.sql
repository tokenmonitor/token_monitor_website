-- A report is the whole of each provider's day it names: drop the models it no
-- longer names, unless its total is lower (a stale report). A day sent in more
-- than one chunk (the app splits at 64 rows) is never dropped from.
WITH report AS (
  SELECT json_extract(value,'$.provider') AS provider, json_extract(value,'$.model') AS model,
    json_extract(value,'$.tokens') AS tokens
  FROM json_each(?3)
)
DELETE FROM usage
WHERE installation=?1 AND day=?2
  AND json_array_length(?3) < 64
  AND (SELECT count(*) FROM usage WHERE installation=?1 AND day=?2) < 64
  AND provider IN (
    SELECT r.provider FROM report r GROUP BY r.provider
    HAVING sum(r.tokens) >= (SELECT sum(u.tokens) FROM usage u
      WHERE u.installation=?1 AND u.day=?2 AND u.provider=r.provider))
  AND (provider,model) NOT IN (SELECT provider,model FROM report)
