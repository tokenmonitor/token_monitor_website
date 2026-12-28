//! TokenMon public statistics.
use chrono::{DateTime, Datelike, Days, Months, NaiveDate};
use ed25519_dalek::{Signature, VerifyingKey};
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;

#[cfg(target_arch = "wasm32")]
mod edge;

/// Drops the rebuilt week so a model usage no longer has does not stay in it.
pub const HISTORICAL_CLEAR: &str = "DELETE FROM weekly WHERE week=?1";
pub const HISTORICAL_WEEK: &str = "INSERT INTO weekly(week,provider,model,tokens)
SELECT ?1,provider,model,sum(tokens) FROM usage WHERE day>=?1 AND day<date(?1,'+7 days')
GROUP BY provider,model ON CONFLICT(week,provider,model) DO UPDATE SET tokens=excluded.tokens";
pub const DROP_REPLACED: &str = include_str!("drop_replaced.sql");
pub const INGEST: &str = include_str!("ingest.sql");
/// The weeks [`WEEKLY`] recomputes, dropped before it runs.
pub const WEEKLY_CLEAR: &str = "DELETE FROM weekly WHERE week>=date(?1,'-35 days') AND week<?1";
pub const WEEKLY: &str = include_str!("weekly.sql");
pub const STANDINGS: &str = include_str!("standings.sql");
/// Statements that apply one usage report, run in order in one transaction
/// with `?1` installation, `?2` day and `?3` the report's rows as JSON.
pub const APPLY_REPORT: [&str; 2] = [DROP_REPLACED, INGEST];
/// Statements that rebuild the five weeks before the Monday `?1`.
pub const ROLL_UP: [&str; 2] = [WEEKLY_CLEAR, WEEKLY];
/// Statements that rebuild the week of the Monday `?1`.
pub const ROLL_UP_WEEK: [&str; 2] = [HISTORICAL_CLEAR, HISTORICAL_WEEK];
pub const PROFILE: &str = "INSERT INTO profiles(installation,nickname,changed_ms,show_mix) VALUES (?1,coalesce(?2,''),?3,coalesce(?4,0))
ON CONFLICT(installation) DO UPDATE SET nickname=coalesce(?2,nickname),changed_ms=excluded.changed_ms,show_mix=coalesce(?4,show_mix)
WHERE excluded.changed_ms > profiles.changed_ms";
pub const PROFILE_DOMAIN: &[u8] = b"tokenmon.xyz/v1/profile\0";

/// The earliest date a custom range may start: the leaderboard's launch month.
pub const CUSTOM_START: &str = "2026-10-01";

/// Community tokens per UTC date in `?1..=?2`, only for dates with reports.
pub const DAILY_TOTALS: &str = "SELECT day,CAST(sum(tokens) AS TEXT) AS tokens,count(DISTINCT installation) AS ids FROM usage WHERE day>=?1 AND day<=?2 GROUP BY day ORDER BY day";

/// One UTC date of [`DAILY_TOTALS`]. Tokens are text so JavaScript keeps
/// every digit of large sums.
#[derive(Debug, Deserialize, Serialize, PartialEq)]
pub struct DailyTotal {
    pub day: String,
    pub tokens: String,
    pub ids: u32,
}

/// Community tokens per provider and model in `?1..=?2`, largest first.
pub const MODEL_TOTALS: &str = "SELECT provider,model,CAST(sum(tokens) AS TEXT) AS tokens FROM usage WHERE day>=?1 AND day<=?2 GROUP BY provider,model ORDER BY sum(tokens) DESC,provider,model LIMIT 100";

/// Community model totals of the latest week that has a rollup.
pub const WEEKLY_TOTALS: &str = "SELECT week,provider,model,CAST(tokens AS TEXT) AS tokens FROM weekly WHERE week=(SELECT max(week) FROM weekly) ORDER BY weekly.tokens DESC,provider,model LIMIT 100";

/// One provider and model of [`MODEL_TOTALS`].
#[derive(Debug, Deserialize, Serialize, PartialEq)]
pub struct ModelTotal {
    pub provider: String,
    pub model: String,
    pub tokens: String,
}

