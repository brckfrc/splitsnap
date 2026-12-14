# Plan: onboarding and email verification

Status: planned 2026-12-14, not started; after OTA updates. ROADMAP item: Sprint #7 →
*Onboarding & verification flow*. Ships in the 1.4.0 build.

## Decisions (developer, 2026-12-14)

- **Email confirmation on in production, no access before confirming.** Existing accounts are
  unaffected (they were auto-confirmed while confirmation was off).
- **Confirmation by link + code**, the password-reset pattern.
- **Profile wizard steps:** display name (required, prefilled from sign-up or Apple/Google),
  theme (skippable), join or create a group (skippable). Default currency moves to the currency
  sprint (#11).
- Apple/Google first-time users go through the same wizard once social sign-in lands.

## App

1. After sign-up with no session: an "E-postanızı doğrulayın" screen showing the address, a code
   field (6 digits locally and in production since 2026-12-01) and "Tekrar Gönder" with the 60 s
   cooldown (`supabase.auth.resend({ type: 'signup' })`).
2. Signing in with an unconfirmed address (`email_not_confirmed`) routes to the same screen.
3. Universal link `https://splitsnap.borak.dev/verify-email?token_hash=…&type=email`: a route that
   verifies with `verifyOtp({ token_hash, type: 'email' })`, like `reset-password.tsx` (keyed by
   token, invalid/expired state). Reuse the reset components and error mapping.
4. Wizard after the first verified sign-in. "Done" lives in `user_metadata`
   (`onboarding_completed_at`), so no migration. Accounts created before the release never see it:
   decide the cutoff by `created_at` or set the flag on first launch for existing users.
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

## Open questions for implementation

- Cutoff rule for existing accounts (above).
- Whether a signed-in but unconfirmed session can exist at all with confirmation on (it should
  not for email sign-up; check Supabase's behaviour for email change).
