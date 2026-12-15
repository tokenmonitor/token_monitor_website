use super::{Entry, INGEST, Job, LIMIT, MODELS, RANKINGS, WEEKLY, page, verify};
use worker::*;

#[event(fetch)]
async fn fetch(mut req: Request, env: Env, _: Context) -> Result<Response> {
    let path = req.path();
    if req.method() == Method::Get {
        let (sql, title) = match path.as_str() {
            "/leaderboard" | "/leaderboard/" => (RANKINGS, "Last seven complete days"),
            "/leaderboard/weekly" => (MODELS, "Weekly model totals by week starting Monday"),
            _ => return Response::error("Not found", 404),
        };
        let rows = env.d1("DB")?.prepare(sql).all().await?.results::<Entry>()?;
        let mut response = Response::from_html(page(title, &rows))?;
        response
            .headers_mut()
            .set("Cache-Control", "public, max-age=300")?;
        return Ok(response);
    }
    if req.method() != Method::Post || path != "/api/v1/stats" {
        return Response::error("Not found", 404);
    }
    let headers = req.headers();
    let ip = headers.get("CF-Connecting-IP")?.unwrap_or_default();
    if !env.rate_limiter("IP_LIMIT")?.limit(ip).await?.success {
        return Response::error("Slow down", 429);
    }
    let Some(size) = headers
        .get("Content-Length")?
        .and_then(|n| n.parse::<usize>().ok())
    else {
        return Response::error("Length required", 411);
    };
    if size > LIMIT || headers.get("Content-Encoding")?.is_some() {
        return Response::error("Invalid size", 413);
    }
    let public = headers.get("X-TokenMon-Key")?.unwrap_or_default();
    let signature = headers.get("X-TokenMon-Signature")?.unwrap_or_default();
    let body = req.bytes().await?;
    let now = (Date::now().as_millis() / 1000) as i64;
    let Some(job) = verify(&body, &public, &signature, now) else {
        return Response::error("Invalid submission", 400);
    };
    if !env
        .rate_limiter("KEY_LIMIT")?
        .limit(public.to_ascii_lowercase())
        .await?
        .success
    {
        return Response::error("Slow down", 429);
    }
    env.queue("REPORTS")?.send(job).await?;
    Ok(Response::ok("Queued")?.with_status(202))
}

#[event(queue)]
async fn consume(batch: MessageBatch<Job>, env: Env, _: Context) -> Result<()> {
    let db = env.d1("DB")?;
    let mut statements = Vec::new();
    for message in batch.messages()? {
        statements.push(match message.body() {
            Job::Usage {
                installation,
                day,
                rows,
            } => db.prepare(INGEST).bind(&[
                installation.as_str().into(),
                day.as_str().into(),
                serde_json::to_string(rows)?.into(),
            ])?,
            Job::Rollup { monday } => db.prepare(WEEKLY).bind(&[monday.as_str().into()])?,
        });
    }
    if db.batch(statements).await?.iter().any(|r| !r.success()) {
        return Err(Error::RustError("Stats transaction failed".into()));
    }
    Ok(())
}

#[event(scheduled)]
async fn rollup(event: ScheduledEvent, env: Env, _: ScheduleContext) {
    let date = chrono::DateTime::from_timestamp_millis(event.schedule() as i64)
        .expect("cron timestamp")
        .date_naive();
    let monday = date.week(chrono::Weekday::Mon).first_day().to_string();
    env.queue("REPORTS")
        .expect("queue binding")
        .send(Job::Rollup { monday })
        .await
        .expect("schedule weekly report");
}
