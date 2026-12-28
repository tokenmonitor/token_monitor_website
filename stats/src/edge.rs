use super::{
    APPLY_REPORT, DAILY_TOTALS, DailyTotal, Entry, Job, LIMIT, MODEL_MIX, MODEL_TOTALS, MODELS,
    MixRow, ModelTotal, PROFILE, ROLL_UP, ROLL_UP_WEEK, STANDINGS, Standing, WEEKLY_TOTALS,
    WeeklyTotal, page, period_range, verify, verify_profile,
};
use worker::*;

#[event(fetch)]
async fn fetch(mut req: Request, env: Env, _: Context) -> Result<Response> {
    let path = req.path();
    let ip = req.headers().get("CF-Connecting-IP")?.unwrap_or_default();
    if !env.rate_limiter("IP_LIMIT")?.limit(ip).await?.success {
        return Response::error("Slow down", 429);
    }
    if req.method() == Method::Get && path == "/api/v1/stats/weekly" {
        let rows = env
            .d1("DB")?
            .prepare(WEEKLY_TOTALS)
            .all()
            .await?
            .results::<WeeklyTotal>()?;
        let mut response = Response::from_json(&rows)?;
        response
            .headers_mut()
            .set("Cache-Control", "public, max-age=300")?;
        return Ok(response);
    }
    let windowed = matches!(
        path.as_str(),
        "/api/v1/stats" | "/api/v1/stats/daily" | "/api/v1/stats/models" | "/api/v1/stats/mix"
    );
    if req.method() == Method::Get && windowed {
        let query = req.url()?;
        let param = |name: &str| {
            query
                .query_pairs()
                .find(|(k, _)| k == name)
                .map(|(_, v)| v.into_owned())
        };
        let id = param("me").unwrap_or_default();
        if !id.is_empty() && (id.len() != 16 || !id.bytes().all(|c| c.is_ascii_hexdigit())) {
            return Response::error("Invalid public ID", 400);
        }
        let period = param("period").unwrap_or_else(|| "week".into());
        let today = chrono::DateTime::from_timestamp_millis(Date::now().as_millis() as i64)
            .ok_or_else(|| Error::RustError("Invalid clock".into()))?
            .date_naive();
        let Some((from, to)) = period_range(
            &period,
            param("from").as_deref(),
            param("to").as_deref(),
            today,
        ) else {
            return Response::error("Invalid period", 400);
        };
        let (from, to) = (from.to_string(), to.to_string());
        let db = env.d1("DB")?;
        let dates = [from.as_str().into(), to.as_str().into()];
        let mut response = match path.as_str() {
            "/api/v1/stats/daily" => Response::from_json(
                &db.prepare(DAILY_TOTALS)
                    .bind(&dates)?
                    .all()
                    .await?
                    .results::<DailyTotal>()?,
            )?,
            "/api/v1/stats/models" => Response::from_json(
                &db.prepare(MODEL_TOTALS)
                    .bind(&dates)?
                    .all()
                    .await?
                    .results::<ModelTotal>()?,
            )?,
            "/api/v1/stats/mix" => Response::from_json(
                &db.prepare(MODEL_MIX)
                    .bind(&dates)?
                    .all()
                    .await?
                    .results::<MixRow>()?,
            )?,
            _ => Response::from_json(
                &db.prepare(STANDINGS)
                    .bind(&[
                        id.to_ascii_lowercase().into(),
                        from.as_str().into(),
                        to.as_str().into(),
                    ])?
                    .all()
                    .await?
                    .results::<Standing>()?,
            )?,
        };
        let headers = response.headers_mut();
        headers.set("X-TokenMon-Period", &period)?;
        headers.set("X-TokenMon-From", &from)?;
        headers.set("X-TokenMon-To", &to)?;
        headers.set("Cache-Control", "private, no-store")?;
        return Ok(response);
    }
    if req.method() == Method::Get {
        let (sql, title) = match path.as_str() {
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
    let profile = path == "/api/v1/stats/profile";
    if req.method() != Method::Post || (!profile && path != "/api/v1/stats") {
        return Response::error("Not found", 404);
    }
    let headers = req.headers();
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
    let now = Date::now().as_millis() as i64;
    let job = if profile {
        verify_profile(&body, &public, &signature, now)
    } else {
        verify(&body, &public, &signature, now / 1000)
    };
    let Some(job) = job else {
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
    let mut closed_weeks = std::collections::BTreeSet::new();
    let today = chrono::DateTime::from_timestamp_millis(Date::now().as_millis() as i64)
        .ok_or_else(|| Error::RustError("Invalid clock".into()))?
        .date_naive();
    for message in batch.messages()? {
        match message.body() {
            Job::Usage {
                installation,
                day,
                rows,
            } => {
                let date = day
                    .parse::<chrono::NaiveDate>()
                    .map_err(|_| Error::RustError("Invalid usage date".into()))?;
                if (today - date).num_days() > 28 {
                    closed_weeks.insert(date.week(chrono::Weekday::Mon).first_day().to_string());
                }
                let report = [
                    installation.as_str().into(),
                    day.as_str().into(),
                    serde_json::to_string(rows)?.into(),
                ];
                for sql in APPLY_REPORT {
                    statements.push(db.prepare(sql).bind(&report)?);
                }
            }
            Job::Profile {
                installation,
                nickname,
                changed_ms,
                show_mix,
            } => statements.push(
                db.prepare(PROFILE).bind(&[
                    installation.as_str().into(),
                    nickname
                        .as_deref()
                        .map_or(worker::wasm_bindgen::JsValue::NULL, Into::into),
                    changed_ms.to_string().into(),
                    show_mix.map_or(worker::wasm_bindgen::JsValue::NULL, |show| {
                        u8::from(show).into()
                    }),
                ])?,
            ),
            Job::Rollup { monday } => {
                for sql in ROLL_UP {
                    statements.push(db.prepare(sql).bind(&[monday.as_str().into()])?);
                }
            }
        }
    }
    for week in closed_weeks {
        for sql in ROLL_UP_WEEK {
            statements.push(db.prepare(sql).bind(&[week.as_str().into()])?);
        }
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
