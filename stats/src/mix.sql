-- ?1 and ?2 are the inclusive UTC dates from period_range().
WITH members AS (
  SELECT u.installation,p.nickname,sum(u.tokens) AS total
  FROM usage u JOIN profiles p USING(installation)
  WHERE p.show_mix=1 AND u.day >= ?1 AND u.day <= ?2
  GROUP BY u.installation
  ORDER BY total DESC,u.installation
  LIMIT 50
)
SELECT substr(m.installation,1,16) AS id,m.nickname,u.model,CAST(sum(u.tokens) AS TEXT) AS tokens
FROM members m JOIN usage u USING(installation)
WHERE u.day >= ?1 AND u.day <= ?2
GROUP BY m.installation,u.model
ORDER BY m.total DESC,m.installation,sum(u.tokens) DESC,u.model
