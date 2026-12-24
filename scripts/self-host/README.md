# Self-hosted backend

Scripts for moving production from hosted Supabase to the developer's own server and for running it there.
Plan: [`docs/plans/self-hosted-supabase.md`](../../docs/plans/self-hosted-supabase.md) (*Fast track*).

`SPLITSNAP_SSH` is the SSH host of the server. Dumps hold password hashes and refresh tokens: keep them outside the repo.

| Script | What it does |
|---|---|
| `dump-hosted.sh` | reads everything from hosted into a new folder; with a third argument, only the data |
| `restore.sh` | **replaces** all app data on the self-hosted stack with a dump, in one transaction, then uploads the receipts |
| `compare-hosted.sh` | rows, totals, policies, grants, functions, triggers and live-sync tables on both sides; `--data` for rows and totals |
| `freeze-hosted.sql`, `unfreeze-hosted.sql` | makes hosted read-only for app users, and back |
| `migrate.sh` | shows pending migrations on production; `--push` backs up, asks, applies |
| `deploy-backend.sh` | copies Edge Functions and mail templates to the server |

Cutover order: full dump → `freeze-hosted.sql` → data dump on top of the first one → restore → `compare-hosted.sh --data`
→ open the public address. Not in a dump, so handled here on purpose: the trigger on `auth.users`, the storage
policies, the `ensure_rls` event trigger.
