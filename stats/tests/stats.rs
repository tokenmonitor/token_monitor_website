//! Exercise the production signature contract and SQLite statements.
use ed25519_dalek::{Signer, SigningKey};
use rusqlite::Connection;
use tokenmon_stats::*;

fn signed(body: &[u8]) -> (String, String) {
    let key = SigningKey::from_bytes(&[42; 32]);
    (
        hex::encode(key.verifying_key().to_bytes()),
        hex::encode(key.sign(&[DOMAIN, body].concat()).to_bytes()),
    )
}
const NOW: i64 = 1797292800;

/// Verify the exact wire bytes and reject stale, oversized or unexpected input.
#[test]
fn authentication() {
    let mut payload = serde_json::json!({"sent_at":NOW,"day":"2026-12-13","platform":"linux","version":"1.16.0","rows":[{"provider":"cursor","model":"composer","tokens":42}]});
    let bytes = serde_json::to_vec(&payload).unwrap();
    let (key, sig) = signed(&bytes);
    assert!(verify(&bytes, &key, &sig, NOW).is_some());
    assert!(verify(&bytes, &key, &sig, NOW + 301).is_none());
    assert!(verify(&bytes, &key, &sig, NOW - 301).is_none());
    assert!(verify(&bytes, &key, "", NOW).is_none());
    let mut changed = bytes.clone();
    changed.push(b' ');
    assert!(verify(&changed, &key, &sig, NOW).is_none());
    assert!(verify(&vec![0; LIMIT + 1], &key, &sig, NOW).is_none());
    for bad in ["", "@mail", "../bad name", "<b>"] {
        payload["rows"][0]["model"] = bad.into();
        let body = serde_json::to_vec(&payload).unwrap();
        let (pk, s) = signed(&body);
        assert!(verify(&body, &pk, &s, NOW).is_none());
    }
    payload["rows"][0]["model"] = "safe".into();
    for (date, valid) in [
        ("2026-12-15", true),
        ("2026-12-16", false),
        ("2024-01-01", true),
        ("1969-12-31", false),
    ] {
        payload["day"] = date.into();
        let body = serde_json::to_vec(&payload).unwrap();
        let (public, signature) = signed(&body);
        assert_eq!(verify(&body, &public, &signature, NOW).is_some(), valid);
    }
    payload["day"] = "2026-12-13".into();
    payload["prompt"] = "private".into();
    let body = serde_json::to_vec(&payload).unwrap();
    let (pk, s) = signed(&body);
    assert!(verify(&body, &pk, &s, NOW).is_none());
}

/// A retry or a late lower observation cannot increase the leaderboard.
#[test]
fn replay_and_rollup() {
    let db = Connection::open_in_memory().unwrap();
    db.execute_batch(include_str!("../migrations/0001_usage.sql"))
        .unwrap();
    for (key, n) in [("a", 8), ("a", 8), ("a", 12), ("a", 7), ("b", 4)] {
        report(&db, key, "2026-12-13", &[("cursor", "composer", n)]);
    }
    for n in [2, 4, 4, 1] {
        report(&db, "a", "2026-12-14", &[("cursor", "composer", n)]);
    }
    for _ in 0..2 {
        db.execute(WEEKLY, ["2026-12-14"]).unwrap();
    }
    let (name, n): (String, String) = db
        .query_row(MODELS, [], |r| Ok((r.get(0)?, r.get(1)?)))
        .unwrap();
    assert_eq!(
        (name.as_str(), n.as_str()),
        ("2026-12-07 · cursor / composer", "16")
    );
    db.execute_batch(include_str!("../migrations/0002_profiles.sql"))
        .unwrap();
    assert_eq!(
        db.query_row(
            &format!("SELECT value FROM ({STANDINGS}) WHERE metric='tokens' AND id='a'"),
            ["", "2026-12-08", "2026-12-14"],
            |r| r.get::<_, String>(0)
        )
        .unwrap(),
        "16"
    );
}

