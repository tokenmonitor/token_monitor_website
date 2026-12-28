-- Runs after drop_replaced.sql. A current report (total not lower) sets every
-- model it names. A chunk of a bigger day only adds and raises.
WITH report AS (
  SELECT json_extract(value,'$.provider') AS provider, json_extract(value,'$.model') AS model,
    json_extract(value,'$.tokens') AS tokens
  FROM json_each(?3)
)
INSERT INTO usage(installation,day,provider,model,tokens)
SELECT ?1, ?2, provider, model, tokens FROM report
WHERE CASE
  WHEN json_array_length(?3) >= 64
    OR (SELECT count(*) FROM usage WHERE installation=?1 AND day=?2) >= 64
  THEN tokens > coalesce((SELECT u.tokens FROM usage u
    WHERE u.installation=?1 AND u.day=?2 AND u.provider=report.provider AND u.model=report.model), 0)
  ELSE provider IN (
    SELECT r.provider FROM report r GROUP BY r.provider
    HAVING sum(r.tokens) >= coalesce((SELECT sum(u.tokens) FROM usage u
      WHERE u.installation=?1 AND u.day=?2 AND u.provider=r.provider), 0))
END
ON CONFLICT(installation,day,provider,model)
DO UPDATE SET tokens=excluded.tokens WHERE excluded.tokens <> usage.tokens
