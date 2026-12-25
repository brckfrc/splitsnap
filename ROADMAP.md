# SplitSnap Roadmap & Backlog

This is the primary planning document for SplitSnap after the `v1.0.0` App Store release.
Work is organised as **dependency-ordered Sprints**, not by category or by urgency alone
(see *How This Document Works* below). Category emoji (🔐 🚀 🎨 🐛 🧹) and
`[High] / [Medium] / [Low]` are **tags on an item, not its location**.

---

## How This Document Works (read this before adding or moving items)

**Naming — one word: "Sprint".** A Sprint is the unit of planned + delivered work.
Upcoming Sprints live here (`#6, #7 …`); a Sprint that ships is moved to
[`docs/changelog/`](docs/changelog/) as `sprint_NN_*.md`, leaving only a one-line summary in
*Recent Updates & Changelog* at the bottom. Numbering is continuous with the changelog
(`#1–#5` are already there). Do **not** introduce a second word ("milestone", "phase") for
the same thing.

**Adding a new bug/feature — route it with three questions, in order:**
1. **Is it a release blocker?** (prod crash, data corruption, wrong money attribution
   reachable today, App Store rejection risk) → it goes into the **current Sprint**,
   whatever its category. Only a real blocker earns a queue-jump.
2. **Does it have a dependency link?**
   - *It needs X first* → same Sprint as X, or later.
   - *Something already planned needs it* → pull it **before** that thing (e.g. the
     currency-format bug is the entry point of multi-currency, not a separate chore).
   - *It touches a system a Sprint already opens* (auth, the bottom sheets, the sync-state
     flag, an RLS migration in flight) → attach it there so the context is loaded once.
3. **Is it independent?** (needs nothing, nothing waits on it) →
   - small → **Continuous Lane** (grab-bag). Priority tag orders it there.
   - large → **Backlog (unscheduled)** until it becomes someone's dependency or you choose to pull it.

**Urgency vs. placement — they are different axes.** *Urgency decides whether it interrupts;
dependency decides where it sits.* A "new but not very urgent" item is **not** written at the
top and **not** forced into the current Sprint (that is scope creep) — it waits in the
Continuous Lane or a themed future Sprint. It enters the current Sprint only if that Sprint
already has the same context open (a free fold-in).

**One-line metadata per item.** Every item ends with a single link line so the ordering stays
self-maintaining:
> `needs: … · blocks: … · (or) independent`

**When a Sprint completes:** write its `docs/changelog/sprint_NN_*.md`, replace the Sprint
block here with a one-line entry under *Recent Updates & Changelog*, and update
[`docs/AGENTS.md`](docs/AGENTS.md) if the structure itself changed. The school
project's files live in the read-only [splitsnap-archive](https://github.com/brckfrc/splitsnap-archive) repo. Then run the *outward-facing check* in `docs/AGENTS.md` (privacy policy,
App Store text, release notes, website, README) so nothing users or readers see goes stale.

---

## Active Status

- **Version:** `1.4.0` (Build 24, tag `v1.4.0-build.24`, Expo SDK 58.1.5) — submitted for review on 2026-12-25, automatic release. Live until then: `1.3.2` (Build 20).
- **Migrations:** 18 of 18 applied on production (last: `20261225090000_applied_migrations_rpc.sql`, 2026-12-25). Production is asked with `scripts/self-host/migrate.sh`.
- **Framework:** Expo SDK 58 (React Native 0.88.1) + React 19.3 + TypeScript. **iOS only.**
- **Backend:** Supabase (Auth, DB, Edge Functions, Storage), **self-hosted on the developer's server since 2026-12-24** (`https://api.splitsnap.borak.dev`). The old hosted project is read-only and serves 1.3.2 and older; staging stays hosted. **Local-first development** since 2026-11-03 (`supabase start` + `.env.development.local` + `supabase/seed.sql`). Details: `docs/DEVELOPMENT_WORKFLOW.md` §1–§3, `scripts/self-host/README.md`.
- **Build toolchain:** one toolchain, stable **Xcode 27.3** (iOS 27.3 SDK), for the simulators and the
  iOS 27 phone alike; the project's line is iOS 27 (no iOS 26/27.0/27.1 runtimes or targets). `npm run ios:pick`
  is the default run command (terminal device list); `ios:27` boots the Pro Max screenshot simulator.
  Xcode's script phases resolve Node through nvm from `.nvmrc`, via `ios/.xcode.env.local` generated
  by `plugins/withXcodeEnvNvm.js` on each prebuild; `engines` plus `engine-strict` fail an install on
  the wrong version. Details in `docs/DEVELOPMENT_WORKFLOW.md` §4.
- **Foundation already trusted:** the Sprint #3 server round (RLS regression on `expense_payers`,
  missing RPC validation, cross-group rewrite), the Sprint #4 presentation round (settlement screen
  reconciles with its own headline; stale suggestions can't book silent overpayments), and the Sprint #5
  fixes (old-client payer preservation, sub-kuruş equal split, `UIScene` lifecycle, local-first stack,
  Expo SDK 58 upgrade) are all merged to `main` and verified.