/// Render only escaped, aggregate labels.
#[test]
fn public_output() {
    let html = page(
        "Top",
        &[Entry {
            label: "<x>".into(),
            tokens: "3".into(),
        }],
    );
    assert!(html.contains("&lt;x&gt;"));
    assert!(!html.contains("<x>"));
    assert!(page("Top", &[]).contains("No reports"));
}

#[test]
fn profile_authentication() {
    let key = SigningKey::from_bytes(&[42; 32]);
    let now = NOW * 1000;
    for nickname in ["", "a_b-9", "<script>", "a b", "1234567890123456789012345"] {
        let body =
            serde_json::to_vec(&serde_json::json!({"nickname":nickname,"changed_ms":now})).unwrap();
        let (pk, other) = signed(&body);
        let sig = hex::encode(key.sign(&[PROFILE_DOMAIN, &body].concat()).to_bytes());
        assert_eq!(
            verify_profile(&body, &pk, &sig, now).is_some(),
            matches!(nickname, "" | "a_b-9")
        );
        assert!(verify_profile(&body, &pk, &other, now).is_none());
        assert!(verify_profile(&body, &pk, &sig, now + 300001).is_none());
        assert!(verify_profile(&[body.as_slice(), b" "].concat(), &pk, &sig, now).is_none());
    }
}

#[test]
fn full_cohort_and_profile_retries() {
    let db = Connection::open_in_memory().unwrap();
    db.execute_batch(include_str!("../migrations/0001_usage.sql"))
        .unwrap();
    db.execute_batch(include_str!("../migrations/0002_profiles.sql"))
        .unwrap();
    for i in 1..=102 {
        db.execute(
            "INSERT INTO usage VALUES(?1,'2026-12-13','a','b',?2)",
            (format!("{i:016x}"), i),
        )
        .unwrap();
    }
    db.execute_batch(include_str!("../migrations/0003_show_mix.sql"))
        .unwrap();
    let me = "0000000000000001";
    for (name, t) in [("fern", 1), ("", 3), ("late", 2)] {
        db.execute(PROFILE, (me, name, t, None::<u8>)).unwrap();
    }
    db.execute_batch("INSERT INTO usage VALUES ('outside','2026-12-15','a','b',1000),('outside','2026-12-07','a','b',1000)").unwrap();
    let sql = STANDINGS;
    for _ in 0..2 {
        db.execute(HISTORICAL_WEEK, ["2026-12-07"]).unwrap();
    }
    let sum: i64 = db
        .query_row("SELECT sum(tokens) FROM weekly", [], |r| r.get(0))
        .unwrap();
    assert_eq!(sum, 1000 + 102 * 103 / 2);
    let all: (String, i32) = db
        .query_row(
            &format!(
                "SELECT value,participants FROM ({sql}) WHERE metric='tokens' AND id='outside'"
            ),
            ["", "1970-01-01", "2026-12-14"],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .unwrap();
    assert_eq!(all, ("1000".into(), 103));
    for (metric, rank) in [("tokens", 102), ("peak", 102), ("days", 1)] {
        let row:(String,i32,i32,i32)=db.query_row(&format!("SELECT nickname,place,below,participants FROM ({sql}) WHERE id=?1 AND metric=?4"),[me,"2026-12-08","2026-12-14",metric],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?,r.get(3)?))).unwrap();
        assert_eq!(row, (String::new(), rank, 0, 102));
    }
}

