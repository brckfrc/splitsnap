# Plan: social sign-in (Apple + Google)

Status: code done 2026-12-15 (awaiting Google Cloud OAuth clients, Apple Sign-In key + Supabase secrets, hosted Supabase Auth provider settings, EAS env vars, site privacy deploy, and the next native build). ROADMAP item: Sprint #7 → *Social & passwordless sign-in*.

> **Release mode:** adds native modules (`expo-apple-authentication`, `expo-crypto`, `@react-native-google-signin/google-signin`) and native config (`ios.usesAppleSignIn: true`, Google iOS URL scheme). Cannot ship via OTA (`mode=ota`); the next release must use `mode=build`.

## Decisions (developer, 2026-12-15)

- **Scope:** Apple + Google together. Passwordless email OTP is deferred to the Unified Auth Screen task later in Sprint #7.
- **UI placement:** shared `src/components/social-sign-in-buttons.tsx` mounted on both `(auth)/login.tsx` and `(auth)/register.tsx` (reused as-is by the upcoming Unified Auth Screen). Official `AppleAuthenticationButton` styled for light/dark theme, HIG order: Apple first, Google second.
- **Errors & cancellations:** user dismissal stays silent; errors map through `socialAuthErrorMessage` (reusing `passwordResetErrorMessage`) into a formal Turkish Toast.

## Technical design & verified findings

### 1. Apple (`expo-apple-authentication` + `expo-crypto`)
- `app.json` enables `ios.usesAppleSignIn: true` and adds `"expo-apple-authentication"` (adds `com.apple.developer.applesignin` entitlement and `CFBundleAllowMixedLocalizations`).
- Native flow generates a 256-bit random nonce, passes its SHA-256 hex digest to `AppleAuthentication.signInAsync`, and sends `{ provider: 'apple', token: identityToken, nonce: rawNonce }` to `supabase.auth.signInWithIdToken`.
- Verified against local GoTrue (`supabase/config.toml` → `[auth.external.apple]`): native `signInWithIdToken` only needs `client_id = "dev.borak.splitsnap"` (Bundle ID) with `skip_nonce_check = false`; no Services ID or OAuth secret is required for the native iOS flow. (If the hosted Supabase Dashboard form still asks for a secret to save, the `.p8` key created for account-deletion revocation can also satisfy it.)
- **First-time name capture:** Apple returns `credential.fullName` only on the first authorization and never includes it in the identity token. Immediately after `signInWithIdToken`, if `fullName` is non-empty and `user_metadata.full_name` is missing, the client writes both `supabase.auth.updateUser({ data: { full_name } })` and `profiles.display_name` (otherwise `handle_new_user` falls back to the email local-part, which is a random string under Hide My Email).
- **EAS capability sync:** with `ios.usesAppleSignIn: true` and managed credentials, EAS Build automatically enables the Sign in with Apple capability on the `dev.borak.splitsnap` App ID and refreshes the provisioning profile on the next build.

### 2. Google (`@react-native-google-signin/google-signin`, free tier)
- Config plugin wrapper `./plugins/withGoogleSignIn.js` derives `iosUrlScheme` (`com.googleusercontent.apps.<id>`) from `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` (or explicit `EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME`) at prebuild time so no client ID is committed in `app.json`.
- Runtime passes `iosClientId` and `webClientId` (`EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`) to `GoogleSignin.configure`, then sends `{ provider: 'google', token: idToken }` to `signInWithIdToken`.
- **Skip nonce check (required):** the free `@react-native-google-signin/google-signin` iOS wrapper does not accept a custom nonce to pair with Google's `GIDSignIn` SDK, while newer `GIDSignIn` embeds/manages nonces internally. Supabase's Google provider therefore needs `skip_nonce_check = true` (enabled in `supabase/config.toml` and in the hosted Dashboard).

### 3. Account linking & onboarding
- **Automatic identity linking:** GoTrue runs with automatic linking enabled for verified emails (`enable_manual_linking = false` does not disable automatic linking). Signing in with Google/Apple using the same verified email as an existing password account attaches the social identity to the existing `auth.users` row without creating a duplicate or altering `created_at`.
- **Apple Hide My Email:** `@privaterelay.appleid.com` is a distinct address and creates a separate account (accepted). If the user also withholds their name, Step 1 of onboarding opens blank instead of prefilling the relay prefix.
- **Onboarding routing:** new social accounts have `created_at > ONBOARDING_CUTOFF_ISO` and no `onboarding_completed_at`, so `shouldShowOnboarding` routes them to `(app)/onboarding.tsx` with their Apple/Google name prefilled. Pre-cutoff accounts that link a social provider keep their original `created_at` and skip the wizard.

### 4. Account deletion (App Store Guideline 5.1.1(v))
- **Apple:** Apple requires revoking the user's Sign in with Apple token via `POST https://appleid.apple.com/auth/revoke` (signed with an ES256 `.p8` JWT) and offers no client-side revoke API. Re-authenticating with Apple in Step 2 of `delete-account.tsx` yields a fresh single-use `authorizationCode` without storing long-lived Apple refresh tokens in the database. `supabase/functions/delete-account` signs the ES256 `client_secret` from Edge Function secrets (`APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`, optional `APPLE_CLIENT_ID`), exchanges the code at `/auth/token`, and revokes the resulting token at `/auth/revoke` before anonymizing/banning.
- **Google:** no server-side revocation is required because SplitSnap requests only authentication (`idToken`, no offline scopes or stored Google refresh token). On deletion, Google-only accounts re-authenticate via Google in Step 2, and the client performs best-effort `GoogleSignin.revokeAccess()` + `GoogleSignin.signOut()`.
- **Profile settings:** "Şifre Değiştir" is hidden for accounts without a password (`email`) identity.
