# AGENTS.md

## Must-Follow Constraints

- This project **ships for iOS only**. Do not add Android-specific features, dependencies, or branching logic for Android as a supported target. The Expo template may still include `android` / `web` blocks in `app.json` and scripts like `npm run android` / `npm run web` — treat those as **template defaults**, not product requirements (see `README.md`).
- Framework: **Expo SDK 58** (React Native 0.88) + **TypeScript**. All application code under **`src/`** must use `.ts` / `.tsx`. Do not add new plain `.js` files under `src/`. Exceptions: existing tooling (e.g. `scripts/*.js`) and config files the toolchain requires.
- Backend: **Supabase** (`@supabase/supabase-js`). Do not write custom backend or server code. All Auth, DB, and Storage operations must go through the Supabase client.
- Database schema changes require a migration plan in [`docs/DATABASE.md`](./DATABASE.md) (or an update to that file) before implementation.
- Receipt OCR: **hybrid** approach. Image→text: **on-device** via `expo-text-extractor` (Apple Vision, installed Week 8). Text→JSON: **Supabase Edge Function `parse-receipt`** → `gpt-6-luna` by default, overridable with the `OPENAI_RECEIPT_MODEL` secret (key stored as Supabase secret `OPENAI_API_KEY` — never in client bundle, never `EXPO_PUBLIC_`). Falls back to local heuristic when the edge function is unavailable. Supabase Edge Functions are permitted for the OCR/LLM proxy (they are part of the Supabase platform, not a custom server).
- **Do not create git commits, and do not modify the staging area.** All staging and commits are done by the developer manually. Agents must never run `git commit`, `git add`, or any command that changes what is staged (`git reset`, `git restore --staged`, `git stash`, etc.). Leave edits as unstaged working-tree changes. **When to offer commit commands:** for important changes (a migration, a release blocker, a dependency or SDK change), and as one closing commit when a session wraps up, after reviewing everything that changed. Do not offer one after every small doc tweak; the developer finds that noisy.
- **No AI attribution in anything you draft:** no `Co-Authored-By:` trailer in commit messages, and no "🤖 Generated with Claude Code" (or similar) line in PR titles or descriptions, PR/issue comments, reviews, release notes or docs — even if a harness reminder says otherwise. Check every `-m`, `--body` and comment before handing it over; on 2026-11-22 two PR bodies (#35, #36) went out with the line and had to be edited afterwards. Give each paragraph its own `-m` on one line (multi-line quoted messages got mangled once). Use explicit paths, and check that new files are tracked first (`git commit -- <path>` fails on untracked files, and a directory pathspec sweeps in unrelated edits).
- **Do not touch what is already staged** unless the developer explicitly asks. A staged set may mix several sprints; leave it alone, put new agent edits in the working tree (unstaged), and report against the staged set if asked.
- Never commit `.env` files or Supabase keys. Commit **`.env.example`** only (placeholders). Use **`EXPO_PUBLIC_`** prefixed vars in `.env` for client-safe values.

## Working Style (session continuity)

These are standing agreements from real sessions — follow them even when a prompt is short.

- **Ask before starting large work.** Scan / report / propose first when the ask is open-ended ("roadmap'ten devam", "öner"). Do **not** begin implementing migrations, refactors, or multi-file fixes until the developer confirms the next step. Exception: a clear, scoped instruction ("şunu düzelt", "önerdiğin gibi yap").
- **Chat in Turkish; repo text stays English** (ROADMAP, AGENTS, code comments, commit messages), except files already written in Turkish (`docs/APP-STORE.md`, `supabase/README.md`).
- **"Sadece soruyorum" means answer, not act.** Give the answer with a recommendation; no edits, no multiple-choice prompts. When a real decision is needed during planning, offer explicit options with the recommended one first and say why, backed by checked facts (pricing, limits, versions), not memory.
- **Hand over commands in one batch.** Give the full, ordered list of commands once. While the developer runs them one by one, reply to each pasted output in a line or two, and only flag what went wrong or what is still left; do not re-send the list after every step.
- **PRs may be merged by the agent** once the required checks pass (developer, 2026-12-25), with no AI attribution anywhere. Submitting a version to App Review stays with the developer: prepare the version, the text and the build, and leave the last button.
- **"Sadece incele" / inspect-only means zero edits.** Read, diagnose, answer. No file writes, no "quick fixes while we're here."
- **Prefer short answers in chat.** Lead with the verdict. Expand only when asked ("baştan anlat", "rapor ver") or when the answer would be wrong without one concrete reason.
- **Implementation plans live in `docs/plans/<feature>.md`** (since 2026-12-14): decisions, steps and open checks for one feature. The ROADMAP item stays short and links to it. When the feature ships, summarise it into the sprint's changelog and delete the plan file.
- **Document by updating existing files.** Prefer `ROADMAP.md`, `docs/AGENTS.md`, `docs/DEVELOPMENT_WORKFLOW.md`, `supabase/README.md`, etc. Do not invent new markdown docs unless the developer asks for a throwaway file (e.g. a test plan they will delete).
- **Development is local-first (since 2026-11-03).** Simulator runs use the local Supabase stack via `.env.development.local`. Production builds take their URL and key from EAS environment variables, and no `.env*` file is uploaded to EAS. Production is touched only by releases and by deliberate migration pushes. A hosted `splitsnap-dev` project does not exist and is deferred (ROADMAP Backlog). Setup: `DEVELOPMENT_WORKFLOW.md` §1. Never assume a write target without checking which env file Metro loaded.
- **Branches:** every change goes on a feature branch cut from `main` and reaches `main` through a PR (CI is required there). There is no `dev` branch since 2026-11-22: it only lagged behind `main` and needed manual syncing once required checks and the release workflow made it redundant. `main` stays releasable and is force-push protected on GitHub, so never plan on rewriting pushed history.
- **Maestro smoke flow first, then the checklist.** `npm run test:e2e` (`SMOKE_PASSWORD` from the developer; Metro on 8081; resets the local DB) drives `.maestro/smoke.yaml` — sign in, add an expense, record a payment, balances — on the booted simulator; you may run it yourself. It covers one path, so the manual checklist below still covers the rest. When a flow breaks after a UI change, update the selector (prefer a `testID` over visible text for inputs) rather than loosening the assertion.
- **Simulator UI tests: the developer taps, you write the checklist.** The simulator MCP tool's input is unreliable on this machine, and the developer prefers to drive the simulator. Give a numbered checklist in chat. Each step names the action and the **expected** result (e.g. "Net bakiye ₺1.500, Mert ₺0 grey"). Ask for screenshots only when a step fails. Verify the data side yourself (e.g. query the local DB to confirm a write landed locally, not in production).
- **Session handoff:** this repo is worked on by several agents and several chats. Before a session ends, anything learned that is not yet in the docs goes into `ROADMAP.md` (status, decisions), `docs/AGENTS.md` (rules, gotchas) or `docs/DEVELOPMENT_WORKFLOW.md` (procedures). A new chat starts from `ROADMAP.md` → Active Status → *Where we left off*.
- **One agent per checkout, and commit `ROADMAP.md` promptly.** On 2026-11-03 a whole ROADMAP section was lost because two agents (Claude and Antigravity) edited the same working tree at once: the last writer saved its stale copy over the other's edits, and the lost text had never been committed, so nothing could recover it. If two agents must run in parallel, give each its own git worktree/branch, so edits collide visibly at merge instead of silently. Only one agent edits `ROADMAP.md` at a time; the others put proposed roadmap changes in their final report. Commit roadmap edits soon after making them, because a committed version can always be recovered with `git log -p ROADMAP.md`.
- **Outward-facing check at every Sprint close.** After the changelog, ask two questions of what the Sprint changed and report the answer in one short list, even when it is "nothing to update":
  - *Does a user see it?* → **privacy policy** first (`website/privacy.html`; it and the App Store privacy labels must match what the app actually collects or sends — legal, never deferred), then the App Store description (`docs/store-assets/listing.md`, a copy of what is live) and "What's New" (`docs/RELEASE_NOTES.md`), then the SplitSnap site (`website/index.html`).
  - *Does it change the project's story?* → `README.md` (features, stack, testing and release) is the single source of truth for it. If it changed, say so in the report; anything outside this repo that describes SplitSnap is the developer's to update.
  - Update the files in this repo yourself. App Store Connect is the developer's: hand over ready-to-paste text.
- **Release notes are written as you go, in [`docs/RELEASE_NOTES.md`](./RELEASE_NOTES.md).** A PR that changes something users can see or feel adds one TR + EN line under *Unreleased* in that same PR (style: *Release Notes Guidelines* below). On release day, check *Unreleased* against `git log <last release tag>..main` (the Release run summary lists those commits), then archive it under the shipped version and build. Notes cover the change since the last version on the App Store, not since the last TestFlight build.
- **Changelog timing:** write `docs/changelog/sprint_NN_*.md` only when that Sprint **closes** (see `ROADMAP.md` *How This Document Works*). Mid-sprint completed work stays as a `[Done · date]` bullet inside the Sprint block (or Active Status); do not open a changelog file early.
- **ROADMAP language & routing:** `ROADMAP.md` is English. New items follow the three-question router at the top of that file (blocker → current Sprint; dependency → linked Sprint; independent → Continuous Lane / Backlog). Emoji and `[High]/[Medium]/[Low]` are tags, not folders.
- **Money from the DB vs money from the keyboard:** Postgres `numeric` arrives as a JSON string — always go through `parseNumeric` in [`src/utils/numeric.ts`](../src/utils/numeric.ts) before arithmetic. User-typed amounts use `parseAmount` / `MONEY_EPSILON` (`0.01`) in [`src/utils/validation.ts`](../src/utils/validation.ts). The client epsilon **must not** be looser than the server (`validate_expense_allocations`); a looser client turns a form error into an opaque RPC failure.
- **Releases go through `.github/workflows/release.yml`** (Actions → Release → Run workflow on `main`): CI, staging reset, EAS simulator build, Maestro against staging, then EAS production build + TestFlight. Do not suggest a local `eas build --profile production` unless the workflow itself is broken. Staging (`splitsnap-staging`) is for that workflow only: never point the app at it in development and never run `scripts/staging-reset.sh` against anything else (it refuses production by ref and by name).
- **Every production build passes the full pre-release test gate first** (developer's standing rule since 2026-11-22), not only builds that follow a dependency change. A green build is not evidence: it catches compile/link errors, not runtime crashes. Gate steps: `docs/APP-STORE.md` → *Yayın öncesi test kapısı*. Before suggesting `eas build --profile production`, confirm each step passed in this session or say which one did not.
- **Smoke / multi-user testing:** run against the **local** stack. `supabase db reset` seeds Deniz, Mert and Sude (password `localdev123`, local only) and Test grubu. Testing on production is now the exception: only when a hosted-only behaviour is the thing under test, only with the screenshot accounts in Test grubu, and with the records removed afterwards. Never touch real user groups. Old-client behaviour is verified in SQL (call the RPCs the way an old build does), not with an App Store build on the phone.
- **Test accounts and the test group:** accounts are `<name>@borak.dev` (`deniz@`, `mert@`, `sude@`, …); the password is **never** written into the repo — ask the developer. Write tests in **Test grubu** (owner Deniz; members Deniz, Mert, Sude). It exists for this, and records added there are cleaned up afterwards. Leave real-looking groups (Bodrum, Ev Arkadaşları, Ofis Öğle Yemeği) read-only. Two-simulator procedure: `DEVELOPMENT_WORKFLOW.md` §4.
- **Reviewing another agent's work:** the developer hands work to other agents and asks you to check it. Start from `git status` and `git diff HEAD`, run `npm run check`, run the SQL suites when `supabase/` changed (`supabase/README.md`), and compare against `ROADMAP.md` Active Status → *Where we left off*. Report what you could not verify separately from what you did.
- **Local Supabase is the day-to-day backend** and the place every migration fails first. `supabase db reset` replays all migrations plus `supabase/seed.sql`. Check the SQL suites with `npm run test:db` (exits non-zero on any FAIL/ERROR; raw `psql` on a suite always exits 0, so never trust that alone).
- **Production is our own server (since 2026-12-24), not the Supabase platform.** Migrations: `scripts/self-host/migrate.sh`, `--push` only with the developer's go-ahead. Functions and mail templates: `scripts/self-host/deploy-backend.sh`. Auth settings: `supabase/docker-compose.splitsnap.yml` in the infrastructure repo. A bare `supabase … --remote`, the Supabase Dashboard and `supabase functions deploy` reach the old read-only project or staging, never production. Server details stay out of this public repo; they are in BORAKDEV `docs/07` §2.6 and `docs/14` §16.
- **Running on iOS:** one toolchain — stable Xcode 27 (iOS 27 SDK) builds for the simulators and the iOS 27 phone alike, and the project's line is iOS 27 (no iOS 26 targets). The default is `npm run ios:pick` (terminal list of every simulator plus the phone); `ios:27` boots the Pro Max screenshot simulator first via [`scripts/run-ios-simulator.sh`](../scripts/run-ios-simulator.sh). The dev build shares the App Store bundle ID, so picking the phone replaces the store install — never during a dual-client pass (see `DEVELOPMENT_WORKFLOW.md` §4).

## Environment Variables

- `EXPO_PUBLIC_SUPABASE_URL` — Supabase project URL (Data API).
- `EXPO_PUBLIC_SUPABASE_KEY` — Supabase **publishable** key (or legacy anon key); same role as in [Supabase + Expo docs](https://supabase.com/docs/guides/getting-started/tutorials/with-expo-react-native).
- Do **not** put the database **direct connection string** in the app.
- `OPENAI_API_KEY` — **server-side secret only** (entered with `set-secrets.sh` on the self-hosted server; locally `supabase/functions/.env`). Used exclusively by the `parse-receipt` Edge Function. Must **never** appear in `.env`, `EXPO_PUBLIC_*`, or be committed to git.
- `OPENAI_RECEIPT_MODEL` / `OPENAI_RECEIPT_REASONING_EFFORT` — optional server settings for `parse-receipt`; defaults `gpt-6-luna` / `none`. Change or roll back the model on the server (`supabase/.env.functions` in the infrastructure repo's checkout, then `docker compose up -d`), no code change. A non-reasoning model (e.g. `gpt-4o-mini`, shut down by OpenAI on 2027-01-14) needs `OPENAI_RECEIPT_REASONING_EFFORT=omit`.

## Tech Stack

| Layer | Package | Purpose |
|-------|---------|---------|
| Framework | Expo SDK 58 | React Native 0.88, TypeScript built-in |
| Navigation | Expo Router | File-based routing under **`src/app/`** |
| Backend | @supabase/supabase-js | Auth, PostgreSQL, Storage |
| Auth session storage | expo-secure-store + MMKV + @noble/ciphers | Hardened auth adapter (`src/lib/auth-storage.ts`): 256-bit key in Keychain (`AFTER_FIRST_UNLOCK`), AES-256-GCM ciphertext in MMKV; auto-migrates legacy AsyncStorage sessions |
| State Management | Zustand | Client state; store’lar **`src/stores/`** altında (ör. [`split-data-store.ts`](../src/stores/split-data-store.ts)); yeni özellikler için aynı düzeni izle |
| Local Storage | react-native-mmkv + react-native-nitro-modules | Fast key-value; Zustand persist backend |
| Secure Storage | expo-secure-store | Keychain; holds the key of the auth session storage above |
| OCR (Week 8) | expo-text-extractor + Supabase Edge Function `parse-receipt` | On-device Apple Vision → raw text; Edge Function → gpt-6-luna → structured JSON (`merchantName`, `date`, `total`, `currency`). Local regex fallback when offline. `expo-doc-vision` does not exist — ignore any reference to it. |
| Image resize | expo-image-manipulator (installed) | Resize receipt images before upload (~1600px, jpeg q0.7) |
| Image Picker | expo-image-picker | Receipt photo capture/selection |
| UI system | tamagui + @tamagui/babel-plugin | `TamaguiProvider`, themes/tokens in [`tamagui.config.ts`](../tamagui.config.ts); **Sheet** for bottom modals; **Inter** via `expo-font` in root layout. Root `package.json` must list **`@tamagui/portal`** (same version as `tamagui`) + **`overrides`** so npm hoists a **single** `@tamagui/portal` — otherwise `Sheet` modal resolves a nested copy and **`PortalDispatchContext` is null** at runtime. **Do not** add a second `PortalProvider` in `_layout` (duplicate `shouldAddRootHost` breaks portals). |
| Icons | lucide-react-native + react-native-svg | Import icons from **`@/lib/icons`** (not from the barrel). Metro resolver in `metro.config.js` maps `lucide-react-native/icons/<name>` → individual ESM file; only used icons are bundled (~19 vs 1700). String `color` avoids Tamagui Variable → SVG warnings. |

## Validation Before Finishing

- **`npm run check`** — preferred: runs `typecheck` + `lint` in one step (same as `npm run typecheck` then `npm run lint`)
- `npm run typecheck` — `tsc --noEmit`
- `npm run lint` / `npm run lint:fix` — ESLint via Expo (`lint:fix` applies safe auto-fixes)
- **`npm test`** — Jest unit tests (`src/**/*.test.ts`, `jest-expo` preset); import `describe`/`it`/`expect` from `@jest/globals`. Money logic changes need a test that fails before the fix and passes after.
- **`npm run test:db`** — SQL suites against the local stack (`supabase start` first); required when `supabase/` changed.
- **`npm run test:e2e`** — Maestro smoke flow on the simulator (local only; setup in `DEVELOPMENT_WORKFLOW.md` §4 → *Maestro*).
- **CI** (`.github/workflows/ci.yml`) runs `expo install --check`, `check`, `npm test` and `test:db` on every PR, Renovate's included. Both jobs are **required status checks** on `main` (since 2026-11-22, admins included, branch must be up to date with `main`), so a red or stale PR cannot be merged.
- `npx expo-doctor` — after any dependency, SDK or config-plugin change (20/20 checks on SDK 58); together with `npx expo install --check` it is the gate for Expo-pinned packages
- `npx expo run:ios` — app must launch without crashes in iOS Simulator
- Supabase RLS (Row Level Security) policies must be reviewed after every table change

## Repo Conventions

**Target layout** — create these paths as you implement; not every folder exists in a fresh clone.

- **Expo Router** root: **`src/app/`** (not repo-root `app/`). Each route file maps to a URL segment.
  - Example targets: `src/app/(auth)/login.tsx`, `src/app/(auth)/register.tsx`
  - Signed-in shell: `src/app/(app)/` (tabs + stack under one layout); auth: `src/app/(auth)/`
  - Root layout: `src/app/_layout.tsx` — wraps the tree with **TamaguiProvider** + **Theme** (system light/dark) and loads **Inter** fonts before hiding the splash screen.
- Reusable UI: `src/components/` — shared primitives under `ui/`; `useTheme()` in [`src/hooks/use-theme.ts`](../src/hooks/use-theme.ts) reads Tamagui theme values (with fallbacks to [`src/theme/tokens.ts`](../src/theme/tokens.ts)).
- Babel: root [`babel.config.js`](../babel.config.js) must keep **`react-native-reanimated/plugin` last** and include `@tamagui/babel-plugin` pointing at `tamagui.config.ts`.
- Supabase API calls: wrap in `src/services/` — screens must not import the raw client for data access (groups: [`groups-supabase.ts`](../src/services/groups-supabase.ts), sync: [`groups-sync.ts`](../src/services/groups-sync.ts))
- Types: `src/types/`
- Zustand stores: `src/stores/` (ör. `split-data-store.ts`); yeni slice’lar burada
- **Localization:** Şu an UI string’leri **Türkçe** sabit; **en / tr** i18n planı `docs/PROGRESS.md` backlog’unda — yeni ekranlarda çeviri katmanı yoksa Türkçe ile devam et veya i18n eklendiğinde anahtarları ortak sözlüğe taşı
- **Türkçe başlık yazım kuralı:** Ekran başlıkları, section başlıkları ve kart başlıkları (`sectionTitle`, `cardTitle`, `topTitle`, `section` stillerindeki `Text` bileşenleri) **Her Kelimenin İlk Harfi Büyük** olarak yazılır — örn. "Üye Bakiyeleri", "Bakiye Dökümünüz", "Önerilen Ödemeler". İstisna: `profile.tsx` ALL CAPS settings stili (`HESAP`, `UYGULAMA`, `GÜVENLİK`) kasıtlıdır, dokunma.
- **Zustand + React 19:** `useSyncExternalStore` requires stable snapshots. Do **not** use `useSplitDataStore((s) => ({ ... }))` or selectors that call `getMembers` / `getExpenses` / `getShares` (they `.filter()` → new array every read → infinite loop / “getSnapshot should be cached”). Use root slices + `useMemo`, or [`useGroupAggregates`](../src/hooks/use-group-aggregates.ts) and [`useExpenseShares`](../src/hooks/use-expense-shares.ts). For multi-field objects with stable inner refs, `useShallow` from `zustand/react/shallow` is also valid.
- Utils: `src/utils/`
- Supabase client factory: `src/lib/supabase.ts` (read env from `process.env.EXPO_PUBLIC_*`)
- Commit messages: Turkish or English, but consistent across the repo

## Important Locations

- `ROADMAP.md` — Post-release backlog and active development (English). The primary document for tracking work. Organised as **dependency-ordered Sprints** (`#5, #6 …`), **not** by category: an item's 🔐/🚀/🎨/🐛/🧹 emoji and its `[High]/[Medium]/[Low]` prefix are **tags, not its location**. New items are routed by the *How This Document Works* section at the top of the file (blocker → current Sprint; has a dependency → the Sprint it links to; independent → the Continuous Lane or Backlog), and each item ends with a `needs: … · blocks: …` metadata line. When a Sprint ships, move its log to `docs/changelog/sprint_NN_*.md` and leave a one-line summary under `## Recent Updates & Changelog`. **CRITICAL: Agents must unconditionally keep this document and session walkthroughs up-to-date after completing tasks.**
- **Archive repo (read-only):** [https://github.com/brckfrc/splitsnap-archive](https://github.com/brckfrc/splitsnap-archive) — moved out of this repo on 2026-12-01: the original Figma-generated Vite/React reference UI and its screenshots (`figma_template/`, `figma_screenshots/`, with their history), and the school project (`school/`: introduction and final reports, course-era ROADMAP and PROGRESS; `roadmap-screenshots/`). The production design system lives in `src/theme/tokens.ts`.
- `docs/DATABASE.md` — PostgreSQL / Supabase ER diyagramı, tablolar, RLS stratejisi ve backend planı (tek kaynak)
- `docs/OPTIMIZATION-PROMPT.md` — optimization audit prompt
- `docs/SECURITY-PROMPT.md` — security audit prompt

## Archive Rules

- The school project and the Figma prototype live in the archived [splitsnap-archive](https://github.com/brckfrc/splitsnap-archive) repo, which is read-only on GitHub. Nothing in it is updated; link to it instead of copying files back.

## Change Safety Rules

- Supabase schema: backward-compatible changes; analyze before drop/rename
- Debt/credit logic (`SettlementSummary`): preserve test scenarios when changing
- Navigation: verify all routes after structural changes
- Auth: do not break session flow when changing storage or client setup

## Known Gotchas

- **Tamagui portals / Sheet:** `TamaguiProvider` already wraps `PortalProvider` (`shouldAddRootHost`). If Metro still throws `PortalDispatchContext cannot be null`, the usual cause is **two physical copies** of `@tamagui/portal` under `node_modules` (e.g. nested under `@tamagui/sheet`). Fix: direct dep + `overrides` in [`package.json`](../package.json) so only **one** `@tamagui/portal` exists at the repo root. Never add a **second** `PortalProvider` in `_layout`. For **Lucide** / native SVG, `useTheme()` must resolve Tamagui variables to strings — [`use-theme.ts`](../src/hooks/use-theme.ts) uses `getVariableValue` so `color={t.primary}` is never an object.
- **Expo Go** does not load this project reliably — **MMKV / Nitro** need a **development build**. Use `npm run ios` or `npx expo run:ios`.
- **After an Xcode upgrade (or a temporary beta toolchain):** every build shares one DerivedData directory (keyed by workspace path, not Xcode version), so a compiler change can produce Swift/module mismatch errors unrelated to your code — clear with `rm -rf ~/Library/Developer/Xcode/DerivedData/SplitSnap-*`, then `npx expo prebuild --clean --platform ios` (always pass the flag: without it Expo also generates `android/` and adds `android.package` to the tracked `app.json`). A beta phone is a one-off `DEVELOPER_DIR=… npm run ios:pick`, not a permanent script. Details: [`DEVELOPMENT_WORKFLOW.md`](./DEVELOPMENT_WORKFLOW.md) §4.
- **Node comes from `.nvmrc` and nowhere else:** Xcode script phases read `NODE_BINARY` from `ios/.xcode.env.local`, which [`plugins/withXcodeEnvNvm.js`](../plugins/withXcodeEnvNvm.js) regenerates on every prebuild and resolves through nvm. Never hardcode a Node path there — absolute paths break on the next Homebrew or nvm update, and the build then fails with `node: No such file or directory` plus misleading `Internal inconsistency error` cascades. `npm install` also hard-fails outside the pin (`engine-strict` in [`.npmrc`](../.npmrc)), so run `nvm use` first.
- **Storage roles:** `src/lib/auth-storage.ts` = encrypted Supabase auth session (key in `expo-secure-store` Keychain, ciphertext in MMKV; legacy AsyncStorage sessions migrate once and are removed). MMKV = app/Zustand persistence and reinstall marker. Do not store unencrypted sessions in AsyncStorage.
- **OCR package:** `expo-text-extractor` (installed, Week 8). Earlier notes mention `expo-doc-vision` — that package does not exist; ignore any reference to it.
- Path aliases in `tsconfig.json` must stay in sync with Metro if you add them.
- Receipt uploads: validate size/format before Storage.
- Equal-split math: watch currency rounding; equal-split must not emit zero-amount shares (server rejects `share <= 0`).
- **Homebrew Node paths rot.** Never put `/opt/homebrew/Cellar/node/...` in `ios/.xcode.env.local` — that was the 2026-07-31 build break. Always regenerate via the nvm plugin.
- **`expo run:ios --device` + shut-down simulator:** on Xcode 26.6 the build succeeded and the install failed with CoreDeviceError 1001, because Expo installs anything `devicectl` lists through `devicectl`. Xcode 27's `devicectl` lists only booted simulators, so `ios:pick` should now boot a shut-down one itself — unconfirmed; if 1001 returns, open the simulator first. `ios:27` always boots first. The `Unexpected devicectl JSON version output` warning is cosmetic (Xcode 27 emits `jsonVersion` 5; `@expo/cli` 57 knows 2 and 3).
- **Deleted-account PII:** GoTrue merges metadata, so `user_metadata: {}` does not clear the name; and clearing metadata does not reach `auth.identities`, which keeps the name, e-mail, photo URL and provider ID from sign-up or from Apple/Google. `delete-account` nulls the fields **and** ends with a soft delete (`deleteUser(id, true)`, 2026-12-25). Check a deletion in both tables, not only in `profiles`.
- **UIScene life cycle on iOS 27:** an app built with the iOS 27.1+ SDK without the scene life cycle **crashes at launch** (`_UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption`). On SDK 57 that needed `expo-build-properties` → `ios.enableSceneSupport: true`. From SDK 58 the prebuild template generates `SceneDelegate.swift` itself, and the flag and package were removed. After any prebuild, check that `ios/SplitSnap/SceneDelegate.swift` exists and that `Info.plist` has `UIApplicationSceneManifest`.
- **CoreSimulator hangs (seen after the macOS 27.2 update):** `xcrun simctl` calls can block for minutes, and the iOS Simulator MCP tool can crash or report "input connection is still starting up". Wrap every `simctl` call in `timeout`. If several hang, `killall -9 com.apple.CoreSimulator.CoreSimulatorService` restarts the service, but it also kills running `expo run:ios`/Metro, so restart Metro on its own (`DEVELOPMENT_WORKFLOW.md` §4). When the tool cannot tap, the developer taps and you verify with `xcrun simctl io <udid> screenshot` (shrink it with `sips -Z 700` to save tokens).
- **Reinstall the `.app` on every simulator after each rebuild.** `expo run:ios` installs only on its target, so a second simulator keeps the old binary. On 2026-10-27 that left the pre-UIScene build on simulator B, and it crashed at launch while A was fine.
- **Start Metro with `--clear` after an SDK upgrade or any `npm ci` that changed packages.** On 2026-11-03, right after the SDK 58 upgrade, the app opened to a red screen saying "Unable to resolve module ./errors/ExpoErrorManager from node_modules/expo/build/Expo.js". The file was on disk and matched the npm tarball, but Metro's cached file map predated the upgrade. Fix: `rm -rf node_modules/.cache && npx expo start --dev-client --clear`, then reopen the app.
- **Shells without a UTF-8 locale break CocoaPods** (`Encoding::CompatibilityError` while reporting the real error). Export `LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8` before `pod install`, `prebuild` or `expo run:ios` in agent shells.
- **A macOS update can invalidate DerivedData even when Xcode stays the same.** After 27.0.1 → 27.2, 527 of ~640 files recompiled (~25 min). Budget for it, and do not start a local build just before leaving the machine.
- **Renovate PR triage:** *lock-file maintenance* PRs are normally safe. After merging one, run `npm ci`, then `npx expo prebuild --clean --platform ios` if native packages moved. *Non-major updates* PRs (#15, #18, #26) bump packages the Expo SDK pins (`react-native`, `react`, reanimated, …) into a set no SDK ships, so close them and let the SDK upgrade move those packages. Do the alignment yourself on a branch instead: `npx expo install expo@<latest 58.x>` then `npx expo install --fix`, and bump the packages the SDK does not pin (supabase-js, zustand, tamagui as one group with its `overrides` entry) within their major, skipping releases younger than Renovate's stability window. Since 2026-11-30 `expo`, `expo-*`, `@expo/*` and `jest-expo` arrive as one *expo sdk* PR (minor and patch, not auto-merged): when Expo shipped 58.1.0 the `expo` minor and its companions' patches came in separate PRs and each failed the pin check (#45–#47). `expo install --check` compares against Expo's current list for the SDK, so a new Expo release can turn `main` and every open PR red with no change in the repo; the fix is the alignment below on its own PR (PR #48). The gate is `npx expo install --check` plus `tsc`, run in a separate worktree so the developer's working tree is untouched. **Release freeze:** between a finished test pass and the submitted production build, merge no dependency PR, lock-file maintenance included, so the build ships exactly what was tested.
- **Reasoning models reject `max_tokens`.** `gpt-6-luna` answers `400 unsupported_parameter` to `max_tokens` (seen 2026-11-11), so `parse-receipt` sends `max_completion_tokens`. A model swap that only changes the name can turn every scan into a silent fallback to the local heuristic, because the client hides the 502. Replay the function's request against the new model before deploying.
- **Auth email templates cannot link to `splitsnap://`.** GoTrue renders templates with Go `html/template`, which rewrites a custom-scheme `href` to `#ZgotmplZ`. The recovery button therefore always uses the universal link (`PASSWORD_RESET_REDIRECT_URL` in `src/services/auth.ts`), dev builds included. Also: right after `supabase start`, the auth container serves the **default** templates for about a second before it loads ours, so a reset requested immediately gets the English default mail. Wait a moment and request again.
- **Password recovery signs the user in.** `verifyOtp({ type: 'recovery' })` returns a full session. `src/stores/pending-recovery-store.ts` (MMKV, user id) marks it until a new password is saved, and `(app)/_layout.tsx` redirects to `/reset-password` while it is set. The auth context clears it whenever the session ends.
- **`supabase db dump … -f -` writes a file literally named `-`** into the repo root. Always pass a real path in the scratchpad.
- **Supabase CLI = Homebrew `supabase`, never `npx supabase`.** `npx` silently runs a second, newer npm copy (3.0.0 next to brew 2.122.0 on 2026-11-03). Details: `DEVELOPMENT_WORKFLOW.md` §4 → *Supabase CLI*.
- **Grants in new migrations.** Supabase stopped auto-granting new `public` tables on 2026-10-30, and the local stack mirrors that via `api.auto_expose_new_tables = false`.
  - Every `CREATE TABLE` in `public` must `GRANT` `authenticated` exactly the operations its RLS policies allow, in the same file. Never grant `anon`.
  - Every new function gets `revoke all … from public`, plus an explicit `grant execute … to authenticated` when the client calls it.
  - `service_role` is covered automatically by the default privileges in `20261103120000_codify_service_role_grants.sql`.
  - A migration that forgets the `authenticated` grant fails locally with `42501 permission denied`. That is the intended early warning.
- **EAS Update & `eas-cli` 27.x gotchas (found 2026-12-14):**
  - `eas update:configure -p ios` duplicates `ios.associatedDomains` and `ios.privacyManifests.NSPrivacyAccessedAPITypes` arrays in `app.json`, writes `runtimeVersion` under `ios` as `appVersion`, adds `"android": {}`, and adds channels to `development`/`preview` in `eas.json`. Always inspect `git diff app.json eas.json` after running it.
  - `eas fingerprint:generate --json`, `eas fingerprint:compare --json`, and `eas update --json` with `--environment` print an `Environment variables with visibility ...` banner to **stdout** before the JSON payload, which breaks raw `jq`. Strip preamble lines (`sed -n '/^[{[]/,$p'`) before `jq`, or use `npx expo-updates fingerprint:generate --platform ios` (pure JSON, same hash).
  - `eas fingerprint:compare --build-id <id> --environment production --non-interactive` exits `0` even when fingerprints differ — compare the hashes directly for CI gates and use `fingerprint:compare` only to print the human-readable diff.
  - `Updates.updateId` on iOS is the platform-specific update `id` (`eas update --json` → `.[0].id`), not the update `group` (`eas update:rollback <GROUPID>` takes the group id).
  - Never `eas update:republish` an `e2e` update to `production`: it embeds staging's `EXPO_PUBLIC_*` values. Always publish twice from the same commit (`--environment preview` → `e2e`, `--environment production` → `production`).
  - `expo-updates` + `expo-dev-client` on SDK 58 need no extra plugin or config beyond `runtimeVersion` and `updates.url` (verified with `expo-doctor` 20/20 and `prebuild --clean`).

## Release Notes Guidelines (What's New)

- **Tone & Style:** Keep release notes concise, user-benefit focused, and strictly non-technical. Avoid jargon such as library names (e.g. Tamagui, Supabase), SDK versions (e.g. SDK 57), or specific code references (e.g. hooks, state). Emojis should be omitted.
- **Structure (All headers are optional):**
  ```text
  Features:
  • [Description of a brand-new user-facing feature]

  Improvements:
  • [Description of user-facing performance or UI benefit]

  Bug Fixes:
  • [Description of fixed behavior and its user impact]
  ```
- **Current Templates:**
  - **Turkish (Current primary app language):**
    ```text
    Yenilikler:
    • Yeni logo tasarımı ile giriş ve kayıt ekranlarındaki görsel kimlik güncellendi.

    İyileştirmeler:
    • Daha akıcı ve hızlı bir uygulama deneyimi için altyapı ve performans optimizasyonları yapıldı.

    Hata Düzeltmeleri:
    • Harcama ve grup detaylarının anlık olarak senkronize edilmesini engelleyen bir bağlantı sorunu giderildi.
    ```
  - **English (Future language support):**
    ```text
    Features:
    • Updated visual identity on login and registration screens with the new logo design.

    Improvements:
    • Performance improvements and code optimization for a smoother, faster app experience.

    Bug Fixes:
    • Fixed an issue where group details and expenses occasionally failed to synchronize in real-time.
    ```

## Project Layout (from README)


- **Routes / screens:** [`src/app/`](../src/app/) — Expo Router (file-based routing)
- **UI components:** [`src/components/`](../src/components/)
- **Design reference and school project (archived):** [splitsnap-archive](https://github.com/brckfrc/splitsnap-archive)
- **Supabase client:** [`src/lib/supabase.ts`](../src/lib/supabase.ts)
- **Supabase SQL:** [`supabase/migrations/`](../supabase/migrations/)
- **Docs:** [`docs/`](./)

## Available Scripts

| Command | Description |
|--------|-------------|
| `npm start` | Start Metro (use with dev build on simulator/device) |
| `npm run ios:pick` | **Default.** Terminal list of every simulator plus the connected iPhone; builds for the one you pick (stable Xcode 27) |
| `npm run ios:27` | iOS 27.3 **Pro Max** simulator (screenshot geometry) — boots via `scripts/run-ios-simulator.sh`, then Expo |
| `npm run ios` | Default simulator, no list (`simctl` path — boots it itself) |
| `npm run check` | **Typecheck + lint** — run before finishing work / before the developer commits |
| `npm test` | Jest unit tests (money logic, parsers) |
| `npm run test:db` | SQL suites against the local Supabase stack; non-zero exit on any FAIL |
| `npm run test:e2e` | Maestro smoke flow on the booted simulator (`SMOKE_PASSWORD=… npm run test:e2e`; resets the local DB) |
| `npm run typecheck` | `tsc --noEmit` (strict TS) |
| `npm run lint` | ESLint via Expo |
| `npm run lint:fix` | ESLint with auto-fix |
| `npm run reset-project` | Template helper — moves starter to `app-example` |