/// Each leaderboard window maps to whole UTC dates; bad ranges are refused.
#[test]
fn periods() {
    let d = |s: &str| s.parse::<chrono::NaiveDate>().unwrap();
    let today = d("2026-03-31");
    let range =
        |p: &str| period_range(p, None, None, today).map(|(a, b)| (a.to_string(), b.to_string()));
    let pair = |a: &str, b: &str| Some((a.to_string(), b.to_string()));
    assert_eq!(range("today"), pair("2026-03-31", "2026-03-31"));
    assert_eq!(range("yesterday"), pair("2026-03-30", "2026-03-30"));
    assert_eq!(range("day"), None);
    assert_eq!(
        period_range("yesterday", None, None, d("2026-03-01")),
        Some((d("2026-02-28"), d("2026-02-28")))
    );
    assert_eq!(range("week"), pair("2026-03-25", "2026-03-31"));
    assert_eq!(range("30d"), pair("2026-03-02", "2026-03-31"));
    assert_eq!(range("month"), pair("2026-03-01", "2026-03-31"));
    assert_eq!(range("last_month"), pair("2026-02-01", "2026-02-28"));
    assert_eq!(range("all"), pair("1970-01-01", "2026-03-31"));
    assert_eq!(range("year"), None);
    assert_eq!(range("custom"), None);
    assert_eq!(
        period_range("last_month", None, None, d("2026-01-05")),
        Some((d("2025-12-01"), d("2025-12-31")))
    );
    assert_eq!(
        period_range("month", None, None, d("2026-01-01")),
        Some((d("2026-01-01"), d("2026-01-01")))
    );
    for p in PERIODS.iter().filter(|p| **p != "custom") {
        assert!(period_range(p, None, None, today).is_some(), "{p}");
    }
    // Custom ranges start no earlier than the leaderboard's launch month.
    let today = d("2027-03-31");
    let custom = |a, b| period_range("custom", Some(a), Some(b), today);
    assert_eq!(
        custom("2026-10-01", "2026-10-01"),
        Some((d("2026-10-01"), d("2026-10-01")))
    );
    assert_eq!(
        custom("2027-01-10", "2027-02-03"),
        Some((d("2027-01-10"), d("2027-02-03")))
    );
    assert_eq!(custom("2027-03-31", "2027-03-31"), Some((today, today)));
    assert_eq!(CUSTOM_START, "2026-10-01");
    for (a, b) in [
        ("2026-09-30", "2026-10-05"),
        ("2027-02-03", "2027-01-10"),
        ("2027-03-01", "2027-04-01"),
        ("1969-12-31", "2027-01-01"),
        ("2027-1-10", "2027-02-03"),
        ("2027-01-10", ""),
        ("2027-02-30", "2027-03-01"),
    ] {
        assert_eq!(custom(a, b), None, "{a}..{b}");
    }
}

/// The range filter keeps only the selected UTC dates.
#[test]
fn standings_follow_the_selected_range() {
    let db = Connection::open_in_memory().unwrap();
    db.execute_batch(include_str!("../migrations/0001_usage.sql"))
        .unwrap();
    db.execute_batch(include_str!("../migrations/0002_profiles.sql"))
        .unwrap();
    db.execute_batch("INSERT INTO usage VALUES ('a','2026-02-27','p','m',5),('a','2026-03-01','p','m',7),('a','2026-03-31','p','m',11),('b','2026-03-30','p','m',3)").unwrap();
    let total = |from: &str, to: &str| -> Vec<(String, String)> {
        let mut q = db
            .prepare(&format!(
                "SELECT id,value FROM ({STANDINGS}) WHERE metric='tokens' ORDER BY id"
            ))
            .unwrap();
        q.query_map(["", from, to], |r| Ok((r.get(0)?, r.get(1)?)))
            .unwrap()
            .map(Result::unwrap)
            .collect()
    };
    let today = "2026-03-31".parse().unwrap();
    for (period, expected) in [
        ("today", vec![("a", "11")]),
        ("yesterday", vec![("b", "3")]),
        ("month", vec![("a", "18"), ("b", "3")]),
        ("last_month", vec![("a", "5")]),
        ("all", vec![("a", "23"), ("b", "3")]),
    ] {
        let (from, to) = period_range(period, None, None, today).unwrap();
        let expected: Vec<_> = expected
            .into_iter()
            .map(|(a, b)| (a.to_string(), b.to_string()))
            .collect();
        assert_eq!(
            total(&from.to_string(), &to.to_string()),
            expected,
            "{period}"
        );
    }
}