- **Next steps (written 2026-12-25, start here):**
  1. After the first night on our server: memory during the backup, update and scan jobs, the database dump inside the
     restic snapshot, monitor history, container restarts.
  2. While 1.4.0 is in review: no risky server changes.
  3. When 1.4.0 is live: the "update the app" text on the old hosted project; PR #95 as the first OTA; then the "update
     required" screen (Sprint #15).
  4. Clean the names of the four accounts deleted before 2026-12-25 (Sprint #15, needs the developer's OK).
  5. Restic restore drill, health monitors, hourly dump, image scan (Sprint #15; the server side is listed in BORAKDEV
     `docs/12` §0).
  6. Talk through Sprint #9 (network, local data) with the developer before building it.
- **Where we left off (2026-11-30, updated 2026-12-25):**
  - **Sprint #13 is closed** (pulled ahead of #6): [`docs/changelog/sprint_13_test_harness_ci.md`](docs/changelog/sprint_13_test_harness_ci.md), including its follow-ups. On `main` since then: required CI on every PR (Jest, SQL suites, Expo pin check), Renovate auto-merge for safe updates, the one-button Release workflow with a hosted `splitsnap-staging` project and cloud Maestro, release tags, PolyForm Noncommercial license, `docs/RELEASE_NOTES.md`, `docs/store-assets/listing.md`. The `dev` branch is gone: feature branch from `main` → PR → `main`.
  - **`1.2.1` Build 17 is live on the App Store** (submitted 2026-11-24, released about 1–2 days later; tag `v1.2.1-build.17` on `1895c96`). How it got there: the Maestro failures on the `xcode-27` runner (iOS 27.2) were the flow's `APP_TARGET` default overriding `-e` (PR #38) and the password tap leaving the focus in the e-mail field (PR #39). A screenshot of the latter showed the staging password in a public artifact; the artifacts were deleted, `STAGING_TEST_PASSWORD` was rotated, and the workflow now uploads only one guarded post-login screenshot (PR #41). One add-expense failure (run 45082263230) did not repeat; watch for it. Run 45120484680 built Build 17, but the upload failed on an unsigned Apple agreement; after it was accepted the build was uploaded by hand (`eas submit --id`). The workflow now reuses builds when no app file changed and uploads as a separate step, so a rerun would have done the same (`scripts/reusable-eas-build.sh`, PR #42).
  - **Store and housekeeping, done 2026-11-24:** release notes archived as `1.2.1 (Build 17)`, the Turkish listing (with `listing.md` issues 1–3 fixed) copied into `listing.md`, age-rating questions answered, China mainland taken out of availability (so the Security Assessment and AIGC declarations due 2027-01-31 do not apply), both Dependabot alerts (`minimatch`, `esbuild`: build tooling only) dismissed as tolerable risk, Renovate's lockfile maintenance (#40) merged after pinning `react-native-svg` to the SDK's version, staging keep-alive fixed (it read as `anon`, which has no table access since PR #36; it now signs in as Deniz; the fix only runs on schedule once #44 is on `main`, so the 2026-11-30 run missed and a pause warning came; a manual run from the branch woke staging the same day, and the schedule is now Monday and Thursday). The English listing keeps issues 1–3 until the app itself has English (Sprint #12).
  - **EAS quota:** 11 of 15 iOS builds used in November; the count resets on the 1st (UTC). A release with app changes costs 2, without them 0.
  - **Version adoption:** App Store Connect → Analytics → Metrics can split by App Version once two versions have data (the filter was greyed out while only 1.2.0 had any); it counts only users who share analytics. For an exact check of old clients, search production's Logs → API Gateway for a field only that build sends (how `profiles.email` was checked on 2026-11-30; the free plan keeps one day). In Logs Explorer the `edge_logs` SQL failed with "Table does not exist" that day, the API Gateway page search worked.
  - **Sprint #6 is closed** (2026-11-30): the last item, the `profiles.email` revoke, is on production (`20261130120000_revoke_profiles_email.sql`, PR #44) after the API Gateway logs showed no `email` requests. Same day: Expo 58.1 with its SDK packages and Supabase CLI 3.4.0 (PR #48; Expo's pin check had turned every PR red), one Renovate group for the Expo SDK, staging keep-alive on `main` twice a week. The Expo bump is an app change, so the next release builds anew.
  - **Sprint #7 started (2026-11-30):** password reset is merged (PR #51) and its hosted side is live: SMTP2GO custom SMTP (`splitsnap-auth`), Turkish recovery template, redirect URL, site deploy with the AASA path and fallback page (PR #52). A recovery mail sent from the Dashboard reached a real inbox. The app side ships with the next build. The site is a hand-deployed Workers project (`docs/APP-STORE.md` → Website); its deploys had failed since May, so the live privacy policy was the 29 May version until this deploy.
  - **Next:** Sprint #7 continues with onboarding & email verification (first decision: turn on email confirmation in production?), then social sign-in, secure auth storage, rate-limit UX, the register-screen privacy link, and the unified auth screen last; the group expense order fold-in fits anywhere. Feedback unification (Alert vs Toast) moved to Sprint #8.
  - **2026-12-03:** 1.3.1 (Build 19) passed the phone smoke test and went to review (shipped since). The site is now a product page and the privacy policy was checked against the current Apple developer agreement (PR #62, deployed). **Sprint order changed:** English (#12) runs right after #8, before #9–#11; the UI polish that shared #12 is now #14, with the home-header / group-creation question added there.
  - **2026-12-14:** 1.3.2 (Build 20) passed the phone check and was approved the same day. It carries the save retry when iOS drops a pooled connection (PR #64) and the request dedupe from the slowness investigation (PR #69: startup 30 → 8 requests, save closes after the RPC). The slowness itself is the production database stalling for minutes after idle on the Free plan (`docs/PERF-INVESTIGATION.md`). Free path chosen, no Pro plan: `public.warmup()` is on production and an Uptime Kuma monitor (`P2 - SplitSnap DB Warmup`, every 2 min) calls it. **Evaluate on 2026-12-21** with the verdict rules in that doc (Kuma response history plus app requests over 5 s; the free plan keeps logs one day); the date is also in BORAKDEV `docs/12_FUTURE_PLAN_V2.md` §0. If it fails, the options are Supabase Pro or moving to the developer's own server (several days and a new store build). Same day: Expo's pin check runs offline against the installed SDK (PR #65), so a new Expo patch no longer turns `main` red; PR #62 is merged. Still open from 2026-12-03: talk through the other App Store apps named SplitSnap (developer, to discuss).
  - **2026-12-15:** OTA updates (PR #74) and email verification + onboarding (PR #75) are on `main`; the simulator checklist passed on the local stack. Site deployed (privacy policy's EAS Update line, `/verify-email` fallback page, AASA path). Production Dashboard: `https://splitsnap.borak.dev/verify-email` added to the redirect URLs and the Confirm signup template saved; **Confirm email stays off until 1.4.0 is live** (1.3.2 has no verification screen). Toolchain moved to Xcode 27.3 / iOS 27.3, `ios:27` is the iPhone 18 Pro Max (PR #76). A Supabase Disk IO budget warning on 2026-12-14 came from one burst around 23:00 the day before, not the warmup probe's steady load; the monitor stays. 1.4.0 prep: version bumped; next the Release workflow with `mode=build`, then the phone check.
  - **2026-12-23:** 1.4.0 grew: Apple and Google sign-in (PR #78) and encrypted session storage (PR #79) ship with OTA and onboarding. Provider setup is done on production (Google and Apple providers, Apple key as Edge Function secrets, `delete-account` deployed, Google client IDs in the EAS `production` and `preview` environments). PR #86 aligned Expo with SDK 58.1.5; PR #87 made Turkish the app's only localization, so the Apple button and other in-app system controls are Turkish on any device, and pinned the auth storage key. Checked on the simulator against the local stack: Google sign-in for a new and an existing password account (linked, no second account), cancelling both providers, session kept across a restart, no session after a reinstall. **Left for TestFlight:** Apple sign-in end to end (the simulator got no answer from Apple's servers), Apple account deletion with token revocation, the 1.3.2 → 1.4.0 upgrade keeping the session, sign-up with a real e-mail. **Then:** submit, turn on Confirm email when 1.4.0 is live, deploy the site (privacy policy mentions Apple and Google sign-in).
  - **2026-12-23, keep-warm verdict:** the probe did not stop the stalls (`docs/PERF-INVESTIGATION.md` → *Verdict*). No Pro plan. The plan is to move production to the developer's own server after 1.4.0 ships, once feasibility is studied.
  - **2026-12-25:** **1.4.0 (Build 24) submitted for review**, automatic release, France off sale. Built on the Mac because the
    EAS quota was used up. Production runs on our own server since 2026-12-24 (Sprint #15). **When it is live:** the hosted
    project's error text for old versions ("App Store'dan güncelleyin"), PR #95 as the first OTA after the production
    migration `20261225090000`, then the "update required" screen. Open: the Apple account deletion test on a phone.
  - **Standing rule:** every production build passes the full pre-release test gate first (`docs/APP-STORE.md` → *Yayın öncesi test kapısı*); in practice that is the Release workflow plus the phone check.

---

## Settled Product Decisions

- **Deleted-account display name → full name + a passive "silinmiş" indicator.** Distinguishability
  wins over anonymisation (two deleted members otherwise both read "Silinmiş Kullanıcı" and can't
  be told apart — visible in *Vienna* today). Consequence: the published privacy policy may need a
  line noting a deleted user's name can stay visible to former co-members (website edit). This
  **unblocks** the deleted-account write-off (the write-off note can safely reference the name).
- **Former members keep full read access → accepted as intentional.** `is_group_participant`
  ignores `left_at` on purpose so someone who left still sees the history they were part of
  (`docs/DATABASE.md` §9). Revert path if this ever changes: switch the group-scoped SELECT
  policies from `is_group_participant` to `is_group_member`. Not active work.

---

## Sprint Plan (dependency-ordered)

### Sprint #6 · Backend hardening — *deploy-only, no client rebuild* · ✅ closed 2026-11-30

Server-side only, so it ships without waiting on the App Store queue, and it finishes the same
class of RLS work as Sprint #3 while that context is still loaded.

- **[Done · 2026-11-11] `parse-receipt` moved from `gpt-4o-mini` to `gpt-6-luna`.** OpenAI shuts
  `gpt-4o-mini` down on 2027-01-14. The model is now the optional secret `OPENAI_RECEIPT_MODEL`
  (default `gpt-6-luna`), so a later swap or rollback needs no code change (rollback recipe in
  `docs/AGENTS.md`). `gpt-6-luna` is a reasoning model and rejects `max_tokens`, so the function
  now sends `max_completion_tokens` with `reasoning_effort: none`. A smoke test replaying the
  function's request on 4 OCR texts matched `gpt-4o-mini` field for field; it costs ~25% less
  per receipt, and latency went from ~1.0 s to ~1.9 s. New OpenAI key set as the production secret,
  old key revoked, function deployed (v5) and checked with an in-app scan. Privacy page names the
  new model.
- **[Done · 2026-11-22] Edge-function + RLS hardening pass.** Merged in PR #35, pushed to production
  the same day (migration applied, `delete-account` v3 deployed, verified with a schema dump).
  Migration `20261122200000_sprint6_backend_hardening.sql`, plus `delete-account` and the client's
  profile projections. Local: `npm run test:db` 67/67 (16 new cases; the 13 security cases were
  run against the pre-migration schema first and all FAILed there), Jest, `npm run check`.
  - `delete-account` nulls `full_name` / `name` / `avatar_url` / `picture` in `user_metadata`
    (checked locally: `raw_user_meta_data` keeps only `email_verified`), and its two 500s log the
    cause server-side and return a bare error code.
  - `get_emoji_usage_stats`: `search_path = public`, EXECUTE revoked from `PUBLIC`/`anon`, granted
    to `authenticated`.
  - `settlements`: column-level `UPDATE (deleted_at)` only, so `amount` and both parties are frozen;
    `settlements_distinct_users` check; the INSERT policy now also requires the counterparty to be
    a group participant (a former member still qualifies). Before, a member could book a payment
    to any profile id.
  - `expenses`: direct INSERT revoked (and its policy dropped), direct UPDATE limited to
    `deleted_at`; creation and edits stay on the SECURITY DEFINER RPCs.
  - `profiles.email`: dropped from the client's group-scoped projections (members, shares, payers);
    1.2.1 Build 17 is the first build without it. **Server side closed 2026-11-30:**
    `20261130120000_revoke_profiles_email.sql` replaces table `SELECT` on `profiles` for
    `authenticated` with `SELECT` on every column but `email` (`role_grants_test.sql` pins the list,
    `docs/DATABASE.md` §5.5.2). It waited for 1.2.0 (Build 13), whose member/share/payer queries
    still asked for `email` and would have failed; production's API Gateway logs (searched for
    `email`, last day) were empty before the push. Local: `test:db` 82/82, and as `authenticated`
    the app's projections work while `email` gets `permission denied`. A column added to `profiles`
    later is not readable until it is granted too.
  - No user-visible change, so no `RELEASE_NOTES.md` line.
- **[Done · 2026-11-22] Privilege surface tightened.** On production via PR #36.
  `20261122210000_tighten_role_grants.sql`. The production dump showed far more than
  `codify_role_grants` describes: `anon` and `authenticated` held `ALL` on every table (so
  `authenticated` could INSERT into `activity_log`), `anon` could EXECUTE every SECURITY DEFINER
  RPC without a session (`lookup_user_by_friend_code` returned a user's id and name for a friend
  code), and default privileges handed `ALL` on every new table, sequence and function to both.
  Now: table grants are exactly the codified set, `expense_shares` / `expense_payers` are
  read-only for the client (direct writes skipped `validate_expense_allocations`; the creator
  could write shares that do not add up), `anon` executes nothing, and new objects grant the client
  roles nothing by default. `supabase/tests/role_grants_test.sql` pins the whole surface. Local:
  `test:db` 81/81 (the new cases FAILed against the old schema first), and the app's own
  supabase-js calls (selects with profile embeds, both expense RPCs, soft delete, settlement
  insert, group create, invite join, emoji stats) all pass as Deniz on the local stack.
  `needs: nothing · blocks: nothing`

### Sprint #7 · Auth overhaul — *one pass* · ships to App Store

Password reset is the most severe remaining user-facing hole — no self-service path at all, so a
forgotten password is a permanent lockout. These all touch the same auth services and the same
unified auth screen, so do them together and leave the visual consolidation for last.

- **[🚀 High] Password reset flow (missing entirely).** No "Şifremi unuttum" UI, no
  `resetPasswordForEmail`, no recovery deep-link. Needs a request screen, the Supabase recovery
  template, a deep-link route to a set-new-password screen, and reuse of `validateNewPassword` +
  the strength meter. `needs: nothing · blocks: nothing (do first — highest severity)`
  - **[Done · shipped in 1.3.0]** Decisions: universal link
    `https://splitsnap.borak.dev/reset-password` (AASA + `website/reset-password.html` fallback);
    Turkish template with a `token_hash` button and the OTP as a fallback code
    (`supabase/templates/recovery.html`); forced `(auth)/reset-password` screen (a pending-recovery
    flag in MMKV keeps the user out of `(app)` until the new password is saved; "Vazgeç" signs out;
    saving signs out everywhere and returns to login with the e-mail prefilled, so iOS offers to
    update the saved password, as change-password does). Production e-mail goes through the existing
    **SMTP2GO** account (separate SMTP user `splitsnap-auth`, click/open tracking off); the built-in
    sender only reaches team addresses at 2/h. **[Done · 2026-11-30]** hosted Auth settings
    (`supabase/README.md` → *Canlı Auth ayarları*) and the site deploy (AASA, fallback page, privacy
    policy). The site turned out to be a hand-deployed Workers project whose deploys had failed since
    May (`docs/APP-STORE.md` → Website), so the live privacy policy was the 29 May version until then. Verified locally against Mailpit (link, code, reuse → `otp_expired`,
    `same_password`, sign-in with the new password) and on the simulator (code path, kill-and-reopen
    stays on the reset screen, link path via `simctl openurl`, reused link → "Bağlantı Geçersiz").
    The simulator run caught a bug: a second link opened while the reset screen was mounted was
    never verified; verification is now keyed by token.
- **[🚀 High] OTA updates: `expo-updates` + an OTA path in the Release workflow.** *(developer,
  2026-12-14; do first)* JS-only fixes ship without a build or an App Store review; the developer
  picks build or OTA per release, CI guards the choice with a fingerprint gate. Plan and decisions:
  [`docs/plans/ota-updates.md`](docs/plans/ota-updates.md). Ships in the 1.4.0 build with
  onboarding. `needs: nothing · blocks: shipping later Sprint #7 JS fixes without a build`
  - **[Code done · 2026-12-14, for 1.4.0]** Phase A (`expo-updates`, `runtimeVersion: fingerprint`,
    `production`/`e2e` channels, `AppVersionLabel` on Profile and Login with `isUpdatePending`
    `testID` for Maestro, `website/privacy.html` Expo disclosure) and Phase B (`release.yml`
    `mode: build | ota`, fingerprint gate, fingerprint-based e2e reuse, `e2e` preview publish,
    `launch-ota.yaml`, pending-migration guard, separate `production` publish, `v<version>-ota.<n>`
    tag) + docs. Site privacy deploy and first `1.4.0` production build remain for release.
- **[🚀 High] Onboarding & verification flow.** Re-enable email confirmation and handle the
  unconfirmed-session UX; a verification waiting screen, then a profile customization wizard
  (display name, currency, theme) every new sign-up passes through. Architecturally decoupled from
  login/signup — both email and social first-time users route here. `needs: email confirmation
  decision · blocks: Unified Auth Screen`
  - **Decided 2026-12-14:** confirmation on, link + code; wizard = name (required), theme, join or
    create a group; currency moves to #11. Plan: [`docs/plans/onboarding.md`](docs/plans/onboarding.md).
  - **[Code done · 2026-12-14, for 1.4.0]** Sign-up confirmation screen (`(auth)/verify-email.tsx`:
    6-digit code + 60 s resend cooldown + universal link `verifyOtp` `type: 'email'`), `login.tsx`
    routing `email_not_confirmed` to it, Turkish formal-voice `supabase/templates/confirmation.html`,
    local `config.toml` (`enable_confirmations = true`), `website/verify-email.html` + AASA
    `/verify-email`, 3-step onboarding wizard (`(app)/onboarding.tsx`: name, theme, create/join
    group) gated by `shouldShowOnboarding` (`ONBOARDING_CUTOFF_ISO` + `user_metadata.onboarding_completed_at`,
    no device flag, no writes to existing users), `seed.sql` updated so Maestro seed accounts skip
    onboarding. Hosted Dashboard settings and site deploy remain for release.
- **[🚀 High] Social & passwordless sign-in.** Native Apple (`expo-apple-authentication`) + Google
  (`@react-native-google-signin/google-signin`) via `signInWithIdToken`, plus email OTP / magic
  link. *Prerequisites:* Apple Developer (App ID, Services ID, key) + Google Cloud OAuth client IDs
  + Supabase Auth config. `needs: developer-account setup · blocks: Unified Auth Screen`
  - **[Code done · 2026-12-15, for next build]** Apple + Google native sign-in via `signInWithIdToken`
    with shared `SocialSignInButtons` on Login and Register, first-time Apple `fullName` →
    `user_metadata.full_name` + `profiles.display_name` sync, onboarding integration, Apple
    5.1.1(v) token revocation in `delete-account` Edge Function + re-auth step, privacy policy and
    local `config.toml` updates. Plan: [`docs/plans/social-sign-in.md`](docs/plans/social-sign-in.md).
    Adds native modules/config, so the next release **must use `mode=build`** (cannot ship via OTA).
    Passwordless email OTP remains deferred to the Unified Auth Screen item.
  - **Passkey (optional, 2026-12-14):** Supabase has passkey sign-in, still beta; React Native needs
    a native module (a build). `webcredentials:splitsnap.borak.dev` is already set up. After
    Apple/Google, once Supabase drops the beta label.
- **[🔐 Medium] Hardened auth storage.** Supabase sessions live in `AsyncStorage`
  (`lib/supabase.ts`), readable from a backup/compromised device. Move to an `expo-secure-store`
  adapter — the package is already installed and listed as a plugin but never used. `needs: nothing
  · blocks: nothing (fold in while auth is open)`
  - **[Code done · 2026-12-15, for next build]** Replaced `AsyncStorage` in `src/lib/supabase.ts`
    with `authStorage` (`src/lib/auth-storage.ts` + `src/utils/auth-storage.ts`): 256-bit master
    key stored in iOS Keychain (`expo-secure-store`, `AFTER_FIRST_UNLOCK` for background token
    refresh) and AES-256-GCM ciphertext (`@noble/ciphers`, fresh 96-bit IV per write) stored in
    MMKV to avoid SecureStore's 2 KB limit. Transparent one-time migration moves existing plaintext
    AsyncStorage sessions without signing users out and deletes the legacy key; fresh-install
    detection via an MMKV marker purges stale Keychain keys after app uninstall/reinstall. Pure JS
    change on top of PR #78 (ships in the same next native build).
- **[🚀 Medium] Auth rate-limiting UX.** Client-side feedback + temporary cooldowns for repeated
  failed logins. `needs: nothing · blocks: nothing`
  - **[Code done · 2026-12-23, PR #89, after 1.4.0]** Five wrong passwords in a row lock the login
    button for 30 s, later ones or an HTTP 429 for 60 s, with a countdown; in memory only, the
    server limit is the real protection. Login, sign-up, change-password and delete-account errors
    go through one Turkish mapping (`src/utils/auth-errors.ts`) instead of the server's text.
- **[🎨 Low] Privacy-policy link on the register screen.** No in-app reference to
  `splitsnap.borak.dev/privacy` exists anywhere in `src/` (verified) — only App Store Connect links
  it. Add a small line under the register CTA ("Kaydolarak Gizlilik Politikası'nı kabul etmiş
  olursunuz"). No consent checkbox needed (free app, no subscription). Free fold-in since the
  register screen is being rewritten here. `needs: register-screen rewrite · blocks: nothing`
  - **[Code done · 2026-12-14, for 1.4.0]** Added under the register CTA in `(auth)/register.tsx`,
    opening `https://splitsnap.borak.dev/privacy` in an in-app browser sheet (`expo-web-browser`).
- **[🐛 High] Sign-out can leave a half-signed-in app.** Seen on the 1.3.0 phone check (2026-12-01):
  the first "Çıkış Yap" left the app on Ayarlar; the group list still showed but expenses were
  empty, creating a group brought them back, a second tap signed out. `signOutApp`
  (`src/contexts/auth-context.tsx`) clears the expense data first, then *awaits*
  `supabase.auth.signOut()` and only then sets the user to null. If that call hangs (likely the
  auth lock held by a token refresh after returning from the background, unconfirmed), the user
  stays signed in with the local data wiped. *Fix:* end the session locally whatever the network
  does (time out the global sign-out, fall back to `scope: 'local'`, set the user to null in a
  `finally`), and clear the groups store along with the expenses. Code predates 1.3.0. Ships in the
  next patch. `needs: nothing · blocks: nothing`
  - **[Code done · 2026-12-01, for 1.3.1]** Root cause: `signOut()` used the default `global`
    scope, which *keeps* the session when the revoke request fails (offline, timeout); the context
    had already wiped the data and the user, and the next token refresh brought the user back.
    Now `scope: 'local'` (session removed before the request), bounded by 5 s, and data + user are
    cleared together in a `finally`. Password change and reset revoke other devices explicitly
    (`signOutOtherDevices`), which the global sign-out used to do implicitly.
- **[🎨 Low] Password-manager autofill lags and the form jumps.** Developer report (2026-12-01):
  Bitwarden fills e-mail/password with a delay and the form slides while it does, on the login and
  register screens. Suspects: `KeyboardAvoidingView` re-layout when the autofill bar appears, or
  the `Input` component's animation. Check inside the unified auth screen rewrite rather than
  patching the old screens. `needs: nothing · blocks: nothing (fold into Unified auth screen)`
- **[🧹 Low] Recovery e-mail: voice, code length, spam.** The Dashboard template speaks informal
  ("Şifreni sıfırla") while the app says "siz"; change it in `supabase/templates/recovery.html` and
  paste it into the Dashboard (no build needed). **[Done · 2026-12-01]** (repo and Dashboard). Production sent an **8-digit** code (Dashboard → Email OTP
  Length; local is 6, nobody had checked the hosted value); set back to 6 on 2026-12-01 so local
  and production match.
  Outlook/Hotmail filed the first real mail as junk with SPF, DKIM and DMARC all passing
  (`SCL:5`), so it is sender reputation and content, not configuration; the mail is HTML-only
  (Supabase sends no text part). Watch it; options if it persists: a text-only-friendly template,
  SMTP2GO's dedicated IP (paid). `needs: nothing · blocks: nothing`
- **[🎨 Medium] Unified auth screen & modernization.** *(do last in this sprint)* Replace the two
  login/register screens with one segmented screen housing Google/Apple + email OTP, redesigned
  (logo/wordmark, typography, card/gradient), keeping shared validation, strength meter and
  eye-toggles. First-time OAuth/email completion routes into the Onboarding Wizard.
  Try square, logo-only Apple and Google buttons side by side (developer, 2026-12-21; check both
  brands' button guidelines first).
  `needs: the auth items above · blocks: nothing`
- **[🎨 Low] Group expense order: newest added first by default.** *(fold-in, not auth: squeezed
  into the next shipping sprint on the developer's request, 2026-11-23)* The group's expense list
  sorts by `expense_date` desc, then `created_at` (`fetchExpensesForGroup` /
  `fetchExpensesForGroupsPayload` in `src/services/expenses-supabase.ts`), so an expense entered
  today for last week lands mid-list and looks missing. Default to `created_at` desc, with a toggle
  to sort by expense date; remember the choice per device. One `RELEASE_NOTES.md` line.
  `needs: nothing · blocks: nothing`
  - **[Code done · 2026-12-01, for 1.3.1]** The toggle already existed in the list header (since
    July) but defaulted to the expense date and reset on every visit. Now defaults to *Eklenme
    tarihi* and remembers the choice per device (`src/stores/expense-sort-store.ts`).
- **[🐛 Medium] Empty-state flash on home while syncing (skeleton / shimmer).** *(pulled forward
  from #9 for 1.3.2, developer, 2026-12-01)* Seen on 1.3.1 (TestFlight) **right after signing in**:
  sign-out clears the MMKV cache, so the first screen after a login (like a fresh install) shows
  "Henüz grup yok" until the sync lands. A normal launch of a signed-in account opens with its
  cached groups (checked by the developer, 2026-12-01). No loading state
  exists; `groups/index.tsx` branches on `groups.length === 0` while Supabase sync is fire-and-forget,
  so a cold MMKV cache renders "Henüz grup yok 🏖️" mid-fetch. *Fix:* add `_syncing` /
  `initialSyncDone` to `split-data-store.ts`, gate the empty state, render an opacity-pulse skeleton
  (reanimated is already a dep; no `expo-linear-gradient`). ~1–1.5h. `needs: nothing (adds the first part of the sync-state flag) · blocks: nothing`
  - **[Code done · 2026-12-23, PR #88, after 1.4.0]** `initialSyncDone` (persisted) and `syncFailed`
    in `split-data-store.ts`; `GroupsListSkeleton` until the session's first full load, a retry
    screen when that load fails. Sprint #9's sync-state flag can build on these two.
- **[🧹 Low] Outward-facing pass: privacy policy and website.** *(fold-in, developer, 2026-12-03)*
  **[Done · 2026-12-03]** The privacy policy was checked against the current Apple Developer
  Program License Agreement (data scope, security, third-party processing): the OpenAI retention
  claim was corrected (up to 30 days for abuse monitoring), and group visibility, security,
  cross-border processing and post-deletion receipt photos were added. The homepage is now a
  product page in the logo purple. Both deployed; PR #62. `splitsnap@borak.dev` is a YunoHost alias
  (sends and receives). Search Console: the `borak.dev` Domain property covers
  `splitsnap.borak.dev`. Gravatar does not show in Gmail/Outlook/Apple Mail; Gmail needs a Google
  account on that address, everything else BIMI with a paid certificate (not worth it).
  `needs: nothing · blocks: nothing`
- **[🚀 Medium] Profile avatars.** *(optional tail — may slip to Backlog)* `profiles.avatar_url`
  exists and `mapProfileToUser` reads it, but nothing writes it and every surface renders initials.
  Needs an image picker, a Storage bucket with its own RLS, resize-on-upload, and a display
  component with initials fallback. **Use the ArrayBuffer upload path, not `Blob`** (same RN
  `FormData` trap as receipts). `needs: Storage bucket + RLS · blocks: nothing`

### Sprint #15 · Backend move to the developer's own server — *runs before the rest of #7* · ships with 1.4.0

Pulled ahead on 2026-12-24: hosted Supabase stopped answering for at least 40 minutes, and there are almost no active
users to migrate. Plan, conditions and steps: [`docs/plans/self-hosted-supabase.md`](docs/plans/self-hosted-supabase.md)
→ *Fast track*. The rest of Sprint #7 (unified auth screen, avatars) follows it.

- **[🚀 High] New API address in 1.4.0** (`api.splitsnap.borak.dev`). `needs: nothing · blocks: the 1.4.0 submission`
  - **[Done · 2026-12-24]** Build 22, on TestFlight. The address leads straight to the new server.
- **[🚀 High] Self-hosted stack, rehearsal and cutover.** `needs: nothing · blocks: the 1.4.0 submission`
  - **[Done · 2026-12-24, 23:46]** Hosted is read-only (`scripts/self-host/freeze-hosted.sql`), rows, totals, policies
    and grants compared equal, the API flow passed through the public address, the privacy policy is live. The server's
    twice-daily backup includes the database and the receipts. Phone checks passed on 2026-12-25 (builds 22 and 24):
    password, Google and Apple sign-in, confirmation and recovery mail, receipt reading, account deletion.
- **[🚀 High] "Update required" screen (minimum supported version).** *(developer, 2026-12-24)* Nothing in the app can tell
  a user that a version is no longer supported. Design: [`docs/plans/minimum-version.md`](docs/plans/minimum-version.md).
  JS only, so it goes to 1.4.0 over the air. The next server change depends on it. `needs: 1.4.0 live · blocks: any
  change that old versions cannot survive`
  - **[Code done · 2026-12-25]** Full screens for "update required" and planned maintenance, a banner for a new version, and
    the file on the website. **Left:** deploy the website, then ship it over the air with or after PR #95.
- **[🐛 High] The first group could not be left without an expense.** *(developer, build 22, 2026-12-24)* Onboarding opened
  the group with nothing under it, so its back button did nothing until a restart. `needs: nothing · blocks: nothing`
  - **[Done · 2026-12-25, PR #98, build 24]** The list goes under the group; every header back button has a fallback.
- **[🐛 High] Sign-up with an existing e-mail waited for a code that never came.** *(developer, build 22, 2026-12-24)*
  `needs: nothing · blocks: nothing`
  - **[Done · 2026-12-25, server setting]** Auth hides existing accounts when e-mail and phone confirmation are both on.
    It now answers `user_already_exists`, and the app's existing message appears: "Bu e-posta adresiyle bir hesap zaten
    var. Giriş yapmayı deneyin." Works in build 22.
- **[🧹 Medium] Point the tools at the new server.** `needs: nothing · blocks: nothing`
  - **[Done · 2026-12-25, PR #97]** `release.yml` asks production for its migration list over the public API,
    `scripts/self-host/migrate.sh` applies migrations through an SSH tunnel, the docs no longer say `db push --remote`.
- **[🔐 High] A deleted account's name stays in its sign-in record.** *(found 2026-12-25)* `delete-account` cleared the profile,
  the e-mail and the user metadata, but not `auth.identities`. For a Google or Apple account the name, e-mail, photo URL and
  provider ID stayed, and the same account could not register again. `independent`
  - **[Done · 2026-12-25, PR #99, on production]** The function ends with a soft delete. Checked on a phone with an Apple account:
    nothing personal left in the database, no session, and Apple sent its own "sign-in revoked" mail. **Left:** four
    accounts deleted before the fix still hold a name in `auth.identities`; and a group whose only member was deleted
    stays in the database with its name.
- **[🚀 Low] More than one way to sign in, managed in the profile.** *(developer, 2026-12-25)* Someone who joined with Apple or
  Google sees no "Şifre Değiştir", which is right, but cannot add a password either; and nobody can see or connect a second
  provider. A "Giriş yöntemleri" section: which ones are connected, "Şifre oluştur", connect or remove Apple and Google, and
  never remove the last one. Today a provider joins an existing account by itself when the verified e-mail is the same.
  Needs manual linking switched on in Auth, which is off on purpose; think through account takeover first. Fits the unified
  auth screen (Sprint #7). `independent`
- **[🧹 Medium] Mail to hidden Apple addresses.** *(found 2026-12-25)* Apple only forwards mail to a Hide My Email address from
  senders registered in the developer account (Certificates, Identifiers & Profiles → Services → Sign in with Apple for
  Email Communication). No record that `borak.dev` was registered, so a recovery mail to such an account would bounce.
  Register `borak.dev`, the SMTP2GO return domain and `noreply@borak.dev`. Apple is also moving these addresses to
  `private.icloud.com`; the app knows both since 2026-12-25. `independent`
- **[🧹 Medium] The confirmation mail lands in spam.** *(developer, Hotmail, 2026-12-25)* Same as the recovery mail before: SPF,
  DKIM and DMARC pass, so it is reputation and content. The code screen already tells the user to look in spam. First
  steps: a plain-text part, fewer links and images, the same sender for all mails. `independent`
- **[🧹 Low] Studio on demand.** Supabase's dashboard cannot be pointed at our server, but its Studio (tables, SQL, users) can
  run next to it. Start it only when needed, reachable through an SSH tunnel. Sign-in providers and mail templates stay
  in files; the self-hosted Studio has no page for them. `independent`
- **[🔐 Medium] Backup drill from restic, and an hourly dump.** `needs: nothing · blocks: deleting the hosted project`
- **[🧹 Medium] Health monitors, updates, image scan.** `needs: nothing`
- **[🧹 Low] Delete the hosted project** on 2027-01-23 or later, after a last encrypted dump. `needs: the backup drill`

### Sprint #8 · Foundation refactor & telemetry — *makes every later feature cheaper* · ships with the next store build

The single largest maintenance win, and a prerequisite for both Localization (chain 7) and the
Card Stack UI (which retunes the sheets these screens embed).

- **[🐛 High] Crash and error reporting with Expo Observe (`expo-observe`).** Today nothing reports
  what breaks on users' phones. Apple does collect crashes (Xcode → Organizer → Crashes), but only from
  users who opted in to share analytics, usually a day late, and for a React Native app it shows the
  native frames of a JS crash, not the JS line. Expo Observe became generally available on 2026-12-10.
  It records JS errors and native crashes and ties each one to the build or OTA update that caused it.
  It works on SDK 57+ (we are on 58), and the Free plan keeps the last 3 days, which is enough for us.
  Chosen over Sentry, Bugsnag and Crashlytics because it needs no extra account or config plugin
  (developer, 2026-12-11). *To do:* install `expo-observe`; turn on source-map upload so stack traces
  point at our file and line, and wire it into `release.yml`; check whether handled errors (a failed
  Supabase call, a "Ödeme kaydedilemedi" alert) can be reported by hand, since they do not crash;
  send no personal data in events (user id only, never e-mail or amounts); add a privacy-policy line
  and the App Store privacy label "Crash Data / Diagnostics". Full test pass before the build that
  ships it.
  *Placed here on 2026-12-24 (developer):* do it first in this sprint, so the refactor's own regressions are
  visible. Handled errors are reported from the one place that the feedback and service-layer items below
  create. It adds a native module, so it ships with the next **store build**, together with the removal of
  `expo-device`; it cannot go out as an OTA. The privacy policy says today that the app has no crash-reporting
  SDK: change that line before the build ships. Which app builds are in use needs no SDK: it is in production's
  `auth.sessions.user_agent`. `needs: nothing · blocks: nothing (do first)`
- **[🧹 High] Extract a shared `ExpenseForm` from Add and Edit.** `add-expense.tsx` (~1,047 lines)
  and `expenses/[expenseId]/edit.tsx` (~855) share 400+ near-identical lines (payer/split sheets,
  manual entry, sum validation, submit, styles) that have already diverged (add has OCR/receipt,
  edit has delete + signed-URL loading). *Fix:* a shared `ExpenseForm` + `useExpenseForm` hook,
  both screens thin wrappers. `needs: nothing · blocks: Localization, Card Stack UI`
  - **[Code done · 2026-12-23, after 1.4.0]** `components/expense-form/` (screen, payer and split
    sheets, receipt section), `useExpenseForm`, `useReceiptScan`, and the validation as plain,
    tested functions in `utils/expense-form.ts`. The two screens went from 1,902 lines to 277.
- **[🧹 Medium] One voice for user feedback (Alert vs Toast).** *(moved from #12 on 2026-11-30, on
  the developer's request: most Alerts live in the add/edit screens, so fix them once inside the
  extracted `ExpenseForm`.)* Today 11 `Toast.show` calls split 5 bottom / 6 top, and 22
  `Alert.alert` calls mix validation, async errors, permission notices and confirmations. *Rule:*
  inline errors for field validation; one `notify.success/error/info` helper over `AppToast` for
  async results, **always at the top** (developer's pick: clear of the floating bottom bar and the
  keyboard, so the `Keyboard.dismiss()` workarounds go); `Alert` only for destructive confirmation
  (sign out, delete expense/payment, settlement confirm) and permission prompts. Map errors through
  the same place the service-layer item below unifies error shapes. Also: saving an expense gives
  no success feedback today, and the account-deletion success Alert is never seen
  (`delete-account.tsx` signs out first, and the auth layout redirects away; carry a one-time
  message into login instead, as the password-reset flow does with its toast). `needs: ExpenseForm
  extraction · blocks: nothing`
  - **[Code done · 2026-12-25]** `utils/notify.ts` (the rule is written there): results are a toast at the top, `Alert` is left
    for decisions, permissions and the password rules. Saving an expense or a payment now says so, and so does a deleted
    account, over the login screen.
- **[🧹 Medium] Finish the Tamagui removal.** `needs: nothing · blocks: nothing`
  - **[Code done · 2026-12-23, after 1.4.0]** `useTheme()` reads the tokens directly, the provider,
    config, babel plugin, `overrides` and five packages (209 with their dependencies) are gone, and
    so are the Inter font files, which no text used. The native fingerprint did not change.
- **[🧹 Low] Delete dead files and unused dependencies.** The unused components, `Colors`,
  `Fonts`, `BottomTabInset`, `MaxContentWidth` and `userById` are gone (2026-12-23). **Left:**
  `expo-device`, which nothing imports. It is a native module, so removing it changes the
  fingerprint and ends over-the-air updates for the live build: do it together with the next
  store build. `expo-glass-effect` stays for Liquid Glass.
  `needs: a planned store build · blocks: nothing`
- **[🧹 Low] Service-layer consistency.** `groups-supabase.ts` writes the Zustand store from the
  service layer (every other service returns a payload); two import paths for the same store; three
  thrown error shapes (`Error`, raw `PostgrestError`, raw `AuthError`); `router.push('… as never)`
  in a few places instead of the `href()` helper; duplicated equal-split remainder math and ~20
  inline `parseFloat(x.replace(',', '.'))` reimplementing `parseAmount`. `needs: nothing · blocks:
  nothing (do alongside the refactor while touching services)`

### Sprint #12 · English & localization — *go global, strings written once* · ships

**Pulled ahead to run right after #8** (developer, 2026-12-03): a Turkish-only app is the
limiting factor for growth, so English comes before the feature Sprints (#9–#11). It still waits
for the `ExpenseForm` extraction (#8) so shared strings aren't dictionaried twice. Do the voice
cleanup *inside* the translation dictionary so ~400 strings aren't rewritten twice. The UI polish
that used to share this Sprint moved to #14.

- **[🚀 Medium] Localization (en / tr).** ~200 strings with Turkish-specific characters, likely
  400+ including ASCII-only, across ~10.5k lines. Device-locale or user preference. Write the
  Activity Log's action-to-sentence mapping against a dictionary from day one. **Auth e-mails too:**
  Supabase keeps one template per e-mail type for the whole project, so the Turkish recovery mail
  (`supabase/templates/recovery.html`, pasted into the Dashboard) needs a language switch. Store the
  user's language in `user_metadata` and branch in the template (`{{ if eq .Data.locale "en" }}`),
  or move to the Send Email hook. Check whether the subject line accepts the same template syntax;
  if not, a bilingual subject is the simple fallback. `needs: ExpenseForm
  extraction (#8) · blocks: nothing`
- **[🧹 Low] One Turkish voice (settle on formal "siz").** The app mixes formal (auth, validation,
  expense forms, profile, group detail) and informal (whole dashboard, `balance-groups-sheet`,
  `expense-ledger-sheet`, strength meter). Formal fits a finance app and is the majority. Fix inside
  the dictionary. Also: "Eşitsiniz" is odd for a zero balance, "TEHLİKELİ ALAN" is a calque, and
  "Harcama Dökümüm" vs "Harcama Detayı" use two words for one idea. `needs: Localization · blocks:
  nothing`
- **[🚀 Medium] English website and App Store localization.** *(developer, 2026-12-03)* The site
  (`website/`: home, privacy policy, invite and reset-password fallbacks) is Turkish only. Add
  English pages (`/en/`, `/en/privacy`, or one page per language with a switch), `hreflang` links,
  and pick the language from `Accept-Language` or a visible toggle; the privacy policy must say the
  same thing in both languages. App Store Connect: add the English (U.S.) localization from
  `docs/store-assets/listing.md`, fixing its open issues 1–3 first, plus English screenshots
  taken with the app in English. Ships with the same release as the in-app English.
  `needs: Localization · blocks: nothing`

---

### Sprint #9 · Network, local data & trust in the numbers — *one sync-state flag ties several of these* · ships

`Sync Failures Swallowed` needs a `syncing / succeeded / failed` flag on the store. The first
part of that flag lands with the empty-state fix pulled into Sprint #7 (1.3.2); extend it here. The currency-format bug
is the free entry point of multi-currency and can be pulled forward anytime.

- **[🚀 High] The app during a bad connection, a server restart or an outage.** *(developer, 2026-12-24; talk it through
  before building)* Nobody should have to switch anything on: the app notices by itself and says whose problem it is.
  Today every case reads "Bağlantı kurulamadı. İnternet bağlantınızı kontrol edin.", also when our server is down.
  - *Telling the cases apart.* The server answers 503 → it is restarting or down. No answer at all → the app asks the
    small file on the website (`app-config.json`, on Cloudflare, not on our server): it answers → our server is away; it does
    not → the user's connection. No answer within 10 seconds, but later → slow connection.
  - *Messages.* "İnternet bağlantınız yok gibi görünüyor." · "Sunucumuza şu an ulaşılamıyor, yeniden deniyoruz." ·
    "Bağlantı yavaş, deniyoruz." The planned-work text comes from the same file (`maintenance`).
  - *Reading.* Cached data stays on screen under a thin line with the message; retries slow down from 2 to 30 seconds;
    the line disappears by itself.
  - *Saving.* The form stays filled in and retries for about two minutes, then offers "Tekrar Dene". **Never twice:** the
    client sends its own id with each new expense and payment, and the server ignores a repeat (this also closes the
    duplicate-expense item below).
  - *Server.* The reverse proxy answers 503 with `Retry-After` when the stack is down. A restart after an update took about a
    minute on 2026-12-17.
  - *Not covered on purpose:* adding expenses with no connection for hours and syncing later. Two people editing the same
    group offline needs conflict rules; look again after the Activity Log (Sprint #10).
  `needs: a migration for the client id, the website file from the minimum version plan · blocks: nothing`
- **[🔐 Medium] Use Apple's encryption for the stored session.** *(developer, 2026-12-25)* Replace `@noble/ciphers` in
  `src/utils/auth-storage.ts` with the AES-GCM of `expo-crypto`, which is Apple's CryptoKit and already in the app. One library
  less, native speed, and the App Store encryption answer is simple again: France was taken off sale for 1.4.0 because of this
  (`docs/APP-STORE.md` → *Export Compliance*). Same algorithm and key, so sessions stored by 1.4.0 must stay readable: prove it
  with a test that decrypts a stored 1.4.0 value, and with an update on a phone that stays signed in. France reopens with the
  first **store build** without the old library; an OTA does not change what the build contains. `independent`
  - **[Code done · 2026-12-25]** Same algorithm and stored format; `@noble/ciphers` is gone. Proved with a stored 1.4.0 value in
    the tests, and on the simulator in both directions (1.4.0's code → this → 1.4.0's code) without signing out. Calls to the
    storage now run in order, since encryption became asynchronous. **Left:** an update on a real phone that stays signed in;
    keep it out of the first OTA. France reopens with the next store build.
- **[🧹 High] Check the local data for consistency.** *(developer, 2026-12-25)* The groups, members, expenses and payments
  cached on the phone (MMKV, `split-data-store.ts`) date from the first weeks and were never reviewed as a whole. Answer in
  writing, with tests: what is stored and for whom; what happens on sign-out, account switch, app update (is the stored
  shape versioned?), a half-finished sync, a deleted group, two devices at once; whether a balance can ever be computed
  from half-old, half-new data; how the user sees that data is old ("son güncelleme"). `needs: nothing · pairs with: the
  item above and "Sync failures are swallowed"`
  - **[Done · 2026-12-25]** [`docs/LOCAL-DATA.md`](docs/LOCAL-DATA.md): answers, tests and four decisions to talk through. Fixed on
    the way: lists cut off at 1000 rows, a load that wrote after the sign-out, payments kept on a direct account switch,
    expenses of the last group, and "Bu ay" in an app left open over the end of a month.
- **[🐛 High] App stalls for minutes on first use after idle; startup and save multiply it.**
  Measured 2026-12-09 from production logs ([`docs/PERF-INVESTIGATION.md`](docs/PERF-INVESTIGATION.md)):
  in two windows (06:45–06:56 and 14:22–14:27 UTC, first use after idle) every request took
  100–317 s behind the gateway and 25 ended in 500/504, while the same requests ran in 0.1–0.2 s at
  07:29; reproduced 2026-12-13 19:28–19:31 UTC after more than a day idle (save 32 s, reloads up to
  105 s). The whole database host stalls (a one-row `pgbouncer.get_auth` took 10–11 s, Realtime
  could not connect, Storage `sign` returned 544); all of the Dashboard's Database / Realtime /
  Gateway / Storage error percentages are these windows plus the anon-key curl measurement. Host metrics
  (2026-12-13) show about 270 MB of a ~0.4 GB instance in swap all the time and memory commitment
  1.23 / 1.4 GB (WARNING); that swap-in causes the stall fits but is not measured (no matching
  IOwait or disk burst at one-minute resolution). On top of it the client fires ~60 requests (six full reloads)
  in 7 s at startup and a save waits for 4 sequential round trips plus a Realtime echo reload
  (7.2 s tap-to-close when healthy, RPC 0.7 s). *Fix (2026-12-13, free path chosen):* server: `public.warmup()` called
  every 2 min by Uptime Kuma, a mitigation that also tests the swap theory (7-day verdict rules in
  the doc; Pro + Micro ~$25/month stays the fallback); client (branch `fix/sync-dedupe-and-warmup`): one group sync per user id,
  single-flight reloads, no reload on the first channel join or for our own Realtime echo, save
  closes ≤1.5 s after the RPC, one settlements request; counted startup 30 → 8, save 11 → 6. Instrumentation
  design in the same doc. `needs: production push of 20261213120000 + Kuma monitor · pairs with: duplicate-retry and realtime-refetch items below`
- **[🐛 High] Retrying a failed save can create a duplicate expense.** Every write in
  `split-data.ts` is "remote RPC → `loadExpensesForGroup`"; if the RPC succeeds but the refetch
  fails on a flaky connection, the user retries and books a second identical expense. *Fix:*
  distinguish "write failed" from "write succeeded, refresh failed" and only allow retry on the
  former; or a client-generated idempotency key. `needs: nothing · blocks: nothing`
- **[🐛 Medium] Sync failures are swallowed everywhere.** Empty catches in `groups-sync.ts`,
  `expenses-sync.ts`, `auth-context.tsx`, and the pull-to-refresh handlers. A failed user refresh
  must say so (Toast); background failure should set a flag the home screen surfaces with a "last
  synced" time. Same flag as above. `needs: sync-state flag · blocks: nothing`
  - **[Partly done · 2026-12-25]** A failed pull-to-refresh says so. A payment or a new group that was saved while the reload
    after it failed is no longer reported as "not saved", which invited a second one. **Left:** the background failures.
- **[🐛 Medium] Every realtime event refetches everything.** `groups-sync.ts` funnels every event
  into a debounced full reload (all groups → all expenses for all groups → settlements per group),
  and its `groups` / `group_members` subscriptions are unfiltered — one member edit refetches the
  user's whole dataset. (`expenses-sync.ts` is already `group_id`-filtered.) *Fix:* narrow handlers
  by payload `group_id`; split `reloadGroupsAndExpenses` so a member change doesn't imply an expense
  refetch. `needs: sync-state flag pairs with it · blocks: subscribing to anything else`
- **[🐛 Medium] English Supabase errors leak into the Turkish UI.** Raw `error.message` shown in
  login, register, edit-profile, change-password, group create/join, add/edit expense, settlement,
  delete-account ("Invalid login credentials", `empty_name`, `no_shares`, RLS text). *Fix:* one
  `mapApiError(message): string` at every catch site (generalise `mapJoinRpcError`); never pass a
  raw message through. `needs: nothing · blocks: nothing`
  - **[Code done · 2026-12-25]** `utils/api-errors.ts`: every catch site goes through `apiErrorMessage(error, fallback)`, and an
    unknown server text is never shown.
- **[🐛 Medium] Group screens always format amounts as TRY.** The dashboard formats per
  `group.currency`, but `settlement.tsx`, `groups/[groupId]/index.tsx`, `groups/index.tsx`,
  `quick-add-group-sheet.tsx` and `expense-ledger-sheet.tsx` hardcode `formatCurrencyTry` — a EUR
  group renders `₺`. *Fix:* `formatCurrency(amount, group.currency ?? 'TRY')` at each site (helper
  already exists). `needs: nothing · blocks: Multi-Currency (this is its first step)`
- **[🐛 Medium] Debts disappear after you leave a group — guard.** `use-dashboard-summary.ts`
  filters out groups where the user has `leftAt`, so leaving while owing hides the debt locally
  (others still see it), and `settlements` RLS then blocks the departed debtor from paying. *Fix
  (guard the exit):* (1) `BEFORE UPDATE` trigger on `group_members` raising if `left_at` is set with
  a non-zero net balance (blocks API bypass and owner kicks); (2) disable "Gruptan Ayrıl" in the UI
  with a modal explaining the outstanding balance; (3) owner debt write-off to reset a member to
  `0.00`. *(The audit-feed banner half of this waits for Sprint #10.)* `needs: nothing · blocks:
  nothing`

### Sprint #10 · Activity Log & balance-integrity UX — *builds the audit substrate* · ships

The `activity_log` table, indexes and RLS already exist (`20260405140000_week3_core.sql`); nothing
reads or writes it. Building it here unblocks the suggestion explainer and the deleted-account
write-off audit trail, and completes the "leave a group" banner from #9.

- **[🚀 Medium] Delete a group, leave a group.** *(developer request, 2026-12-01)* Neither exists:
  `groups.deleted_at` (soft delete, fetches already filter it) and the `group.deleted` activity type
  are in the schema, but there is no RPC or UI, and no "Gruptan Ayrıl" either. Rules to settle:
  only the owner deletes; refuse while any balance is open (or require an explicit write-off);
  soft delete keeps history readable for members per the former-member decision; log
  `group.deleted` / `member.left` to the activity log. Needs a migration (RPC + grants) planned in
  `docs/DATABASE.md` first. `needs: Group activity log (for the audit entry) · blocks: nothing`
- **[🚀 Medium] Group activity log.** Chronological per-group feed (who added/edited/deleted an
  expense, joined/left, recorded/undid a settlement), reachable from the group header, on
  `groups/[groupId]/activity.tsx`. **Write via DB triggers, not app-side inserts** — `AFTER
  INSERT/UPDATE/DELETE` on `expenses` / `settlements` / `group_members`, so a missed call path or an
  old client can't leave gaps. Triggers must resolve the actor from `auth.uid()` (the expense RPCs
  are SECURITY DEFINER). Grants deliberately withhold client INSERT (`20260727223000`). Remaining:
  trigger migration, `ActivityLogEntry` type, a paginated `activity-log-supabase.ts`, the screen.
  Feed starts empty; no backfill. `needs: nothing · blocks: suggestion history, exit/write-off banners`
- **[🚀 Medium] Settlement cancellation / undo in UI (Ödeme Silme / Geri Alma).** The database RLS policy
  (`settlements_soft_delete_involved`, `20260412140000_week4_expenses.sql`) already permits either
  party (`from_user_id` or `to_user_id`) to soft-delete a settlement by setting `deleted_at`, but the
  client currently only ever inserts settlements (`createSettlementRemote`). Users who enter the wrong
  amount, tap by mistake, or report that cash/transfer was never received currently have no way to undo
  it in the UI. *Fix:* add `softDeleteSettlementRemote(settlementId)` in `settlements-supabase.ts`, add a
  delete action (swipe or trash icon) with confirmation alert ("Ödemeyi Sil / Geri Al") on past payments
  in `settlement.tsx`, and let the existing `settlements` realtime channel propagate the reversal.
  `needs: nothing · blocks: nothing (pairs with activity log settlement undo entries)`
  - **[Code done · 2026-12-25]** A trash icon on past payments, for the two people involved, with a confirmation. It is gone for
    everyone; the trace of it comes with the activity log.
- **[🚀 Medium] Custom/partial settlement amount in UI (Kısmi / Özel Tutarlı Ödeme).** The settlement
  screen only allows settling the exact algorithm-suggested debt per row (`handleSettle(s.amount)`).
  If a debtor only sends a partial payment (e.g., 50 ₺ of a 100 ₺ debt) or hands over a custom round
  cash amount, there is currently no way to record it directly in the UI without waiting or creating a
  dummy expense. *Fix:* in `settlement.tsx`, allow tapping on the amount or add a "Kısmi Öde" action
  opening a numeric input sheet to record an arbitrary partial payment amount (`0 < amount`), letting
  the settlement algorithm automatically recompute the remaining balance. `needs: nothing · blocks: nothing`
  - **[Code done · 2026-12-25]** "Farklı tutar" under a suggestion opens a sheet that shows what stays open. More than the
    debt is asked about first.
- **[🎨 Medium] Settlement screen (Ödeme Özeti) is hard to read — reorder around the user's question.**
  Developer feedback after the 2026-11-03 local test pass: following the checklist meant jumping up and
  down the screen. Today's order is: headline net balance, Üye Bakiyeleri, Önerilen Ödemeler, Geçmiş
  Ödemeler, then Bakiye Dökümünüz at the very bottom. The breakdown is the part that explains the
  headline, and it is furthest from it. *Proposed order (to be validated, other layouts welcome):*
  1. **Headline + Bakiye Dökümünüz** directly under it, as a compact summary (Harcamalar · Ödemeler ·
     Net) that expands to the per-expense rows. Collapsible or always-on is still to decide.
  2. **Önerilen Ödemeler**, i.e. what to do now.
  3. **Üye Bakiyeleri** and **Geçmiş Ödemeler** last, as reference.

  Do it **in one pass with the two items above** (undo, partial amount): all three reshape
  `settlement.tsx`, and that is the screen Sprint #4's B.2 check guards. Re-run that check
  (ledger net = headline, before and after a payment) on the local stack afterwards.
  `needs: nothing · blocks: nothing (pairs with settlement undo + partial amount)`
  - *(2026-12-25)* Undo and partial amount are built without touching the order of the screen. The order itself is still the
    developer's to decide, on screenshots.
- **[🐛 Medium] A recomputed suggestion looks like an unexplained new demand.** Suggestions are
  recomputed from net balances every time, so someone who already paid can be asked again, to a
  different person, for a different amount — correct debt simplification, presented as a fresh
  demand. *Real fix:* show what a suggestion replaced ("B'ye 100 ₺ idi, C'nin harcamasından sonra
  A'ya 40 ₺ oldu") — needs suggestion history from the activity log. *(A cheap interim one-liner
  lives in the Continuous Lane.)* `needs: activity log · blocks: nothing`
- **[🐛 Medium] A deleted account leaves a balance nobody can settle — write-off.** Anonymisation is
  correct, but the departed user's balance stays in the group and can never clear (RLS needs
  membership; the account can't sign in). Live: *Sienna* carries 1.316,53 ₺ owed forever; *Vienna*
  is entirely deleted accounts. *Fix, two halves:* (1) warn before deletion — the deletion screen
  lists non-zero balances (a warning, not a block; Apple 5.1.1(v) keeps deletion available); (2) at
  deletion time insert a settlement per affected group zeroing the departing balance, noted "Hesap
  silindi", and write the exit to the activity log. Redistributing the loss was considered and
  rejected. **Now unblocked** by the naming decision above. `needs: deleted-account naming (settled),
  activity log · blocks: nothing`

### Sprint #11 · Currency & receipt features — *the big feature block* · ships

Currency plumbing must precede currency features; line-item splitting needs the OCR output shape
changed first. Both the format bug (#9) and the payer/split refactor (#8) come before this.

- **[🧹 Medium] Review the receipt-reading model.** *(developer, 2026-12-24, no hurry)* Check OpenAI's current models and
  prices against `gpt-6-luna` with the same set of real receipts: correct total, date and merchant, time, cost per
  receipt. The model is a server setting (`OPENAI_RECEIPT_MODEL`), so a switch needs no app release. Repeat about every
  six months. `independent`
- **[🚀 Medium] Flexible multi-currency support.** Transactions in EUR/USD/etc. with conversion
  rules (historical rate at transaction date, current live rate, or keep original currencies
  unconverted). `calculateBalances` / `calculateSettlements` currently assume one currency. `needs:
  TRY→currency format fix (#9) · blocks: Itemized Splitting, QR/IBAN`
- **[🚀 Medium] Itemized receipt splitting.** Assign individual receipt line items to specific
  members instead of only splitting the total. *Prerequisite the backlog entry omits:* the
  `parse-receipt` edge function currently returns only merchant/date/total/currency — its prompt and
  response schema must emit line items first, surviving the same OCR-accuracy problems. Treat the OCR
  schema change as its own piece of work. Needs DB support for line items + a modular selection flow.
  `needs: parse-receipt schema change, multi-currency · blocks: Retroactive Receipt`
- **[🚀 Low] Retroactive receipt attachment.** Attach a receipt photo to an existing expense; if the
  scanned details differ, prompt to update the expense (A) or keep details and attach the image as
  proof (B). Leverages the same item/split reconciliation flow. Workaround exists (delete + re-add).
  `needs: Itemized Splitting · blocks: nothing`
- **[🚀 Low] Easy debt settlement & QR/IBAN.** Share creditor IBAN, generate dynamic FAST-compatible
  payment QR codes, or link out. Encodes amounts, so it must come after multi-currency. `needs:
  multi-currency · blocks: nothing`

### Sprint #14 · UI polish — *sheets, launch, home header* · ships

Split out of #12 on 2026-12-03 when English was pulled ahead. Sheet appearance follows sheet
behaviour.

- **[🎨 Medium] Card-stack UI for payer/split selection.** Fine-tune swipe/gesture animations on the
  custom bottom sheets for smooth card-stack sliding. `needs: ExpenseForm extraction (#8) · blocks:
  Liquid Glass`
  **Also migrate off the deprecated gesture builders** (gesture-handler 3, since SDK 58): `Gesture.Pan()` /
  `Pinch()` / `Tap()` / `Exclusive` / `Simultaneous` → `usePanGesture` etc. in `ui/bottom-sheet.tsx`,
  `app-bottom-bar.tsx`, `ui/image-viewer-modal.tsx`. They still work in 3.3 but "will be removed in a future
  version"; doing it while retuning the sheets avoids touching them twice.

- **[🎨 Low] Liquid Glass progressive enhancement (iOS 26+).** `expo-glass-effect` refraction/blur
  with a glassmorphism fallback. Candidate surfaces: floating island bottom bar (`app-bottom-bar`),
  bottom sheets (`ui/bottom-sheet` + everything on it), sticky headers. **Not** on content cards
  (legibility). `needs: Card-stack UI (tuning glass against animation about to change is wasted) ·
  blocks: nothing`
  **SDK 58 option for the bottom bar (noted 2026-11-03, no rush):** `app-bottom-bar.tsx` draws its glass
  look in JS. expo-router 58 ships native tabs at a stable path, `expo-router/native-tabs`, which render the
  system tab bar, including Liquid Glass on iOS 26+. Evaluate switching, but check first that native tabs
  can host what the custom bar does today: the center "+" action and the swipe gesture. If they cannot,
  keep the custom bar and give it `expo-glass-effect`.

- **[🎨 Low] Branded splash screen.** *(developer request, 2026-12-01)* `expo-splash-screen` is
  configured with a background colour only (`app.json`). Try an animated splash first (logo
  animation with reanimated, or Lottie, handed off from the native splash once fonts and the MMKV
  store are ready); if it does not feel right, fall back to the static logo + brand colour with a
  dark-mode variant. Native change, ships with a new build. Pairs with the empty-state skeleton so
  the launch reads as one sequence. **Same pass: the home screen slides in from the right** on
  launch and after login, like a pushed page. The root `Stack` (`src/app/_layout.tsx`) keeps the
  default iOS transition, so the `index` → `/groups` redirect and `router.replace('/groups')` push
  the `(app)` group onto it (the inner `groups/index` already has `animation: 'none'`). Give the
  root `(app)` / `(auth)` screens `animation: 'none'` or `'fade'`, chosen together with the splash
  hand-off. `needs: nothing · blocks: nothing`
- **[🎨 Low] Biometric app lock (FaceID / TouchID).** Optional privacy shield via
  `expo-local-authentication` on open / before sensitive actions — not for login (session persists).
  `needs: nothing · blocks: nothing`
- **[🎨 Medium] Home header actions and group creation entry points.** *(developer, 2026-12-03,
  evaluate first)* The *Katıl* / *+ Oluştur* buttons in the home header have started to look out
  of place. Options to weigh: keep *Katıl* where it is (or move it into an empty-state / groups
  section action) and add **"Grup oluştur" as the last row of the group picker** that the centre
  "+" button opens (`quick-add` group picker), so a new group can be made where a user is already
  choosing one. Decide the header's final look together with the Liquid Glass / native-tabs
  question above, so it is redesigned once. `needs: nothing · blocks: nothing`

---

## Continuous Lane · Independent Chores (grab-bag)

Touch nothing else and nobody waits on them — pick up between Sprints, ordered by priority tag.

Done on 2026-12-25 (not yet shipped): back button on the not-found screens, trash icon locked while deleting, payer highlight
after "Temizle", the one-line explanation of suggestions, the deletion path in the privacy policy (goes live with the next
website deploy).

- **[🧹 Low] Campaign links for the App Store.** *(developer, 2026-12-24)* App Analytics → Acquisition shows where downloads
  come from. A link made there (App Analytics → Acquisition → Campaigns) carries a provider token and a campaign name (`ct=`), so
  use one per place: personal site, CV, the SplitSnap site. Without it a visit from a site may still show under *Web
  Referrer*. Campaigns with very few downloads may not be listed. `independent`
- **[🧹 Low] Deploy the website from `main` automatically.** The site is a Workers static-assets
  project (`white-frog-f7b6`) uploaded by hand (`docs/APP-STORE.md` → Website), so a merged
  `website/` change is not live until someone deploys it. The 2026-11-30 deploy found the live
  privacy policy at its 29 May version, because the dashboard upload had been hanging on the
  `_redirects` rule since then. Connect the Worker to the GitHub repo (Workers Builds, root
  `website/`, production branch `main`), or add a `wrangler deploy` step to CI on `website/**`
  changes with an API token secret. While there, turn off the `workers.dev` route and preview URLs
  that the CLI deploy enabled. No rush (developer, 2026-12-01). `independent`
- **[🎨 Low] Display creation time / hour:minute next to expense date.** Expense list items in
  `groups/[groupId]/index.tsx` currently format dates using `formatShortDate(e.date)` (`27 Eki 2026`). For same-day
  trip expenses, there is no hour/minute indication to distinguish the timeline or show when an expense occurred.
  *Fix:* display the creation time (e.g., `Bugün 14:35` or `27 Eki · 14:35`) when available. `independent`
- **[🧹 Low] Accessibility pass.** Icon-only controls with no `accessibilityLabel` (bottom-bar tabs,
  profile rows, theme sheet, dashboard debt/activity rows, quick-add/balance rows, "Tümünü Gör",
  emoji pickers); header back/trash buttons ~38×38pt (add `hitSlop` for 44pt); fixed `fontSize` with
  no `maxFontSizeMultiplier` (dense rows clip at large text sizes). `independent`

---

## Backlog (unscheduled)

Large, no dependency yet. Pulled up when they become a dependency or you choose to.

- **[🧹 Low] Maestro smoke flow in CI.** `.maestro/smoke.yaml` runs locally (`npm run test:e2e`).
  In CI it needs a macOS runner, an iOS simulator build of the dev client per PR (~20–30 min) and
  the local Supabase stack, plus the seed password as a repo secret. Worth it once UI regressions
  start slipping past the manual checklist. `needs: nothing · blocks: nothing`
- **[🧹 In progress · 2026-11-22] Hosted non-production Supabase project → `splitsnap-staging`.**
  *Why it was deferred (2026-11-03):* the local stack had already proved itself as the place a
  migration fails first (the payer fix was reproduced, fixed and covered there before the production
  push), and the iOS simulator reaches `localhost`, so a dev build gets local auth, storage, realtime,
  edge functions and Mailpit without the upkeep of a second hosted project (pausing on inactivity,
  schema sync, secrets, test accounts). *Why now:* one of the recorded triggers came true — the
  release workflow needs a hosted backend while the developer's machine is off. Scope stays narrow:
  staging serves only `.github/workflows/release.yml`, the release workflow rebuilds it from
  migrations + seed on every run (so there is no schema to keep in sync by hand), a weekly
  keep-alive stops the free-plan pause, and development stays local-first. Still open triggers for a
  wider dev project: builds for other testers, Sprint #7's hosted OAuth callbacks.
  `needs: nothing · blocks: one-button release`
- **[🚀 Low] Bank/card transaction auto-import.** SMS-notification parsing or Open Banking to
  suggest draft expenses. *Shared abstraction:* this and Itemized Splitting both produce "here is a
  suggested expense, confirm or edit it" — whichever is built first should introduce the shared
  draft-expense concept so they don't grow two flows. `independent (for now)`
- **[🚀 Medium] Join and view a group without the app (QR / web link).** *(developer, 2026-12-03)*
  Today every member needs the iOS app, so a group with one Android user cannot use SplitSnap at all.
  Idea seen in another app of the same name (r/IMadeThis): a QR code or link opens a web view of the
  group where a guest sees balances and can add an expense without installing anything. A lighter
  first step than an Android build, which is far off (receipt OCR has no Android path yet: Apple
  Vision is iOS-only). Open questions when pulled up: guest identity (anonymous Supabase sign-in or a
  per-group guest token, and how a guest later claims an account), RLS for guests, what the web view
  is (a static page on `splitsnap.borak.dev` calling Supabase, or Expo web), and abuse limits on the
  link. `needs: nothing · blocks: nothing`
- **[🚀 Medium] Siri and Shortcuts integration (App Intents).** *(developer, 2026-12-15)* Voice and
  Shortcuts entry points such as "SplitSnap'te harcama ekle" (opens a pre-filled Add Expense for a
  group) and "SplitSnap'te kime borcum var?" (answers from the dashboard balances), also usable from
  Spotlight and the Action button. Needs native Swift: an `AppIntent` + `AppShortcutsProvider`
  added through an Expo config plugin or local Expo module, with Turkish trigger phrases. Open
  questions when pulled up: whether the intent runs inside the app process (simplest: it reuses the
  signed-in session) or in an extension (needs the session and MMKV data in a shared App Group),
  and what Siri says while the app is signed out. If a voice "add expense" lands, it should produce
  the same draft-expense concept as Bank/card auto-import and Itemized Splitting.
  `needs: nothing · blocks: nothing (phrases follow Sprint #12 if English lands first)`
- **[🚀 Low] Shared shopping list that turns into an expense.** *(developer, 2026-12-21 · idea
  only, not planned)* Seen in [ManaWG](https://github.com/Abuarchiv/manawg), an open-source
  flatmates app listed in the December 2026 Supabase newsletter (shared expenses, cleaning rota,
  shopping list, calendar, chat). The only part that fits SplitSnap is the shopping list: members add
  items to a group list, whoever buys them ticks them off, and the ticked items become a pre-filled
  expense (payer = the buyer, items carried into the description or into Itemized Splitting). The
  rest of ManaWG (rota, calendar, chat) is outside SplitSnap's scope. If pulled up, it should produce
  the same draft-expense concept as Bank/card auto-import, Siri and Itemized Splitting, and the list
  needs its own table, RLS and realtime sync like expenses. `needs: nothing · blocks: nothing`
- **Profile avatars** — listed as the optional tail of Sprint #7; drops here if it doesn't make that
  cut. `needs: Storage bucket + RLS`
- **[🧹 Low] Overnight agent runs the gates (NightShift for SplitSnap).** The idea in
  `~/Desktop/gece_tasker.md`: an agent picks up queued work overnight, runs the checks, and leaves a
  report to review in the morning. For this repo the realistic job is narrow — **take a Renovate PR,
  run the Sprint #13 gates in a worktree, and when one goes red, diagnose it and leave a patch plus
  a report** — not open-ended feature work. It belongs behind #13 because an agent with no gates to
  run has nothing to report except its own opinion, which is the one thing that must never be the
  pass criterion. Rules already agreed in that file apply: git stays the developer's (no
  commit/push/PR), production is read-only, each job writes a report with a separate "what I could
  not verify" section, and the Mac only takes heavy work on power with disk to spare. Note the
  constraint recorded there too: Google's FAQ says an individual Antigravity subscription does not
  support wiring its CLI into third-party orchestrators, so prefer each tool's own scheduler over a
  cross-vendor orchestrator. Driving simulators unattended is the least reliable part and should be
  last: in the 2026-10-27 session `simctl` calls hung for minutes, the simulator tool crashed once,
  and a cold build ran long — fine with someone watching, expensive at 03:00.
  `needs: Sprint #13 (done 2026-11-22) · blocks: nothing`

---

## Recent Updates & Changelog

Completed Sprints are archived under [`docs/changelog/`](docs/changelog/):

- **Sprint #13 — Test Harness & CI (November 2026, pulled ahead of #6):** SQL suites that fail
  (`test:db`), Jest unit tests for the money paths, GitHub Actions CI on every PR, Renovate kept off
  SDK-pinned packages, a local Maestro smoke flow, SDK 58.0.26 alignment, and fixes the tests found
  (`amountsMatch` one-kuruş boundary, `parseAmount` thousands separators, dark-mode date spinner).
  [sprint_13_test_harness_ci.md](docs/changelog/sprint_13_test_harness_ci.md)
- **Sprint #5 — Release Closeout, Local-First Dev & Expo SDK 58 (November 2026):** old-client payer
  preservation, sub-kuruş equal-split math, iOS 27 `UIScene` adoption, local-first Supabase CLI 3.0
  workflow + `service_role` grants migration, and Expo SDK 58 (RN 0.88.1 / React 19.3) upgrade.
  [sprint_05_release_local_dev_sdk_58.md](docs/changelog/sprint_05_release_local_dev_sdk_58.md)
- **Sprint #4 — The Settlement Screen Adds Up (July 2026):** ledger breakdown redesign, stale
  suggestion guards, duplicate-alert block, realtime subscription fixes.
  [sprint_04_settlements_logic.md](docs/changelog/sprint_04_settlements_logic.md)
- **Sprint #3 — Expense Write Integrity (July 2026):** write integrity, RLS, owner scopes, role
  grants, integration tests. [sprint_03_expense_write_integrity.md](docs/changelog/sprint_03_expense_write_integrity.md)
- **Sprint #2 — Split Payer & Premium UI (July 2026):** multiple payers, receipt-scan validation,
  AI daily quota, gesture sheets, AMOLED theme. [sprint_02_split_payer_premium_ui.md](docs/changelog/sprint_02_split_payer_premium_ui.md)
- **Sprint #1 — Expo SDK 57 & Tamagui Upgrade (July 2026):** React 19 / SDK 57 migration, portal
  context fixes, fast-refresh channel leak fixes. [sprint_01_expo_sdk_tamagui.md](docs/changelog/sprint_01_expo_sdk_tamagui.md)

---

## Archived Pre-Release History

For the pre-release roadmap and progress leading to `v1.0.0`:
Moved to the archived [splitsnap-archive](https://github.com/brckfrc/splitsnap-archive) repo on 2026-12-01:
- [school/ROADMAP.md](https://github.com/brckfrc/splitsnap-archive/blob/main/school/ROADMAP.md) — initial pre-release roadmap.
- [school/PROGRESS.md](https://github.com/brckfrc/splitsnap-archive/blob/main/school/PROGRESS.md) — pre-release development logs.
- [school/SplitSnap Tanıtım Raporu.md](https://github.com/brckfrc/splitsnap-archive/blob/main/school/SplitSnap%20Tan%C4%B1t%C4%B1m%20Raporu.md) — original university report.
