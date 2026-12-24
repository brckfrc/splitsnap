# Performance investigation — TestFlight 1.3.1 feels slow (2026-12-09)

> **Closed 2026-12-24.** The cause sat in the hosted Free instance and was never proven; production moved to our own server
> (`docs/plans/self-hosted-supabase.md`). The client fixes below are still in the app. The commands that read production
> logs reach the old hosted project only.

Question: saving and list loads feel slow on the TestFlight build. Rule for this work: measure,
prove the cause, then fix. Nothing here is a tuning guess.

## How to read production logs (this replaces the Logs Explorer)

The Dashboard's Logs Explorer refuses BigQuery-style SQL (`unnest`, `edge_logs` as a table). The
Supabase CLI reads the same data, linked project, read-only:

```bash
supabase logs --remote --service postgres --level error --since 24h --output-format json
supabase logs --remote --since 24h --file query.sql --output-format json
supabase db query --remote --read-only "select … from extensions.pg_stat_statements …"
```

Custom SQL runs on ClickHouse against **one table, `logs`**, filtered by `source`
(`edge_logs`, `postgres_logs`, `postgrest_logs`, `realtime_logs`, `storage_logs`, `auth_logs`,
`pgbouncer_logs`). Fields are a map: `log_attributes['response.status_code']`,
`log_attributes['response.origin_time']` (ms), `log_attributes['request.path']`,
`log_attributes['request.headers.user_agent']`, `log_attributes['parsed.application_name']`.
Custom SQL cannot be combined with `--service`/`--level`, and the window is at most 24 h (the free
plan keeps one day, so older days return nothing). Example:

```sql
select toStartOfFiveMinutes(timestamp) t, count() n,
       countIf(toInt32OrZero(log_attributes['response.status_code']) >= 500) e5xx,
       quantile(0.5)(toFloat64OrZero(log_attributes['response.origin_time'])) p50_ms
from logs where source = 'edge_logs'
group by t order by t
```

## Finding 1 — the long waits are server-side stalls, not the client

Every app request in the last 24 h (149 edge rows, all from the one TestFlight phone,
`SplitSnap/19`) falls into three windows:

| Window (UTC, 2026-12-09) | Requests | 5xx | p50 origin time | max |
|---|---|---|---|---|
| 06:45–06:56 (first use of the day) | 33 | 21 | 181 s | 317 s |
| 07:25–07:36 (Dashboard open) | 105 | 0 | 0.08–0.15 s | 3.6 s |
| 14:22–14:27 (first use after ~1 h idle) | 9 | 4 | 104 s | 137 s |

`origin_time` is the time behind the API gateway, so the phone's network is not in it. In the two
bad windows the whole database host is stuck, not one query:

- `SELECT * FROM pgbouncer.get_auth($1)` (a one-row lookup) took **11.2 s** at 06:49 and **10.1 s**
  at 14:24; the metrics exporter's `pg_stat_statements` sum took **12.2 s**.
- PostgREST hit `statement_timeout` (57014) on trivial queries over a 15 MB database:
  `groups`, `group_members`, `profiles = ANY($1)`, `settlements`, `expense_shares`, and
  `update_expense_with_shares`; PostgREST then logged `Thread killed by timeout manager` and the
  gateway returned 500/504.
- Realtime could not reach the database: `UnableToConnectToTenantDatabase`,
  `CheckConnection failed in 15003 ms`, `PoolingReplicationError`, `create_subscription :timeout`.
- Storage `sign` returned **544** (upstream timeout) after 5.1 s, three times.
- Auth `token` refresh took 6.6–10.4 s.

The same requests from the same phone ran at 0.1–0.2 s at 07:29. The database has been up since
2026-10-10 (no restart), is 15 MB, and its executor times are small outside the windows
(`groups` select: mean 77 ms over 263 calls; that mean includes the stalls). So the latency is the
instance not being able to run anything for minutes, and it shows up on the first use after idle.

### Reproduced 2026-12-13 19:28–19:31 UTC (22:28 Turkey)

The database had seen no app traffic for over 24 h. The user changed an expense's amount on
TestFlight 1.3.1; the save took about a minute. Edge logs (`SplitSnap/19` only, start = end −
origin_time):

