# Performance investigation — TestFlight 1.3.1 feels slow (2026-12-09)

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

**Cheap experiment that settles it:** for one day, send one tiny database-backed request every
5 minutes (a scheduled job, as staging already has for keep-alive). If the swap theory holds,
the pages the app path uses stay resident and the first-use stalls disappear, while swap stays at
the same level. If the stalls continue, the cause is the shared host itself, and the next step is a
support ticket with the three windows.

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

## Still missing

- Settings → Compute and Disk: the compute size line and the plan (the 0.4 GB RAM and one-day log
  retention say free plan / Nano, but it is not read off the page yet).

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

## Proposed fixes, in order

1. **Server, a choice between:**
   - **Compute upgrade:** Pro plan, about $25/month, which includes compute credits covering one
     Micro instance (1 GB RAM, 2.5× this one). It removes the memory pressure rather than working
     around it, and Pro also keeps 7 days of logs. Paid, so it is the owner's call.
   - **Stay on free and mitigate:** the 5-minute keep-warm job above (free, and it doubles as the
     proof). There is nothing of ours to switch off to free memory: our extensions are minimal, and
     the big consumers (`shared_buffers`, PostgREST, the platform's own services) are
     Supabase-managed. Lowering `shared_buffers` through `supabase postgres-config` is possible in
     principle but works against the platform's sizing; not recommended.
2. **Client, independent of 1 and measurable with the edge logs alone:**
   - run `syncGroupsForSessionUser` once per signed-in user id (ignore `TOKEN_REFRESHED` and a
     repeated `INITIAL_SESSION`); make reloads single-flight so a running reload is shared, not
     duplicated; drop the direct load or the `SUBSCRIBED` reload, not both.
   - close the save screen after the RPC succeeds and refresh in the background (this also answers
     the "retrying a failed save can create a duplicate" item in Sprint #9), and skip the Realtime
     echo of our own write.
   - fetch settlements for all groups in one `in('group_id', …)` request and in parallel with the
     expense batch.
   Expected effect, warm: startup ~60 → ~10 requests; save 4 round trips blocking → 1.