/// Community totals per date, only for dates with reports, within the range.
#[test]
fn daily_totals() {
    let db = Connection::open_in_memory().unwrap();
    db.execute_batch(include_str!("../migrations/0001_usage.sql"))
        .unwrap();
    db.execute_batch("INSERT INTO usage VALUES ('a','2026-10-01','p','m',5),('a','2026-10-01','p','n',1),('b','2026-10-01','p','m',2),('a','2026-10-03','p','m',7),('a','2026-09-30','p','m',99),('b','2026-10-04','p','m',1000000000000)").unwrap();
    let mut q = db.prepare(DAILY_TOTALS).unwrap();
    let rows: Vec<DailyTotal> = q
        .query_map(["2026-10-01", "2026-10-04"], |r| {
            Ok(DailyTotal {
                day: r.get(0)?,
                tokens: r.get(1)?,
                ids: r.get(2)?,
            })
        })
        .unwrap()
        .map(Result::unwrap)
        .collect();
    let t = |day: &str, tokens: &str, ids| DailyTotal {
        day: day.into(),
        tokens: tokens.into(),
        ids,
    };
    assert_eq!(
        rows,
        vec![
            t("2026-10-01", "8", 2),
            t("2026-10-03", "7", 1),
            t("2026-10-04", "1000000000000", 1)
        ]
    );
}

fn migrated() -> Connection {
    let db = Connection::open_in_memory().unwrap();
    for sql in [
        include_str!("../migrations/0001_usage.sql"),
        include_str!("../migrations/0002_profiles.sql"),
        include_str!("../migrations/0003_show_mix.sql"),
    ] {
        db.execute_batch(sql).unwrap();
    }
    db
}

/// A member appears in the model mix only after opting in; a later change that
/// omits the choice keeps it, and switching it off removes them.
#[test]
fn model_mix_is_opt_in() {
    let db = migrated();
    db.execute_batch("INSERT INTO usage VALUES ('a','2026-12-13','claude','opus',5),('a','2026-12-14','claude','sonnet',9),('b','2026-12-13','cursor','composer',50)").unwrap();
    let mix = || -> Vec<(String, String, String)> {
        db.prepare(MODEL_MIX)
            .unwrap()
            .query_map(["2026-12-13", "2026-12-14"], |r| {
                Ok((r.get(0)?, r.get(2)?, r.get(3)?))
            })
            .unwrap()
            .map(Result::unwrap)
            .collect()
    };
    assert!(mix().is_empty());
    db.execute(PROFILE, ("a", "fern", 1, Some(1u8))).unwrap();
    let shown = [
        ("a".into(), "sonnet".into(), "9".into()),
        ("a".into(), "opus".into(), "5".into()),
    ];
    assert_eq!(mix(), shown);
    db.execute(PROFILE, ("a", "moss", 2, None::<u8>)).unwrap();
    assert_eq!(mix(), shown);
    db.execute(PROFILE, ("a", "moss", 3, Some(0u8))).unwrap();
    assert!(mix().is_empty());
}

/// Model totals sum every installation over exactly the requested dates.
#[test]
fn model_totals_follow_the_window() {
    let db = migrated();
    db.execute_batch("INSERT INTO usage VALUES ('a','2026-12-13','claude','opus',5),('b','2026-12-14','claude','opus',7),('a','2026-12-14','cursor','composer',20),('a','2026-12-10','claude','opus',100)").unwrap();
    let rows: Vec<(String, String, String)> = db
        .prepare(MODEL_TOTALS)
        .unwrap()
        .query_map(["2026-12-13", "2026-12-14"], |r| {
            Ok((r.get(0)?, r.get(1)?, r.get(2)?))
        })
        .unwrap()
        .map(Result::unwrap)
        .collect();
    assert_eq!(
        rows,
        [
            ("cursor".into(), "composer".into(), "20".into()),
            ("claude".into(), "opus".into(), "12".into())
        ]
    );
    db.execute(WEEKLY, ["2026-12-14"]).unwrap();
    let (week, tokens): (String, String) = db
        .query_row(WEEKLY_TOTALS, [], |r| Ok((r.get(0)?, r.get(3)?)))
        .unwrap();
    assert_eq!((week.as_str(), tokens.as_str()), ("2026-12-07", "105"));
}

