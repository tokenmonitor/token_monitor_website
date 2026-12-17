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
        let rows = serde_json::json!([{"provider":"cursor","model":"composer","tokens":n}]);
        db.execute(INGEST, [key, "2026-12-13", &rows.to_string()])
            .unwrap();
    }
    for n in [2, 4, 4, 1] {
        db.execute(
            INGEST,
            [
                "a",
                "2026-12-14",
                &serde_json::json!([{"provider":"cursor","model":"composer","tokens":n}])
                    .to_string(),
            ],
        )
        .unwrap();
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
    let sql = STANDINGS.replace("'now'", "'2026-12-14'");
    assert_eq!(
        db.query_row(
            &format!("SELECT value FROM ({sql}) WHERE metric='tokens' AND id='a'"),
            ["", "week"],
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
    let me = "0000000000000001";
    for (name, t) in [("fern", 1), ("", 3), ("late", 2)] {
        db.execute(PROFILE, (me, name, t)).unwrap();
    }
    db.execute_batch("INSERT INTO usage VALUES ('outside','2026-12-15','a','b',1000),('outside','2026-12-07','a','b',1000)").unwrap();
    let sql = STANDINGS.replace("'now'", "'2026-12-14'");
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
            ["", "all"],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .unwrap();
    assert_eq!(all, ("1000".into(), 103));
    for (metric, rank) in [("tokens", 102), ("peak", 102), ("days", 1)] {
        let row:(String,i32,i32,i32)=db.query_row(&format!("SELECT nickname,place,below,participants FROM ({sql}) WHERE id=?1 AND metric=?3"),[me,"week",metric],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?,r.get(3)?))).unwrap();
        assert_eq!(row, (String::new(), rank, 0, 102));
    }
}
