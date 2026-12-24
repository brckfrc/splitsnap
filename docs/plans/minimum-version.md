# Plan: "update required" screen (minimum supported version)

Status: designed on 2026-12-24, not built. Roadmap: Sprint #15. Reason: the backend move left 1.3.2 and older on a
read-only copy, and nothing in those versions can tell the user to update.

## How it is done in general

iOS has no switch for this: neither App Store Connect nor a system API makes a user update. Automatic updates are the
user's setting and arrive over days. So the app has to ask, at launch, "am I still supported?", and block itself when
the answer is no. Usual levels:

| Level | What the user sees | Use it for |
|---|---|---|
| Silent | nothing, an over-the-air update applies on the next start | JS-only fixes |
| Suggested | a banner that can be closed | a new store version worth having |
| Required | a full screen with one button to the App Store | old versions would lose data, or cannot reach the server |

The rule that makes it work: **the check has to be in the app before it is needed.** A version without it can never be
reached this way.

## Our design

**One small file on the website,** `https://splitsnap.borak.dev/app-config.json`:

```json
{ "ios": { "minBuild": 22, "latestBuild": 22 }, "maintenance": null }
```

- On the website, not on the API: it still answers when the API is down or moving, and changing it needs no app release.
- Compared with the **native build number** (`Constants.platform.ios.buildNumber`), not the version text: build
  numbers only go up, and an over-the-air update does not change them.
- Read at launch and when the app returns after more than 6 hours, with a 3 second limit. The last answer is kept on the
  device, so a blocked version stays blocked offline.
- **When in doubt, let the user in:** no answer and nothing stored, or a file that cannot be read, means no block. A
  broken file must never lock everyone out.
- `minBuild` above the installed build → full screen "Güncelleme gerekli", shown before sign-in, one button to
  `https://apps.apple.com/app/id6774394620`. The stored session stays, so the user is still signed in after updating.
- `latestBuild` above the installed build → a banner that can be closed, at most once per version.
- `maintenance` with a text → "Bakımdayız" with that text and a retry button. Meant for the next server move.

**Second lock on the server, optional.** The Supabase client can send the build number as a header on every request,
and our own gateway can answer 426 below a minimum. Only needed if an old version could damage data; the first version
can go without it.

## Rules for raising `minBuild`

1. Never above the build that is live in the App Store **for everyone**: not during review, not during a phased release.
   Otherwise users see a screen whose button offers nothing newer.
2. First `latestBuild`, a few days later `minBuild`, unless data is at risk.
3. Only for a store build. A JS-only change goes out over the air and needs no screen.

## Delivery

The screen is JS only, so it can reach 1.4.0 as an over-the-air update. Steps: a pure `isBuildSupported()` helper with
tests, the check and its store, the two screens in `src/app/_layout.tsx` above the auth routes, the JSON file with a
short cache time in `website/_headers`, `docs/APP-STORE.md` (raise `latestBuild` after each release). Test on the
simulator with a local file: supported, too old, unreadable, no network, maintenance.

## Versions that will never have it (1.3.2 and older)

They keep working read-only against the old hosted project and show the server's own error text when a save fails. That
text is ours to choose: after 1.4.0 is live, the hosted project can answer writes with "Bu sürüm artık desteklenmiyor.
App Store'dan SplitSnap'i güncelleyin." instead of `permission denied`. App Store automatic updates do the rest.