/// The signed profile carries the model-mix choice, and may leave it out.
#[test]
fn profile_carries_the_mix_choice() {
    let key = SigningKey::from_bytes(&[42; 32]);
    let now = NOW * 1000;
    let public = hex::encode(key.verifying_key().to_bytes());
    for (extra, expected) in [
        (serde_json::json!({}), None),
        (serde_json::json!({"show_mix":true}), Some(true)),
        (serde_json::json!({"show_mix":false}), Some(false)),
    ] {
        let mut body = serde_json::json!({"nickname":"fern","changed_ms":now});
        body.as_object_mut()
            .unwrap()
            .extend(extra.as_object().unwrap().clone());
        let body = serde_json::to_vec(&body).unwrap();
        let sig = hex::encode(key.sign(&[PROFILE_DOMAIN, &body].concat()).to_bytes());
        let Some(Job::Profile { show_mix, .. }) = verify_profile(&body, &public, &sig, now) else {
            panic!("valid profile")
        };
        assert_eq!(show_mix, expected);
    }
}

/// A profile without a nickname keeps the stored name; an empty one removes it.
#[test]
fn a_profile_without_a_nickname_keeps_the_name() {
    let db = migrated();
    let put = |name: Option<&str>, changed: i64, show: Option<u8>| {
        db.execute(PROFILE, rusqlite::params!["a", name, changed, show])
            .unwrap();
        db.query_row(
            "SELECT nickname, show_mix FROM profiles WHERE installation='a'",
            [],
            |r| Ok((r.get::<_, String>(0)?, r.get::<_, u8>(1)?)),
        )
        .unwrap()
    };
    assert_eq!(put(None, 1, Some(1)), (String::new(), 1));
    assert_eq!(put(Some("fern"), 2, None), ("fern".into(), 1));
    assert_eq!(put(None, 3, Some(0)), ("fern".into(), 0));
    assert_eq!(put(Some(""), 4, None), (String::new(), 0));
}

/// Apply one report of `(provider, model, tokens)` rows as the worker does.
fn report(db: &Connection, installation: &str, day: &str, rows: &[(&str, &str, u64)]) {
    let rows: Vec<_> = rows
        .iter()
        .map(|(provider, model, tokens)| {
            serde_json::json!({"provider":provider,"model":model,"tokens":tokens})
        })
        .collect();
    let rows = serde_json::Value::from(rows).to_string();
    let transaction = db.unchecked_transaction().unwrap();
    for sql in APPLY_REPORT {
        transaction
            .execute(sql, [installation, day, &rows])
            .unwrap();
    }
    transaction.commit().unwrap();
}

/// Every usage row as `installation day provider/model=tokens`.
fn stored(db: &Connection) -> Vec<String> {
    db.prepare("SELECT installation||' '||day||' '||provider||'/'||model||'='||tokens FROM usage ORDER BY installation,day,provider,model")
        .unwrap()
        .query_map([], |r| r.get(0))
        .unwrap()
        .map(Result::unwrap)
        .collect()
}

const DAY: &str = "2026-12-13";

/// A report that names the same usage differently replaces the provider's day,
/// whether its total is equal or higher.
#[test]
fn renamed_models_replace_the_old_rows() {
    for (opus, sonnet) in [(6, 4), (8, 5)] {
        let db = migrated();
        report(
            &db,
            "a",
            DAY,
            &[("claude", "other", 6), ("claude", "old", 4)],
        );
        report(
            &db,
            "a",
            DAY,
            &[("claude", "opus", opus), ("claude", "sonnet", sonnet)],
        );
        assert_eq!(
            stored(&db),
            [
                format!("a {DAY} claude/opus={opus}"),
                format!("a {DAY} claude/sonnet={sonnet}")
            ]
        );
    }
}

/// A model may fall while the provider's total does not.
#[test]
fn a_current_report_sets_every_model_it_names() {
    let db = migrated();
    report(
        &db,
        "a",
        DAY,
        &[("claude", "opus", 6), ("claude", "sonnet", 4)],
    );
    report(
        &db,
        "a",
        DAY,
        &[("claude", "opus", 3), ("claude", "sonnet", 9)],
    );
    assert_eq!(
        stored(&db),
        [
            format!("a {DAY} claude/opus=3"),
            format!("a {DAY} claude/sonnet=9")
        ]
    );
}

