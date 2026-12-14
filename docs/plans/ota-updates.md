# Plan: OTA updates (`expo-updates` + an OTA path in the Release workflow)

Status: planned 2026-12-14, not started. ROADMAP item: Sprint #7 → *OTA updates*.
Ships in the 1.4.0 build together with onboarding; the first production OTA can go out only once
1.4.0 (the first build that contains `expo-updates`) is live.

## Why

JS-only fixes reach users without a build and without an App Store review (minutes instead of one
to two days). The monthly build quota is not the reason: 15 iOS builds a month is enough.

EAS Update Free plan: 1,000 monthly active users (a user who downloads at least one update in the
month), 100 GiB bandwidth, no overage charge (a paid plan is suggested instead).

What can go out as an OTA: JS and assets. What still needs a build: Expo SDK or native package
changes, `app.json` native config (permissions, associated domains, plugins), the splash screen.

## Decisions (developer, 2026-12-14)

- Updates apply **silently on the next launch** (Expo's default: downloaded in the background on
  launch, used from the next launch; no launch delay).
- A **version label** at the bottom of Ayarlar and, small and faint, on the login screen:
  `sürüm 1.4.0 (21) · güncelleme a1b2c3` (embedded bundle: no update part). Support reads it;
  Maestro asserts it while signed out.
- **The developer chooses build or OTA** when starting the Release workflow; CI only guards the
  choice (fingerprint gate below).
- Phase A and phase B land in **one PR**, before 1.4.0.

## Phase A: in the app (1.4.0 build)

1. `npx expo install expo-updates`, then `eas update:configure` (adds `updates.url` to `app.json`).
2. `runtimeVersion: { "policy": "fingerprint" }` in `app.json`: a native change gives a new
   runtime version, so an update never reaches a binary it does not fit.
3. Channels in `eas.json`: `production` profile → `production`; `e2e` profile → `e2e`.
   `development` and `preview` get none (the dev client loads from Metro).
4. Version label component (`expo-application` or `expo-constants` for version/build,
   `expo-updates` `Updates.updateId` / `isEmbeddedLaunch` for the update part).
5. Privacy policy (`website/privacy.html`): Expo's update server sees the device's IP address
   and platform when the app checks for an update on launch. Deploy the site.
6. Run `npx expo-doctor` and `npx expo install --check`; prebuild with `--clean`; check the dev
   client still loads from Metro.

## Phase B: the OTA path in `.github/workflows/release.yml`

New input `mode: build | ota` (default `build`; `build` behaves exactly as today). Same
`concurrency: release` group, so a release and an OTA never overlap.

OTA chain, each step needing the previous ones green:

1. **CI** (`ci.yml`, as today).
2. **Fingerprint gate.** Compare HEAD's fingerprint with the live production build's runtime
   version (`eas fingerprint:compare`, or `npx expo-updates fingerprint:generate` against the
   build's `runtimeVersion`). Different → stop with "this change needs a build; run mode=build".
   Without the gate a mismatched update is published, delivered to nobody, and looks shipped.
3. **Staging reset** (`scripts/staging-reset.sh`, as today): migrations and seed from scratch, so
   Maestro always runs against the current schema.
4. **An e2e build with the same fingerprint.** In OTA mode the reuse rule is "native unchanged"
   (same runtime version), not "app files unchanged": an OTA exists because JS changed, so the
   file rule would spend a simulator build on every OTA. No matching build → build one (the only
   case where an OTA costs a build).
5. **Publish the test update:** `eas update --channel e2e --environment preview --message "<sha>"`.
   Record the update group id.
6. **Maestro:** launch, wait for the update to download, stop and relaunch, assert the version label
   shows the published update id (the old JS embedded in the reused build can never pass), then
   run `.maestro/smoke.yaml` as today.
7. **Pending-migration guard:** stop if a migration in `supabase/migrations/` is not applied on
   production yet (`supabase migration list` against the production ref). The developer pushes it
   with `--remote` first, as for a build release.
8. **Publish to users:** `eas update --channel production --environment production --message "<sha>"`.
9. **Tag** the commit `v<version>-ota.<n>` and list the commits since the last release tag in the
   run summary (the release-notes checklist).

**Never republish the tested update to production** (`eas update:republish`, Expo's usual
"promote the exact tested update" advice). An update carries its environment's `EXPO_PUBLIC_*`
values, so the tested one points at staging: users would sign in to the staging database. Publish
twice from the same commit instead: `preview` environment for the test, `production` for users.
This is the same model as today's e2e build versus production build.

## Docs to write with it

- `docs/APP-STORE.md`: when to choose OTA vs build, how to run it, rollback
  (`eas update:rollback` on the `production` channel, or republish the previous production group).
- `docs/RELEASE_NOTES.md`: an "OTA" section under the version (App Store's "What's New" never shows
  OTA changes).
- `docs/DEVELOPMENT_WORKFLOW.md` §4: the e2e reuse rule in OTA mode, the channels.
- `docs/AGENTS.md`: gotchas found while building it.

## Open checks while implementing

- The exact `eas fingerprint:compare` flags in EAS CLI 27.x (pinned in the workflow).
- How long the e2e build takes to download the update on the CI simulator; the Maestro wait must
  cover it without a fixed sleep.
- Whether the dev client and `expo-updates` need any extra config on SDK 58.

Sources: [Runtime versions](https://docs.expo.dev/eas-update/runtime-versions/),
[OTA best practices](https://expo.dev/blog/5-ota-update-best-practices-every-mobile-team-should-know),
[Updates (SDK 58)](https://docs.expo.dev/versions/v58.0.0/sdk/updates/),
[EAS CLI](https://docs.expo.dev/eas/cli/), [Pricing](https://expo.dev/pricing),
[Plan limits](https://docs.expo.dev/billing/plans/).