- The first request, `settlements` at 19:28:13, took **192 s**. Three `groups` started together at
  19:29:00 (the duplicate startup load) and took **41 s**; `expenses` 35 s.
- `update_expense_with_shares` ran 19:29:22 → 19:29:54, **32 s**, 204. The reload after it and the
  Realtime echo reloads (27 GETs) took **12.6–105 s** each (`expense_payers` 105 s,
  `settlements` 93.5 s); the last one finished at 19:31:25.
- `storage sign` 544 after 5.1 s: `DatabaseTimeout`, "Connection terminated due to connection
  timeout" while opening a transaction (5005 ms).
- Realtime: `CheckConnection failed in 17001 ms` at 19:29:58 and 13035 ms at 19:30:28,
  succeeded after 12328 ms at 19:30:42; the replication slot was created again at 19:30:56.
- Auth token refresh was normal (0.6 s), and so was the 19:30:23 checkpoint (19 buffers). The token
  endpoint does not touch the slow path the same way, which again points at the database host.

**The ShareLock wait is not two writes to one row.** At 19:30:48 the Realtime RLS worker
(`realtime_rls`, pid 2769222) ran `pg_create_logical_replication_slot(… 'wal2json', temporary =>
true)`. Creating a logical slot has to wait until every transaction that already holds a
transaction id ends ("Waiting for transactions (approximately 1) older than 6917 to end"); that
wait shows up as a ShareLock on the other transaction's id. The holder was pid 2769221 (xid 6916),
which logged nothing; its pid is adjacent to the slot worker's, so it is most likely Realtime's own
connection writing its subscription rows during the same reconnect. It was not the app: the
expense RPC had committed at 19:29:54 (PostgREST returned 204), and after that the app sent only
GETs, which do not take a transaction id. The wait lasted 3.2 s, small next to the 30–190 s
request times, so it is a symptom of Realtime reconnecting after the stall, not a cause.

### Host metrics (Dashboard → Database, 2026-12-13 21:36–22:36 Turkey time)

Read off the Dashboard's one-minute charts; times placed from the axis, about ±2 min.

