# Plan: move production from hosted Supabase to a self-hosted stack

Status: feasibility study, 2026-12-23; **fast track added 2026-12-24** (next section, which wins where the two differ).
**Production runs on the new server since 2026-12-24 23:46 Turkey time (steps 1–9). Open: the phone checks, the 1.4.0 submission, and D.** Server: the developer's
existing VPS (4 vCPU, 7.76 GB RAM), shared with other services. Background:
[`docs/PERF-INVESTIGATION.md`](../PERF-INVESTIGATION.md).

## Summary

**Recommendation: go, with conditions.** The server has the CPU, disk and typical memory for the services this app
uses; peak memory is the weak point. Accounts, passwords, Apple/Google links and sessions can move. In exchange there
is one server, no failover, and the developer becomes responsible for updates, security and backups.

Conditions, all before the cutover:

1. Every Supabase container has a memory limit, and the server's own peak (5.05 GB) is brought down. At today's peak,
   the proposed limits leave about 0.1 GB free.
2. A store build with the app's **own API hostname** embedded is live, and most requests use it.
3. A full rehearsal with a real dump passes, including password, Apple and Google sign-in.
4. A restore from the backup, not from the hosted project, has been done once and timed.

**No-go** if the rehearsal, with limits in place and the nightly jobs running, leaves less than 500 MB available,
swaps steadily, or kills a container. The fallback is Supabase Pro, from $25/month with 1 GB RAM and daily backups
kept 7 days ([pricing](https://supabase.com/pricing)).

## Fast track (2026-12-24)

> **What happened.** Steps 1–9 ran in one evening; step 10's phone checks follow with build 22. The proxy phase was skipped: the new address has led to the new server
> from the start, because the rehearsal had passed before it was opened. The overnight run (step 7) happens after the
> cutover instead of before it, at the developer's request. Scripts: [`scripts/self-host/`](../../scripts/self-host/).
> Found on the way: `db dump` also leaves out the `ensure_rls` event trigger. Memory in use after the cutover: about
> 770 MB for the stack, 3.9 GB still available.

### Why the order changed

- **Hosted production was down on 2026-12-24.** Auth and the Data API timed out from at least 20:48 to 21:31 Turkey
  time, the Dashboard had no host metrics for that hour, and only a project restart ended it. Cause unknown. During an
  App Review this would mean a rejection.
- **There is almost nobody to migrate.** Session records show no recent use beyond the developer's own accounts, no new
  sign-ups for months, and most remaining sessions on builds from the summer. The adoption period, the 95 % threshold
  and the closed night window protected users who are not there.
- **1.4.0 is not submitted yet,** so the new hostname can ship inside it instead of in a later store build.

### Checked since the study

| Open point | Result |
|---|---|
| Hosted Auth version against `self-hosted/v0.8.7` | both 2.200.0 |
| Postgres | hosted 17.6, self-hosted 17.6; hosted is arm64 and the server x86-64, so a logical dump is needed (planned anyway) |
| Extensions, Vault, cron, webhooks | only the five defaults, Vault empty, no `pg_cron`, no `pg_net` |
| Size | 15 MB database, 10 receipt files, 5.9 MB |
| Signing key | ES256, cannot be exported; sessions continue through refresh tokens |
| Dump completeness | full dump taken and restored into an empty Postgres 17: same row counts, same expense and settlement totals. The `auth.users` trigger and the two storage policies need their own file, as predicted |
| Server | 4.8 GB available, ports 8000 and 5432 free, 244 GB disk free |

Not checked: the full stack running on the server (memory of the gateway and Edge Runtime, sign-in, mail, live sync).
The rehearsal below answers it.

### Steps

**A. New address in 1.4.0**

1. DNS record for `api.splitsnap.borak.dev` (DNS only, no CDN proxy) and a Caddy site that forwards to hosted Supabase.
   Check password sign-in, a live update and a receipt upload through it.
2. `EXPO_PUBLIC_SUPABASE_URL` in the EAS `production` environment → the new address; build 22 from the same app code.
   The publishable key stays.
3. TestFlight on the phone: the build works while the address still leads to hosted.

**B. Stack and rehearsal**

4. The stack in the infrastructure repo: release v0.8.7, our own override file with memory limits, digests, loopback
   ports and named volumes, without Studio, imgproxy, the pooler and the log services. `.env` on the server first; the
   deploy skips the folder while it is missing.
5. Restore a fresh dump, copy the receipts, deploy both functions and the mail templates.
6. Rehearsal through an SSH tunnel: password and Google sign-in, both mails, an expense arriving live on a second
   client, receipt upload and scan, account deletion with a throwaway account, row counts and totals.
7. Leave it running overnight. The backup, update and scan jobs are the memory test. **Stop** if less than 500 MB stays
   available, the server swaps steadily, or a container is killed.

**C. Cutover**

8. Before it: the privacy policy names the new hosting, and a database dump plus the receipt files are part of the
   server's existing twice-daily backup.
9. Caddy answers 503, hosted becomes read-only, final dump and restore, receipts, comparison.
10. Caddy points at the new gateway. The phone checks for 1.4.0 run against it, Apple sign-in included.
11. Submit 1.4.0 with manual release. **If B or C takes longer than expected, 1.4.0 is submitted anyway** with the address
    still leading to hosted: the app does not change either way.

**D. Afterwards, not urgent**

12. Restore drill from the encrypted backup on the backup machine, timed. Hourly local dump.
13. Health monitors and alerts, Renovate rule, image scan category, infrastructure docs.
14. `release.yml`'s migration guard and the `db push --remote` steps move to the new server.
15. Hosted stays read-only for 30 days, then a last encrypted dump and deletion.

### Everything around the backend, checked on 2026-12-25

| Part | Where it is now |
|---|---|
| Production database, sign-in, files, functions, live sync | our server |
| 1.3.2 and older | old hosted project, read-only until 2027-01-23 or later |
| **Staging** (`splitsnap-staging`) | **stays on hosted Supabase, Free plan.** Only the release workflow uses it |
| `staging-keepalive.yml` (GitHub, Monday and Thursday) | stays, it keeps staging awake |
| `ci.yml`, SQL tests, local development | not affected, they use the local stack |
| `release.yml` migration guard | asks our server (PR #97), works once the migration is applied |
| EAS `production` environment | new address; `preview` stays on staging |
| Keep-warm monitor | points at the new address since 2026-12-24; it is an availability check now |
| Local `.env`, `supabase link` | new address; unlinked, so a bare `--remote` cannot reach the old project by mistake |
| Website, universal links, Apple and Google consoles, mail sender | not affected |
| Backups | database and receipts in the server's twice-daily backup; restore drill open |
| Privacy policy | published 2026-12-25 |

Staging on hosted means a release is not tested against our own gateway. Accepted for now: the versions of Auth and
Postgres are the same, and the phone check runs against production.

### What is given up compared with the full plan

- **Seven days of soak become one night.** Acceptable because going back costs only what the developer entered since.
- **The restore drill from the backup machine moves after the cutover.** Until then a restore is proven from a local
  dump only.
- **People on 1.3.2 or older** can read their old data but not write. Updating to 1.4.0 fixes it, and the same password
  works.

**With real users this would be wrong.** Then the rest of this document applies: ship the new address first, forward it
to hosted until nearly everyone uses it, soak and drill before the cutover, announce the window, and only then switch.

## Measurements

### Hosted project (Uptime Kuma, warmup probe every 2 minutes)

Slowest answered probe per day, 12-14 to 12-22 (UTC): 16.3, 34.8, 15.0, 8.7, 11.5, 59.0, 15.6, 38.8 and 61.5 s. The
daily average is 1.4–1.5 s.

- 2026-12-22, 23:18–23:47 Turkey time: one 61 s answer, then 14 failed probes (timeouts, 500, 522). Two more failed
  with 500 at 14:41–14:42. Seven failures at 18:52–19:02 were DNS errors on the monitor's side.
- Every full day had a probe over 5 s, so keeping the database warm did not remove the stalls.

### The server (Beszel, 2026-11-23 to 2026-12-22; it keeps 30 days)

| | Typical | Peak |
|---|---|---|
| RAM used, without cache | 2.9 GB (8-hour averages 2.55–3.27) | 5.05 GB for a minute on 12-22; next highest 3.75 GB |
| CPU | 11.5 % | 93 % (one minute) |
| Disk | 39 GB of 295 GB used | 46 GB |

Read on the server on 2026-12-23, 6 days after boot: 4.8 GB available, swap practically unused, no out-of-memory
kills, no CPU steal. Average disk write 6.5 ms, flush 2.9 ms; all tasks were stalled on disk 0.6 % of the time. No
disk benchmark was run, because it writes. The 5.05 GB peak falls in the same minutes as a manual run of the image
vulnerability scan; that the scan caused it is an inference.

### The Supabase services (local development stack, idle, this app's schema)

Postgres 206–220 MB, Realtime 238 MB, Storage 114 MB, PostgREST 41 MB, Auth 30 MB: about 640 MB. Not measured: Edge
Runtime (it was stopped) and Envoy, the self-hosted gateway (the local stack runs Kong, 118 MB).

### What follows (inferred)

- Typical use would be about 4 GB of 7.76 GB, which fits. The 2.6 GB of limits on top of the 5.05 GB peak make 7.65
  GB. If another database on the server also grew to its own limit (about 0.9 GB more), it would not fit.
- Supabase's minimum for **all** components is 4 GB RAM, 2 cores and 40 GB disk, and it recommends 8 GB and 4 cores
  ([requirements](https://supabase.com/docs/guides/self-hosting/docker#system-requirements)). The free part of this
  server meets only the minimum.

## Target architecture

App → `https://api.splitsnap.borak.dev` → the server's existing Caddy (TLS) → Envoy → Auth, PostgREST, Realtime,
Storage (files on disk) and Edge Runtime → Postgres 17 on a private network.

Hostname proposed. Start from release `self-hosted/v0.8.7` (2026-12-21) or later. Limits are starting values.

| Service | Memory limit | Note |
|---|---|---|
| Postgres 17 | 768 MB | same major version as production |
| Realtime | 512 MB | live group and expense sync |
| Edge Runtime | 512 MB | default 2 GB; each worker may use 256 MB |
| Storage | 320 MB | private `receipts` bucket |
| PostgREST, Envoy, Auth | 192, 192, 128 MB | |
| Mail template server | 32 MB | added; Auth reads templates only from a URL |

Left out: Studio and postgres-meta (`psql` over SSH instead), imgproxy (the app requests no image transformations),
Supavisor (no external database clients), Logflare and Vector (off upstream too).

The upstream compose file publishes the gateway and pooler ports on all interfaces; here the gateway and Postgres may
listen on loopback only.

**Missing compared with hosted:** managed backups and point-in-time recovery, branching, advanced metrics, the
Management API, official support ([overview](https://supabase.com/docs/guides/self-hosting)). Without Logflare the log
queries in `PERF-INVESTIGATION.md` stop working; container and Caddy logs replace them.

### Keys

- **Publishable key:** the gateway compares it as a plain string ([auth
  keys](https://supabase.com/docs/guides/self-hosting/self-hosted-auth-keys)), so the new stack can be given the
  **same** `sb_publishable_…` value the app already ships. The secret key is new.
- **Signing keys:** self-hosted Auth signs with its own ES256 key and can also accept the legacy shared secret. Hosted
  exports only the legacy secret, never a newer signing key ([signing
  keys](https://supabase.com/docs/guides/auth/signing-keys)). Generate new keys, carry none over.
- **Sessions survive anyway.** Refresh tokens are rows in `auth`, not JWTs, and work after a restore
  ([guide](https://supabase.com/docs/guides/self-hosting/restore-from-platform#auth-considerations)). Access tokens
  signed by hosted are refused until they expire (1 h in `config.toml`; confirm on production). A closed window longer
  than that hides it, and `auth-js` keeps the session when it gets a 503.

### Auth, mail, functions

- **Apple and Google:** pass `GOTRUE_EXTERNAL_APPLE_*` and `GOTRUE_EXTERNAL_GOOGLE_*` through in compose; a value only
  in `.env` does not reach Auth. Same client IDs, `GOTRUE_EXTERNAL_GOOGLE_SKIP_NONCE_CHECK=true`, Apple's nonce check
  on. The native ID-token flow has no callback URL, so the Apple and Google consoles do not change.
- **Mail:** same SMTP2GO user; `GOTRUE_MAILER_TEMPLATES_CONFIRMATION` and `_RECOVERY` point at the template server. If
  Auth cannot fetch a template it sends its default, so test both mails.
- **Settings to carry over:** confirm e-mail on, 60 s resend gap, 1 h link expiry (default 24 h), redirect URLs,
  e-mail limit. Per-client rate limits are **off** until `GOTRUE_RATE_LIMIT_HEADER` names a header the proxy
  overwrites.
- **Functions:** the runtime provides the three `SUPABASE_*` values both functions read. Other secrets go into a
  separate env file. JWT checking is one switch for all functions; it stays on.

## What moves

| Item | How |
|---|---|
| Roles, `public` schema, all data | `supabase db dump`, three files (roles, schema, data) |
| Users, password hashes, identities, sessions | the data file includes `auth`; user IDs do not change |
| Trigger on `auth.users`, two policies on `storage.objects` | **not in the dump**, and the restore does not report it; extract them separately as the restore guide shows |
| Migration history | **not in the dump**; dump the `supabase_migrations` schema separately |
| Realtime publication | the schema file adds the seven tables; verify after the restore |
| Receipt files | `rclone` over the S3 endpoints, after the restore, with `--ignore-times`; copying files into the folder does not work |
| Function code, secrets, Auth settings | by hand, from this repo and the password manager |
| Vault, cron jobs, webhooks | no migration uses them; confirm on production, since the dump skips Vault and cron |

- Enable `pg_stat_statements`, `pgcrypto`, `uuid-ossp` and `supabase_vault` first. Reset the default privileges in
  `public` before restoring, then compare `\dp public.*` on both sides. Otherwise tables can end up more open than
  they are today.
- The dump holds password hashes and live refresh tokens. Keep it encrypted, delete it after the move.
- Prove the file copy with `rclone check --download`. A listing matches even when no file was copied.

## Old clients

- 1.3.2 and older always call `*.supabase.co`, and the app has no forced-update screen.
- **An OTA alone is not enough for 1.4.0.** An update is used from the *next* launch, so a fresh install of 1.4.0 runs
  its embedded bundle first and would sign up on the hosted project. The new address has to be embedded in a store
  build.
- An address the developer owns lets Caddy switch the backend. The cutover then needs no app change.
- Adoption is measured by comparing Caddy's log with the hosted gateway log, which keeps one day.

| Option | Consequence |
|---|---|
| A. Cut over at once, hosted stays writable | Two databases. Members of one group see different balances, and merging them by hand is unsafe. **Rejected.** |
| B. Cut over at once, hosted read-only | No split data, but every user who has not updated can only read old data. |
| C. New hostname first, proxied to hosted; cut over when adoption is high, then hosted read-only | No split data, few users affected. Costs weeks in which the stalls continue. **Recommended.** |

In its proxy phase, C already depends on the VPS, and hosted Auth may see all users behind one IP address for its rate
limits. Both are acceptable at today's size.

**Read-only means** a reviewed SQL script, not a migration. It revokes table writes *and* `EXECUTE` on the writing
RPCs (they are `SECURITY DEFINER`, so table grants do not stop them) and drops the receipt upload policy. Sign-ups and
mail are switched off. Token refresh keeps working, so old clients can read.

- **Account deletion:** on 1.3.2 it would clean only the old copy and report success. The hosted `delete-account` must
  return an error, and requests by e-mail are handled on the new server.
- **Sessions:** a client that refreshes on hosted after the final dump holds a token the new server does not know. It
  has to sign in again after updating; the password still works.

## Cutover

**Before:** the four conditions hold; the hosted versions of Auth, Storage and Postgres have been compared with the
self-hosted release; the policy text is live; the window avoids the server's backup and update jobs.

1. Caddy answers 503 for the API hostname. Run the read-only script on hosted. Note the time.
2. Take a fresh backup of the empty target, then dump hosted: roles, schema, data, history, custom.
3. Restore in one transaction. Apply the custom triggers and policies, then the migration history.
4. Copy the receipts and run the download check.
5. Compare: rows per table, sums of expenses, shares and settlements, users, identities, sessions, grants, publication
   tables. Run `supabase/audit/expense_integrity_audit.sql` on both sides.
6. Smoke test through a private route: password, Apple and Google sign-in, both mails, an expense seen live on a
   second device, receipt upload and scan, deletion of a throwaway account.
7. At least 60 minutes after step 1, point Caddy at the new gateway.
8. Watch errors, memory and the health checks for an hour. Repoint the warmup monitor.

**Rollback**

- **Before step 7:** undo the read-only script, point Caddy back at hosted. Nothing is lost.
- **After step 7:** every new write exists only on the VPS, so going back loses it or needs a reverse copy. Decide
  within the first 30 minutes; after that, fix forward.
- Hosted stays read-only for 30 days, then a last encrypted dump is kept and the project is deleted. Keep one probe on
  it until then: Free projects pause after a week without activity.

## Backups

- **Existing flow:** a pre-backup script writes database dumps, then the server is pulled into encrypted restic on
  another machine twice a day.
- **Add to the pre-backup script:** a custom-format dump of the whole database, a dump of the global roles, the volume
  with the database's encryption key, and an archive of the receipt files. Storage keeps file metadata in extended
  attributes, so the archive must preserve them. An empty or failed dump fails the job.
- **Keep the live Postgres directory out of the plain file copy.** A copy of a running database is not a backup.
- **Add an hourly local dump,** kept 48 hours, against mistakes. It does not protect against losing the server.
- **RPO:** 1 hour for a mistake, up to 12 hours if the server is lost, longer if the backup machine is off. The Free
  plan has no backups at all. **RTO:** not known until the drill measures it.
- **Drill:** on an empty stack of the same release, restore only from restic, sign in with a test account, open a
  receipt, compare row counts, note the time. Repeat every three months and after a Postgres major version. The guide
  warns that raw `pg_dump` files hit permission errors on Supabase's own schemas, so the drill also decides whether a
  physical backup is needed as well.

## Updates and scanning

Upstream publishes a tested set of images about once a month, and mixing versions is not guaranteed to work
([updating](https://supabase.com/docs/guides/self-hosting/updating)). The unit of update is therefore the release tag,
not single images. 0.8.7 and 0.8.6 both contain security fixes.

- Upstream files stay unedited where possible. Limits, removed services and digest-pinned images live in our own
  `docker-compose.splitsnap.yml`.
- Renovate watches `.supabase-version`. On its PR branch: run `sh update.sh`, copy the new tags into our file, read
  the breaking changes, take a backup, then merge. Nothing merges by itself.
- Storage migrations can be one-way, so going back means restoring the backup, not the old image.

Renovate rule, kept in the shared preset: no single-image version updates for the stack, digests of our own file
grouped as `supabase images`, and the release tag as its own PR, `supabase release`. The nightly image scan covers the
new images without changes. It treats them as third-party: findings are reported, and the fix is the next release.

## Risks and effort

- **Memory peak** starves the stack or its neighbours: condition 1 and the rehearsal.
- **One server, no failover:** accepted; tested restore and an external health check.
- **A missed security release or a broken update:** Renovate PR, monthly review, backup before each update.
- **Staging stays hosted,** so releases are not tested against the self-hosted gateway: smoke test after updates.
- **The privacy policy names Supabase as the host:** new text (hosting company, backup retention) first.

Effort as sizes, since there is no comparable earlier job to base hours on. Large: the stack; the migration scripts
and rehearsal. Medium: backups and drill; CI, docs and policy. Small: the store build; the cutover. Work cannot
shorten seven days of observation, App Review and up to 30 days of adoption.

## Decisions for the developer

1. Accept running this alone, with the conditions above? (Pro was ruled out on 2026-12-21; it stays the fallback for a no-go.)
2. Hostname: `api.splitsnap.borak.dev`?
3. When to cut over: when 95 % of a week's requests use the new hostname, or 30 days after that build is live,
   whichever comes first (proposed)?
4. Is a night window of about 90 minutes acceptable, and 30 days of read-only hosted afterwards?
5. Is losing up to 12 hours of data acceptable if the server itself is lost?
6. Run without Studio (proposed), or start it on demand over SSH?

## Work lists

### Interface between the two

| Item | Agreement |
|---|---|
| URL | one HTTPS hostname; BORAKDEV owns DNS, TLS and the switch between hosted and self-hosted |
| Keys to the app | URL and publishable key (the existing value). Nothing else leaves the server |
| Secrets to the server | SMTP, Google client IDs, Apple key, OpenAI key: entered by the developer, never in Git or chat |
| Database access | SSH tunnel for the developer; for CI a restricted key that can only print applied migrations |
| Files from this repo | functions and mail templates, copied by a script in this repo to one agreed folder |
| Health checks | Auth `/auth/v1/health`; `/rest/v1/rpc/warmup` returns 204; Storage status; container health for the rest |
| Dump and restore | splitsnap writes and runs the scripts; BORAKDEV provides an empty stack and takes a backup first |

### splitsnap

1. Put the new hostname in the EAS `production` environment and ship a store build, plus an OTA for 1.4.0.
2. Write the dump, restore, compare and hosted read-only scripts. Rehearse them on the empty stack.
3. Replace the hosted project reference in `release.yml`'s migration guard with the restricted check, and change the
   `db push --remote` steps in the docs to the tunnel URL. `staging-keepalive.yml` stays as it is.
4. Script the deployment of functions and mail templates. Pin the local stack's service versions by hand, since
   `supabase link` no longer describes production.
5. Update the privacy policy and the affected docs.

**Done when** the rehearsal passes every comparison and smoke test twice from a clean stack, the freeze script has
been tested on staging, and the adoption threshold is reached.

### BORAKDEV

1. Lower the memory peak and review the memory limits of the other services.
2. Add the `supabase` stack to the infrastructure repo, with data outside the Git checkout.
3. Add DNS and the Caddy site: first a proxy to hosted, later the new gateway, plus a 503 mode.
4. Extend the pre-backup script, add the hourly dump, run the restore drill.
5. Add the Renovate rules, the scan category and the health monitors with alerts.
6. Document the stack, the update steps and the recovery steps.

**Done when** the empty stack has run for seven days including the nightly jobs with at least 500 MB available, a
restore from restic has been timed, alerts have been seen to fire, a server reboot brings everything back without
help, and switching the proxy both ways has been tested.
