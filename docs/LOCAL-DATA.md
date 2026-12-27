# Local data: what the phone keeps, and whether it can be wrong

Review of 2026-12-25 (Sprint #9, *Check the local data for consistency*). Read from the code and tried with tests against a
fake server (`src/services/local-data.test.ts`, `src/services/read-all.test.ts`) and the local stack. Four bugs were found
and fixed with this review; the open points at the end are decisions, not bugs.

## What is stored

Everything is in one MMKV file (`Documents/mmkv`), apart from the encryption key of the session, which is in the Keychain.

| Key | Content | Belongs to | Cleared |
|---|---|---|---|
| `splitsnap-split-data` | groups, members, expenses, shares, payers, payments, whose they are | the account | sign-out, account switch |
| `auth_enc:v1:…` | the session, AES-256-GCM | the account | sign-out |
| pending invite, pending password reset | one code, one user id | the account | when used, sign-out (reset only) |
| `splitsnap-app-settings`, expense sort order | theme, sort order | the device | never |
| `splitsnap-app-config` | minimum and latest build | the device | never |
| `@splitsnap/emoji_map` | word → emoji, from everyone's use | nobody | overwritten at each start |

The file is not encrypted by us: iOS protects it (no other app can read it, and it is locked until the first unlock after a
restart), but it is part of the phone's backup. It holds names, titles and amounts, no e-mail addresses and no receipts.

## The questions

**Can a balance be computed from half-old, half-new data?**
Not by a failed or interrupted load. Expenses, shares, payers and payments of a load are written in one step, only after all
of them arrived; when one request fails, the previous data stays as a whole (tested). One narrow case is left: they are read
with separate requests, so an expense edited by someone else in that half second can arrive with its old amount and its new
shares. In an open group the live update reloads it a moment later; on the home screen it lasts until the next reload.

**A long list?**
It could, silently. The API returns at most 1000 rows per request and does not say that there were more. Shares hit that
first: 250 expenses in groups of four. From there on, the oldest ones would have been missing from every balance. The largest
account had 109 share rows on 2026-12-25. A second limit sits a little higher: the ids of all expenses went into one address,
and a server refuses a very long one, so nothing would have loaded any more (production answers at 440 ids and not at 1000;
the local stack already refuses 402). **Fixed:** lists are read page by page, with at most 100 ids per request
(`src/services/read-all.ts`).

**Sign-out and account switch?**
The data is removed. But a load still running at that moment wrote its result afterwards: the signed-out account's groups were
back on the phone, and if someone else signed in quickly, in their lists until the next reload. **Fixed:** a load checks
that the session it started for is still there (`sameSession()`). A direct switch without a sign-out also kept the previous
account's payments. **Fixed.**

**A deleted group, or the last one?**
It disappears with the next group list, with its expenses. Only when it was the last group did its expenses stay in the file,
invisible. **Fixed.**

**App update: is the stored shape versioned?**
No. New fields are safe: a missing one gets its default (tested), which is how `initialSyncDone` was added. Renaming a field or
changing its meaning is not. Before the first such change, give the store a `version` and a `migrate` that drops the cache:
everything in it can be loaded again. A damaged file opens as an empty cache, not as a crash (tested).

**Two devices at once?**
The server is the only truth and the phone never merges. The open group follows changes to its expenses and payments live,
the group list follows groups and members. The home screen's totals do not follow other people's expenses live; they catch up
when the app comes to the front, on pull-to-refresh and at launch. That was a choice for speed
(`docs/PERF-INVESTIGATION.md`).

**Saving twice?**
A save that reached the server while the answer got lost can still be repeated by the user. That needs the client's own id
with each write (Sprint #9). The other half, "saved, but the reload failed" shown as "not saved", is fixed in the
feedback work of the same day.

**Does the user see that the data is old?**
Only after a failed pull-to-refresh. A background failure shows nothing, and no screen says when the data is from.

**Also found:** "Bu ay" on the home screen took the month from the moment the app was started, so an app left open over New
Year kept counting December. **Fixed.**

## Open decisions (Sprint #9)

1. **Say how old the data is.** Suggestion: nothing while everything works, and one thin line, "Son güncelleme: 14:05", once a
   background load has failed. Fits the connection messages planned there.
2. **One request for a group's whole data.** A database function that returns expenses, shares, payers and payments together
   closes the narrow case above, and a group opens with one request instead of five. Needs a migration.
3. **Live home totals.** Following every group's expenses costs a reload per change. Suggestion: leave it, and look again with the
   narrower live updates planned in Sprint #9.
4. **The cache in the phone's backup.** Suggestion: leave it, the contents are what the user sees in the app anyway.
