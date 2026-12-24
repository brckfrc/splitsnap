# Plan: onboarding and email verification

Status: implemented 2026-12-14 ; shipped in 1.4.0 build 24, submitted 2026-12-25, site and Auth settings live. ROADMAP item: Sprint #7 →
*Onboarding & verification flow*. Ships in the 1.4.0 build.

## Decisions (developer, 2026-12-14)

- **Email confirmation on in production, no access before confirming.** Existing accounts are
  unaffected (they were auto-confirmed while confirmation was off).
- **Confirmation by link + code**, the password-reset pattern.
- **Profile wizard steps:** display name (required, prefilled from sign-up or Apple/Google),
  theme (skippable), join or create a group (skippable). Default currency moves to the currency
  sprint (#11).
- Apple/Google first-time users go through the same wizard once social sign-in lands.
- **Existing-account cutoff (developer, 2026-12-14):** the wizard appears **only** when
  `user_metadata.onboarding_completed_at` is absent **and** auth `created_at` is strictly after a
  single date constant in code (`ONBOARDING_CUTOFF_ISO` in `src/utils/onboarding.ts`, set to the
  1.4.0 release date). Nothing is stored on the device, and nothing is written to existing users'
  metadata.

## App

1. After sign-up with no session: an "E-postanızı doğrulayın" screen showing the address, a code
   field (6 digits locally and in production since 2026-12-01) and "Tekrar Gönder" with the 60 s
   cooldown (`supabase.auth.resend({ type: 'signup' })`).
2. Signing in with an unconfirmed address (`email_not_confirmed`) routes to the same screen.
3. Universal link `https://splitsnap.borak.dev/verify-email?token_hash=…&type=email`: a route that
   verifies with `verifyOtp({ token_hash, type: 'email' })`, like `reset-password.tsx` (keyed by
   token, invalid/expired state). Reuse the reset components and error mapping.
4. Wizard after the first verified sign-in. "Done" lives in `user_metadata`
   (`onboarding_completed_at`), so no migration. Accounts created on or before
   `ONBOARDING_CUTOFF_ISO` skip the wizard without any device state or metadata write.
   Local/staging seed accounts (`supabase/seed.sql`) set `onboarding_completed_at` so Maestro and
   local dev runs land straight on `/groups`.
5. Register screen: the privacy-policy line under the CTA (separate ROADMAP item, same screen).
6. Tests: pure helpers (param parsing, error mapping) in Jest; the flow against Mailpit locally.

## Supabase and site

- `supabase/config.toml`: `enable_confirmations = true`, `[auth.email.template.confirmation]`
  with a Turkish `supabase/templates/confirmation.html` (formal "siz", link + `{{ .Token }}`),
  `/verify-email` in `additional_redirect_urls`.
- `website/.well-known/apple-app-site-association`: add `/verify-email`; a fallback page
  `website/verify-email.html`; deploy the site (`docs/APP-STORE.md` → Website).
- Hosted settings, done by the developer with values handed over: "Confirm email" on, the
  template pasted, `https://splitsnap.borak.dev/verify-email` in Redirect URLs.

## Open questions for implementation (resolved 2026-12-14)

- **Cutoff rule for existing accounts:** settled above — `shouldShowOnboarding` requires missing
  `onboarding_completed_at` AND `created_at > ONBOARDING_CUTOFF_ISO` (single code constant, no
  device flag, no write to existing accounts).
- **Signed-in but unconfirmed session:** with `enable_confirmations = true`, GoTrue returns
  `session: null` from `signUp` and rejects `signInWithPassword` with `email_not_confirmed`, so an
  unconfirmed email sign-up never receives a session. For an email change (`updateUser({ email })`),
  the user is already confirmed on their current address while `new_email` awaits confirmation (and
  SplitSnap does not expose email changes in-app). Verified locally against GoTrue + Mailpit.
