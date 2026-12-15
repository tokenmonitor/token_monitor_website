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
    let sql = RANKINGS.replace("'now'", "'2026-12-14'");
    assert_eq!(
        db.query_row(&sql, [], |r| r.get::<_, String>(1)).unwrap(),
        "12"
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