- **Memory is overcommitted and in swap the whole hour.** Total RAM about 0.4 GB (the free
  plan's smallest instance). Used about 180 MB, cache + buffers about 220 MB, **swap about
  250–280 MB, flat for the full hour**, idle or not. **Memory commitment 1.23 GB against a
  1.4 GB limit, flagged WARNING.** `shared_buffers` alone is set to 224 MB on this host, and the
  same box runs PostgREST (11 backends), Storage, Realtime's connections, pg_cron, pg_net and the
  metrics exporter; our own extensions are only `pg_stat_statements`, `pgcrypto`, `uuid-ossp` and
  `supabase_vault`.
- **CPU is idle (0.91 % average).** IOwait has a 28 % spike at about **22:09**, which is twenty
  minutes before the stall and has no app traffic around it (edge logs). At the stall, 22:28–22:31,
  IOwait rises only to about 8 %.
- **Disk IOPS (scale 3K) and throughput (scale 125 MB/s) read flat near zero.** Swap reads of a few
  hundred MB per minute would be under one pixel on those scales, so this neither shows nor rules
  out swap-in.
- Connections 6–8 of 60, disk 308 MB of 8 GB, database 0.03 GB. Network has a 58 KB/s spike at
  about 22:32, the end of the stall.

**Verdict: half proven.** The precondition is proven: the instance runs with more than half its RAM
in swap and a commitment near its limit, so idle processes' pages *are* on swap. The mechanism, that
the stall is those pages being read back, is consistent with everything but not measured: the
charts show no matching IOwait or disk-read burst at 22:29 at this resolution, and steal time (a
shared host lending CPU elsewhere) is not charted. Missing to close it: the swap-in rate or major
faults at second resolution, which the free plan does not expose, or the experiment below.

**Experiment that settles it:** the keep-warm probe below. If the swap theory holds, the pages
the app path uses stay resident and the first-use stalls disappear while swap stays at the same
level. If the stalls continue, the cause is the shared host itself, and the next step is a support
ticket with the three windows.

## Finding 2 — what the Dashboard's error percentages are

All of them are the two stall windows plus our own measurement:

- **Database 42.9 %**: 25 `statement timeout` / `canceling statement` / `connection to client
  lost` in the stall windows (PostgREST 11, Realtime internals 14), plus **6 `permission denied
  for table groups`** at 07:31–07:36 from `curl/8.7.1`: the macOS latency measurement used the anon
  key, and `anon` has no table grant since PR #36. Expected, not a bug.
- **Realtime 38.5 %**: the `UnableToConnect…` / `PoolingReplicationError` lines above, stall
  windows only. A consequence, not a cause.
- **API Gateway 16.2 %**: the 25 5xx in the stall windows; the 401s are the same curl requests.
- **Storage 6.7 %**: the three 544 `sign` timeouts.
- **"50 slow queries"**: `pg_stat_statements` maxima recorded inside the stalls (get_auth 11 s,
  realtime partition `CREATE TABLE` 8 s, `pg_timezone_names` 5 s). Cancelled statements are not
  counted there, so the real worst cases are the 100–300 s above.

## Finding 3 — the client multiplies every stall

Measured in the healthy window (07:29, edge logs, start time = end − origin_time):

- **Startup fires about 60 requests in 7 s, six full reloads.** At 07:29:14.95 three `groups` and
  three `expenses` start within 90 ms, then two more full cycles at 07:29:19–20 and one at
  07:29:21 (six `settlements` requests in one 15 ms burst). Causes in code:
  `auth-context.tsx` calls `syncGroupsForSessionUser` from `refreshSession` **and** from every
  `onAuthStateChange` event (`INITIAL_SESSION`, `TOKEN_REFRESHED`, …); each call rebuilds the
  channel, reloads directly, and the channel's `SUBSCRIBED` callback schedules another reload.
  `expenses-sync.ts` does the same direct-load + `SUBSCRIBED`-reload pair for the open group.
- **One `reloadGroupsAndExpenses` = 5 sequential round trips, 7 + N requests**
  (`groups` → `group_members` → `expenses` → {`profiles`, `expense_shares`, `expense_payers`} →
  N × `settlements` → `get_emoji_usage_stats`).
- **Saving an expense waits for 4 sequential round trips** before the screen closes
  (`update_expense_with_shares` → `expenses` → {profiles, shares, payers} → `settlements`), and the
  app's own write then comes back as a Realtime `expenses` event that reloads the same data again
  (two of each request at 07:29:40). Healthy case, 07:29:35.8 → 07:29:43.0: **7.2 s from tap to
  close, of which the RPC was 0.7 s**; the reload's `expenses` select alone took 2.4–3.6 s.

When the host stalls, each of those requests waits the full 100–300 s, and the duplicates queue
behind each other on the 60-connection instance.

## Decision (2026-12-13)

Compute size confirmed on Settings → Compute and Disk: **Nano, up to 0.5 GB, shared CPU**. The
owner chose the free path: no Pro plan for now. So the server side gets the keep-warm experiment,
and the client side gets the request fixes.

## Keep-warm experiment

### What calls what

`public.warmup()` (migration `20261213120000_warmup_rpc.sql`) is called every **2 minutes** by an
**Uptime Kuma HTTP monitor on Katerina**:
`GET https://vlrbkplylwoejnkwnaab.supabase.co/rest/v1/rpc/warmup` with the header
`apikey: <publishable key>`. It returns 204. Each call goes through the gateway, PostgREST and a
pooled Postgres backend, and reads bounded slices of every table startup reads plus one lookup on
each index the app filters by. `/auth/v1/health` alone would warm none of that, and an anon request
to a table only reaches "permission denied" without reading a page.

**Why an anon-callable function and not a stored service key.** The monitor can send only fixed
headers. A user JWT expires within the hour. The service_role key bypasses RLS on everything, so a
copy on a monitoring host would be a full-database credential sitting outside Supabase. The
publishable (anon) key already ships in every app binary, so the monitor holds nothing secret.
The price is one deliberate exception to "anon can execute no function", made narrow:

- no parameters, returns `void`, puts no row into the response;
- every read is `LIMIT`ed, so the cost has a fixed upper bound whatever the tables grow to, and
  anon's own `statement_timeout` caps it anyway;
- `SECURITY DEFINER` with an empty `search_path`, so anon gets no grant on any table;
- `supabase/tests/role_grants_test.sql` pins anon's function set to exactly `warmup`, and
  `supabase/tests/warmup_test.sql` checks the shape and that anon still cannot read `expenses`.

Anyone with the key can call it in a loop, as they can already hit any anon endpoint; each call is
small and bounded.

**Why Kuma and not a GitHub schedule or a systemd timer.** GitHub's schedule is delayed or dropped
(seen on the staging keep-alive). Kuma already runs around the clock on Katerina, keeps a response
time history per check (which is the measurement below), and alerts through Telegram. Its database
is never written directly (BORAKDEV `docs/06_MONITORING.md` → *Kararlar*), so the monitor is added
in the UI.

### Rollout (in this order)

1. Production migration, with the repo's usual procedure (`docs/DEVELOPMENT_WORKFLOW.md` §3.6):
   `supabase migration list --remote`, then `supabase db push --remote --dry-run` (shows exactly
   `20261213120000_warmup_rpc.sql`), then `supabase db push --remote`.
2. Check it answers: `curl -s -o /dev/null -w "%{http_code} %{time_total}\n" -H "apikey: $KEY"
   https://vlrbkplylwoejnkwnaab.supabase.co/rest/v1/rpc/warmup` → `204`.
3. Kuma (`https://up.borak.dev`) → *Add New Monitor*:
   - Monitor Type: **HTTP(s)**
   - Friendly Name: **P2 - SplitSnap DB Warmup**
   - URL: `https://vlrbkplylwoejnkwnaab.supabase.co/rest/v1/rpc/warmup`
   - Heartbeat Interval: **120**; Retries: **2**; Heartbeat Retry Interval: **60**
   - Request Timeout: **96** (0.8 × the interval; long enough that a stall shows up as a slow
     check with its real duration, not only as a failure)
   - Advanced → Method: **GET**; Headers: `{"apikey": "<EXPO_PUBLIC_SUPABASE_KEY from the repo's .env>"}`
   - Accepted Status Codes: **200-299**
   - Notifications: the Telegram notifier used by the other P2 monitors.
4. Write the monitor into BORAKDEV `docs/06_MONITORING.md` §2.1 (that repo's rule: a change is
   documented the same day).

### How success is measured

The free plan keeps logs for one day, so each check has to happen within 24 h of the window it
looks at.

- **Kuma response time history** (kept by Kuma, no retention problem): the probe's own latency
  every 2 minutes. A stall shows as checks of seconds to tens of seconds or as timeouts.
- **App requests over 5 s**, from the edge logs, once a day (or right after the app felt slow):

  ```sql
  select timestamp, log_attributes['request.method'] m,
         splitByChar('?', log_attributes['request.path'])[1] p,
         log_attributes['response.status_code'] s,
         toFloat64OrZero(log_attributes['response.origin_time']) origin_ms
  from logs
  where source = 'edge_logs'
    and log_attributes['request.headers.user_agent'] like 'SplitSnap%'
    and toFloat64OrZero(log_attributes['response.origin_time']) > 5000
  order by timestamp
  ```
  run with `supabase logs --remote --since 24h --file slow.sql --output-format json`.

**Verdict after 7 days:**

- no app request over 5 s and no Kuma check over 5 s → the swap explanation holds and the probe is
  the mitigation; keep it;
- Kuma checks still stall now and then while the app has none → the probe takes the hit instead of
  the user; keep it, and the cause is narrowed to periodic host stalls;
- app requests still stall → not swap of the request path; Supabase support ticket with the
  windows, Kuma's history attached.

Not covered by the probe: Realtime's own connection setup and Auth. Both were slow only inside the
database stalls (token refresh 0.6 s on 2026-12-13).

### Verdict (2026-12-21, updated 2026-12-23): keeping it warm is not enough

Edge logs, 24 h windows, probe every 2 minutes:

| Window (Turkey time) | Probes | Over 5 s | Worst | Failed |
|---|---|---|---|---|
| until 2026-12-21 17:30 | 724 | 15 | 38 s | one 500 (statement timeout, `57014`) |
| until 2026-12-23 03:30 | 705 | 12 | 90 s | three 500, three 522 |

- The database stalls while a probe reads it every two minutes, so idle time and cold pages are
  not the whole cause. **The swap-after-idle explanation does not hold on its own.**
- On 2026-12-22 from 23:18 to 23:47 it was down, not slow: requests reached Supabase and ended in
  500 or 522 after 60 to 90 s. The monitoring host was up the whole time.
- No app request fell into either window, so there is no direct measurement of what a user saw. A
  user opening the app during a stall would have waited as long as the probe did.
- Supabase sent a second Disk IO budget warning on 2026-12-21. The dashboard showed a 68 % balance
  a few hours later. That the budget running out causes the stalls is likely, not proven.
- The PostgREST log line `Warp server error: Thread killed by timeout manager` appears once per
  probe. It is the idle keep-alive connection being closed, not a stall.

This matches none of the three outcomes above cleanly: the probe takes some of the hits, but it
does not protect anyone from the rest. It stays on because it is the only record of the stalls. The
developer ruled out the Pro plan; the way forward is self-hosting after 1.4.0 ships.

## Client fix (branch `fix/sync-dedupe-and-warmup`)

- `groups-sync`: one sync per signed-in user id. `TOKEN_REFRESHED`, `USER_UPDATED` and a repeated
  `INITIAL_SESSION` no longer tear the channel down and reload. Editing the display name reloads
  explicitly instead.
- Both sync modules: the first channel `SUBSCRIBED` no longer reloads (the initial fetch covers
  it); a later one, after the channel rejoined, still does.
- `expenses-sync` skips Realtime events for rows this device wrote in the last 5 s
  (`ownWrites`); another member's change gets through.
- Reloads are single-flight per key (`src/utils/single-flight.ts`): one running, at most one
  queued, every caller in between shares the queued one.
- Settlements for all groups in one `in('group_id', …)` request, in parallel with the expense
  batch; a group's settlements in parallel with its expenses.
- Expense add, edit and delete wait at most 1.5 s for the refreshed list, then close; a slow
  refresh finishes in the background, and a failed refresh is no longer reported as a failed save
  (which also removes one way of booking an expense twice). Recording a payment still waits for the
  full refresh: the settlement screen's suggestions come from that data.

Requests counted against a fake Supabase client (`src/services/sync-requests.test.ts`, three groups,
the same test run on `main` for "before"):

| Path | Before | After |
|---|---|---|
| Startup (session check + `INITIAL_SESSION` + `TOKEN_REFRESHED` + first join) | 30 | 8 |
| Opening a group (initial fetch + first join) | 10 | 5 |
| Saving an edit (RPC + refresh + its own Realtime echo) | 11 | 6 |
| Round trips the save screen waits for | 4 | 3, capped at 1.5 s after the RPC |

The production startup on 2026-12-09 was ~60 requests because a group screen was open too; the
same causes, so the same proportion is expected. To confirm on the phone: the edge-log query in
*How to read production logs*, grouped by minute, before and after the build.

## Instrumentation for the next measurements (design)

A `global.fetch` wrapper passed to `createClient` in `src/lib/supabase.ts`, on in release builds
behind an MMKV flag (a hidden toggle on the profile screen), off by default:

- Records per request: `flow` (set by a `withFlow('expense.update', fn)` helper around the
  call sites in `split-data.ts`, `groups-sync.ts`, `expenses-sync.ts`), method, path **without the
  query string**, status, `ms` from before `fetch` to the body being read, error class
  (`NSURLErrorNetworkConnectionLost`, timeout, HTTP), and an attempt counter.
- Never records query strings, bodies, headers, tokens or user ids (query strings carry ids and the
  e-mail in auth calls).
- In-memory ring buffer of the last 500 entries; a "Ölçümleri paylaş" row exports them as JSON
  through the share sheet so a phone run can be compared with the edge logs line by line.

## Status of the proposals

1. Server: the keep-warm experiment did not stop the stalls (verdict above). No Pro plan;
   self-hosting after 1.4.0 is the plan.
2. Client: done as described in *Client fix*.
