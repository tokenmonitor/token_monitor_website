-- Aggregate before ranking. Filtering to the top 100 earlier would skew percentiles.
WITH daily AS (
  SELECT installation,day,sum(tokens) AS amount
  FROM usage WHERE day >= CASE WHEN ?2='all' THEN '1970-01-01' ELSE date('now','-6 days') END AND day <= date('now')
  GROUP BY installation,day
), totals AS (
  SELECT installation,sum(amount) AS total,max(amount) AS peak,count(*) AS days
  FROM daily GROUP BY installation
), metrics AS (
  SELECT installation,'tokens' AS metric,total AS value FROM totals
  UNION ALL SELECT installation,'peak',peak FROM totals
  UNION ALL SELECT installation,'days',days FROM totals
), ranked AS (
  SELECT installation,metric,value,
    rank() OVER (PARTITION BY metric ORDER BY value DESC) AS place,
    rank() OVER (PARTITION BY metric ORDER BY value) - 1 AS below,
    count(*) OVER (PARTITION BY metric) AS participants,
    row_number() OVER (PARTITION BY metric ORDER BY value DESC,installation) AS position
  FROM metrics
)
SELECT substr(r.installation,1,16) AS id,coalesce(p.nickname,'') AS nickname,
  metric,cast(value AS TEXT) AS value,place,below,participants
FROM ranked r LEFT JOIN profiles p USING(installation)
WHERE position <= 100 OR substr(r.installation,1,16)=?1
ORDER BY metric,position