/// One row of [`WEEKLY_TOTALS`]; `week` is its Monday.
#[derive(Debug, Deserialize, Serialize, PartialEq)]
pub struct WeeklyTotal {
    pub week: String,
    pub provider: String,
    pub model: String,
    pub tokens: String,
}

/// One model of one installation in [`MODEL_MIX`].
#[derive(Debug, Deserialize, Serialize, PartialEq)]
pub struct MixRow {
    pub id: String,
    pub nickname: String,
    pub model: String,
    pub tokens: String,
}

/// Tokens per model in `?1..=?2` for the 50 largest installations that chose
/// to show their model mix. Nobody else appears.
pub const MODEL_MIX: &str = include_str!("mix.sql");

/// Standings windows the leaderboard offers, by their `?period=` value.
pub const PERIODS: [&str; 8] = [
    "today",
    "yesterday",
    "week",
    "30d",
    "month",
    "last_month",
    "all",
    "custom",
];

/// Inclusive UTC dates covered by a standings window, or `None` for an
/// unknown period or an invalid custom range.
///
/// Reports are daily UTC totals, so every window covers whole UTC dates.
/// `today` and `yesterday` are single dates. `week` and `30d` include today. `month` runs from the first of the
/// current UTC month and `last_month` covers the whole previous month.
/// `custom` needs canonical `YYYY-MM-DD` dates with
/// `CUSTOM_START <= from <= to <= today`.
pub fn period_range(
    period: &str,
    from: Option<&str>,
    to: Option<&str>,
    today: NaiveDate,
) -> Option<(NaiveDate, NaiveDate)> {
    let epoch = NaiveDate::from_ymd_opt(1970, 1, 1)?;
    let back = |days| today.checked_sub_days(Days::new(days));
    let first = today.with_day(1)?;
    let range = match period {
        "today" => (today, today),
        "yesterday" => (back(1)?, back(1)?),
        "week" => (back(6)?, today),
        "30d" => (back(29)?, today),
        "month" => (first, today),
        "last_month" => (first.checked_sub_months(Months::new(1))?, first.pred_opt()?),
        "all" => (epoch, today),
        "custom" => {
            let parse = |s: Option<&str>| {
                let s = s?;
                let date = s.parse::<NaiveDate>().ok()?;
                (date.to_string() == s).then_some(date)
            };
            let range = (parse(from)?, parse(to)?);
            if range.0 < CUSTOM_START.parse().ok()? {
                return None;
            }
            range
        }
        _ => return None,
    };
    (range.0 <= range.1 && range.1 <= today && range.0 >= epoch).then_some(range)
}

#[derive(Deserialize, Serialize)]
pub struct Standing {
    pub id: String,
    pub nickname: String,
    pub metric: String,
    pub value: String,
    pub place: u32,
    pub below: u32,
    pub participants: u32,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Profile {
    changed_ms: i64,
    /// Absent leaves the stored name as it is; the empty string removes it.
    #[serde(default)]
    nickname: Option<String>,
    /// Absent leaves the stored choice as it is.
    #[serde(default)]
    show_mix: Option<bool>,
}

pub const MODELS: &str = "SELECT week || ' · ' || provider || ' / ' || model AS label, CAST(tokens AS TEXT) AS tokens FROM weekly WHERE week=(SELECT max(week) FROM weekly) ORDER BY weekly.tokens DESC, label LIMIT 100";
pub const DOMAIN: &[u8] = b"tokenmon.xyz/v1/stats\0";
pub const LIMIT: usize = 16384;

#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Row {
    pub provider: String,
    pub model: String,
    pub tokens: u64,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Submission {
    sent_at: i64,
    day: String,
    platform: String,
    version: String,
    rows: Vec<Row>,
}

/// Queue records deliberately omit IP, signature and client metadata.
#[derive(Debug, Serialize, Deserialize)]
pub enum Job {
    Usage {
        installation: String,
        day: String,
        rows: Vec<Row>,
    },
    Profile {
        installation: String,
        #[serde(default)]
        nickname: Option<String>,
        changed_ms: i64,
        #[serde(default)]
        show_mix: Option<bool>,
    },
    Rollup {
        monday: String,
    },
}

fn authenticate(domain: &[u8], body: &[u8], public: &str, signature: &str) -> Option<String> {
    if body.len() > LIMIT || public.len() != 64 || signature.len() != 128 {
        return None;
    }
    let mut bytes = [0; 32];
    hex::decode_to_slice(public, &mut bytes).ok()?;
    let key = VerifyingKey::from_bytes(&bytes).ok()?;
    let sig = Signature::from_slice(&hex::decode(signature).ok()?).ok()?;
    key.verify_strict(&[domain, body].concat(), &sig).ok()?;
    Some(hex::encode(bytes))
}

/// Only the holder of the signing key can name or clear this identity.
/// The empty string explicitly removes the public nickname.
pub fn verify_profile(body: &[u8], public: &str, signature: &str, now_ms: i64) -> Option<Job> {
    let installation = authenticate(PROFILE_DOMAIN, body, public, signature)?;
    let Profile {
        nickname,
        changed_ms,
        show_mix,
    } = serde_json::from_slice(body).ok()?;
    if changed_ms.abs_diff(now_ms) > 300_000
        || nickname.as_deref().is_some_and(|name| {
            name.len() > 24
                || !name
                    .bytes()
                    .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'-' | b'_'))
        })
    {
        return None;
    }
    Some(Job::Profile {
        installation,
        nickname,
        changed_ms,
        show_mix,
    })
}

