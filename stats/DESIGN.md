# TokenMon public statistics v1

The website repository owns the Rust Worker, schema, report pages and deployment. The desktop repository owns key storage, explicit consent and uploads. Paid boards remain a separate project.

## Data path

1. Only after opt-in, a desktop installation sends cumulative UTC counts for a UTC day, including the current day to POST /api/v1/stats. Each report carries an Ed25519 signature, public key, Unix timestamp, version, platform and up to 64 provider/model counts. Nicknames are optional and signed separately. The key is a persistent pseudonym. Anyone can correlate its public totals. Never send prompts, account identifiers, paths, project names or credentials.
2. The Rust Worker verifies size, signature, freshness and schema. Per-IP and per-key rate limits protect ingestion. Only validated fields go on Cloudflare Queues. A 202 means the queue accepted the report. It does not guarantee database commit.
3. One consumer (max_concurrency = 1) executes a transactional batch of prepared SQLite statements on Cloudflare D1. HTTP handlers never write to SQLite. Delivery can repeat or arrive out of order. The primary key is (installation, UTC day, provider, model). Keep the largest cumulative count, never increment on receipt. A duplicate within the timestamp window therefore cannot change totals. Failed batches retry and exhausted messages go to a dead-letter queue.
4. Public read routes show rankings by installation and aggregate provider/model usage. A scheduled event enqueues a weekly rollup through the same writer. Weeks start Monday UTC. Treat results as self-reported. Signatures authenticate the installation, not the usage. A single user may create many identities and reported sources may overlap.

## Operations

Test on pull requests. On each main push or manual main dispatch, test Rust and SQLite, compile to WebAssembly, apply versioned D1 migrations and deploy via Wrangler. Keep Cloudflare credentials in GitHub Actions secrets. Isolate API and leaderboard routes from existing static pages. Monitor queue age, dead letters, D1 duration and throttling. If one writer saturates, increase batch efficiency before considering partitioning.

## Privacy and abuse

Use provider-approved model identifiers or a generic category for unknown/custom names. Never log request bodies or store IP addresses. Do not use these rankings for financial rewards. Before public rollout, document retention, deletion and incident handling, verify rate limits, and test revocation. Key rotation starts a new identity.

## Wire format

Send UTF-8 JSON with Content-Length, no compression and at most 16 KiB. X-TokenMon-Key holds 32 hex-encoded public-key bytes. X-TokenMon-Signature holds the 64-byte hex Ed25519 signature over the ASCII string tokenmon.xyz/v1/stats followed by a zero byte and the exact body bytes. Clocks may differ by five minutes. Each body covers a UTC date from 1970-01-01 through today. A historical submission must still carry a fresh signature and timestamp. Use separate requests for additional days or groups of up to 64 distinct provider/model pairs.

    {"sent_at":1797292800,"day":"2026-12-13","platform":"linux","version":"1.16.0","rows":[{"provider":"cursor","model":"composer","tokens":42}]}

Pages serves /leaderboard. Use /leaderboard?preview for local sample data. GET /api/v1/stats returns the top 100 for total tokens, busiest day and active days across today and the six preceding UTC days. Optional ?me= followed by the first 16 hex digits of the public key includes that ID even below the cutoff. IDs are public, not authentication. Ties share rank. Divide the count strictly below by the number of other participants for percentile, undefined for a single ID.

POST /api/v1/stats/profile uses the same headers with a separate tokenmon.xyz/v1/profile domain followed by a zero byte and exact JSON bytes. Send changed_ms (Unix milliseconds within five minutes) and nickname (0–24 ASCII letters, digits, hyphens or underscores). Names are nonunique. An empty nickname removes the association. Keep the latest timestamp per full key even on removal to prevent stale queue retries. After confirmation in Settings, the app signs and sends a direct HTTPS POST without following redirects. The website can propose a public name via an explicit POST to http://127.0.0.1:47292/nickname with X-TokenMon-Nickname set to name= followed by the nickname. Only while sharing is enabled, TokenMon accepts the exact site origin and local Host, asks for confirmation for the current key, then signs and submits directly. The browser receives a status only. Sample mode never contacts the app. No signature or change payload belongs in a URL. 202 means queued. No private key crosses this boundary.

 GET /leaderboard/weekly shows the latest completed week with data. Daily cron refreshes five complete Monday weeks to include late submissions. The queue consumer also recomputes older affected weeks on historical uploads. GET /api/v1/stats?period= picks the window: today (the current UTC date), yesterday (the previous UTC date), week (the default, today and the six preceding UTC days), 30d (today and the 29 preceding days), month (the current UTC month to date), last_month (the whole previous UTC month), all (every reported day) or custom with from= and to= as canonical YYYY-MM-DD dates, 2026-10-01 <= from <= to <= today. Unknown periods and bad ranges return 400. Responses carry X-TokenMon-Period, X-TokenMon-From and X-TokenMon-To with the inclusive UTC dates used. GET /api/v1/stats/daily takes the same period parameters and returns the community total per UTC date as [{day, tokens, ids}], with tokens as a decimal string and ids the number of reporting IDs. It lists only dates with reports, so the page fills gaps with zero. GET /api/v1/stats/models takes the same period parameters and returns community totals as [{provider, model, tokens}]. GET /api/v1/stats/weekly returns the latest rolled-up week as [{week, provider, model, tokens}]. Model labels and platform are self-reported. The server discards platform and version after validation.

Clients check for changes every 60 minutes by default, or every 30 or 15 minutes. The first eligible date is the next UTC day after consent. Use the largest cumulative observation per installation, date, provider and model. Refresh standings with partial data for today. Keep the weekly cron on completed weeks.

## Provision once

Use a proxied tokenmon.xyz zone. In the target Cloudflare account create D1 database tokenmon-stats and queues tokenmon-reports and tokenmon-reports-dead. Reserve rate limit namespace IDs 98101 and 98102. Store the D1 UUID as the repository variable TOKENMON_D1_ID and the account ID and scoped deployment token as CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN secrets. Grant Worker, route, queue and D1 deployment permissions. CI replaces the local placeholder UUID only in the deployment checkout. No credentials belong in the repository.

For local checks, install the wasm32-unknown-unknown Rust target and worker-build 0.9.0, then run cargo test --locked, worker-build --release and npx wrangler@4 deploy --dry-run. To inspect dead letters, check the failing migration or schema first. Redrive only validated messages. High-water upserts are safe to repeat.
