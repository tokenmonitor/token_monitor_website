INSERT INTO weekly(week,provider,model,tokens)
SELECT date(day,'-6 days','weekday 1'),provider,model,sum(tokens)
FROM usage WHERE day >= date(?1,'-35 days') AND day < ?1
GROUP BY 1,2,3
ON CONFLICT(week,provider,model) DO UPDATE SET tokens=excluded.tokens