pub fn verify(body: &[u8], public: &str, signature: &str, now: i64) -> Option<Job> {
    let installation = authenticate(DOMAIN, body, public, signature)?;
    let data: Submission = serde_json::from_slice(body).ok()?;
    let day = data.day.parse::<NaiveDate>().ok()?;
    let today = DateTime::from_timestamp(now, 0)?.date_naive();
    if data.sent_at.abs_diff(now) > 300
        || day > today
        || day < NaiveDate::from_ymd_opt(1970, 1, 1)?
        || day.to_string() != data.day
        || !matches!(data.platform.as_str(), "macos" | "linux" | "windows")
        || data.version.len() > 32
        || data.version.split('.').count() != 3
        || !data.version.split('.').all(|n| n.parse::<u32>().is_ok())
        || !(1..=64).contains(&data.rows.len())
    {
        return None;
    }
    let mut seen = BTreeSet::new();
    for row in &data.rows {
        if !matches!(
            row.provider.as_str(),
            "claude" | "cursor" | "opencode" | "openrouter"
        ) || row.model.is_empty()
            || row.model.len() > 96
            || !row
                .model
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"-._:/".contains(&b))
            || !(1..=1_000_000_000_000).contains(&row.tokens)
            || !seen.insert((&row.provider, &row.model))
        {
            return None;
        }
    }
    Some(Job::Usage {
        installation,
        day: data.day,
        rows: data.rows,
    })
}

#[derive(Deserialize, Serialize)]
pub struct Entry {
    pub label: String,
    pub tokens: String,
}

pub fn page(title: &str, rows: &[Entry]) -> String {
    let mut out = format!(
        r#"<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TokenMon · {title}</title><style>body{{font:16px system-ui;background:#101620;color:#edf4ff;max-width:52rem;margin:5vh auto;padding:1rem}}a{{color:#83cdfa}}table{{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}}td,th{{padding:.8rem;border-bottom:1px solid #35404f;text-align:right}}td:nth-child(2),th:nth-child(2){{text-align:left;overflow-wrap:anywhere}}p{{color:#afc2d8}}</style><nav><a href="/">TokenMon</a> · <a href="/leaderboard">Installations</a> · <a href="/leaderboard/weekly">Weekly models</a></nav><h1>{title}</h1><p>Opt-in, self-reported token counts · UTC · Top 100</p>"#
    );
    if rows.is_empty() {
        out.push_str("<p>No reports yet.</p>");
    } else {
        out.push_str("<table><tr><th>Rank</th><th>Entry</th><th>Tokens</th></tr>");
        for (i, row) in rows.iter().enumerate() {
            let escape = |s: &str| {
                s.replace('&', "&amp;")
                    .replace('<', "&lt;")
                    .replace('>', "&gt;")
            };
            out.push_str(&format!(
                "<tr><td>{}</td><td>{}</td><td>{}</td></tr>",
                i + 1,
                escape(&row.label),
                escape(&row.tokens)
            ));
        }
        out.push_str("</table>");
    }
    out.push_str("</html>");
    out
}
