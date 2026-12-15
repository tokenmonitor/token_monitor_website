INSERT INTO usage(installation,day,provider,model,tokens)
SELECT ?1, ?2, json_extract(value,'$.provider'), json_extract(value,'$.model'), json_extract(value,'$.tokens')
FROM json_each(?3) WHERE true
ON CONFLICT(installation,day,provider,model)
DO UPDATE SET tokens=excluded.tokens WHERE excluded.tokens > usage.tokens