/// A late message with a lower total neither lowers rows nor adds names.
#[test]
fn a_stale_report_changes_nothing() {
    let db = migrated();
    report(
        &db,
        "a",
        DAY,
        &[("claude", "opus", 6), ("claude", "sonnet", 4)],
    );
    let before = stored(&db);
    report(&db, "a", DAY, &[("claude", "other", 9)]);
    report(
        &db,
        "a",
        DAY,
        &[("claude", "opus", 7), ("claude", "other", 2)],
    );
    assert_eq!(stored(&db), before);
}

/// Replacing is limited to the installation, day and provider reported, and
/// each provider of one report is judged on its own total.
#[test]
fn replacing_leaves_everything_else() {
    let db = migrated();
    report(
        &db,
        "a",
        DAY,
        &[
            ("claude", "other", 5),
            ("cursor", "composer", 8),
            ("opencode", "glm", 3),
        ],
    );
    report(&db, "a", "2026-12-12", &[("claude", "other", 5)]);
    report(&db, "b", DAY, &[("claude", "other", 5)]);
    report(
        &db,
        "a",
        DAY,
        &[("claude", "opus", 5), ("cursor", "auto", 2)],
    );
    assert_eq!(
        stored(&db),
        [
            "a 2026-12-12 claude/other=5",
            "a 2026-12-13 claude/opus=5",
            "a 2026-12-13 cursor/composer=8",
            "a 2026-12-13 opencode/glm=3",
            "b 2026-12-13 claude/other=5",
        ]
    );
}

/// The app splits a day at 64 rows, so neither chunk removes the other's rows.
#[test]
fn chunks_of_one_day_only_add_and_raise() {
    let db = migrated();
    report(&db, "a", DAY, &[("claude", "other", 1)]);
    let names: Vec<String> = (0..70).map(|i| format!("m{i:02}")).collect();
    let chunk = |range: std::ops::Range<usize>, tokens| -> Vec<(&str, &str, u64)> {
        names[range]
            .iter()
            .map(|name| ("opencode", name.as_str(), tokens))
            .collect()
    };
    let head = [chunk(0..63, 1), vec![("claude", "opus", 2)]].concat();
    assert_eq!(head.len(), 64);
    report(&db, "a", DAY, &head);
    assert_eq!(stored(&db).len(), 65);
    // The tail's own total exceeds everything stored for its provider.
    let tail = chunk(63..70, 100);
    report(&db, "a", DAY, &tail);
    assert_eq!(stored(&db).len(), 72);
    report(&db, "a", DAY, &chunk(0..5, 1));
    report(&db, "a", DAY, &chunk(63..65, 50));
    assert_eq!(stored(&db).len(), 72);
    assert!(stored(&db).contains(&format!("a {DAY} opencode/m63=100")));
}

/// A rebuilt week holds only the models usage still has; other weeks stay.
#[test]
fn weekly_totals_drop_renamed_models() {
    let weeks = |db: &Connection| -> Vec<String> {
        db.prepare("SELECT week||' '||model||'='||tokens FROM weekly ORDER BY week,model")
            .unwrap()
            .query_map([], |r| r.get(0))
            .unwrap()
            .map(Result::unwrap)
            .collect()
    };
    for (statements, monday) in [(ROLL_UP, "2026-12-14"), (ROLL_UP_WEEK, "2026-12-07")] {
        let db = migrated();
        db.execute_batch("INSERT INTO weekly VALUES ('2026-10-05','claude','old',1),('2026-12-14','claude','current',2)").unwrap();
        report(&db, "a", DAY, &[("claude", "other", 10)]);
        for sql in statements {
            db.execute(sql, [monday]).unwrap();
        }
        report(&db, "a", DAY, &[("claude", "opus", 10)]);
        for sql in statements {
            db.execute(sql, [monday]).unwrap();
        }
        assert_eq!(
            weeks(&db),
            [
                "2026-10-05 old=1",
                "2026-12-07 opus=10",
                "2026-12-14 current=2"
            ]
        );
    }
}
