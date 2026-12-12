# SpeakEasy — Authentication and Cross-Device Progress Sync

**Status:** Frontend/backend source implemented, **not deployed/configured**. Updated 2026-12-12. See [AUTH_IMPLEMENTATION.md](AUTH_IMPLEMENTATION.md) for exact delivered scope and external setup.
**Priority:** P1 (foundational account and continuity work), following correctness/a11y fixes and near-term guided word-learning work, ahead of advanced video, sending hardware, and full-language expansions. The single cross-feature priority order is [ROADMAP.md](ROADMAP.md).

## Goal and non-goals

Allow an optional account to preserve learning progress and settings between devices, **without making sign-in necessary to use SpeakEasy**. Continue Study, Test, Type, Morse, ASL and Braille offline exactly as today. Saved data remains local-first, and authorized users may opt into a cloud-synced profile. No ads, analytics or server-side content generation.

## What Arcade already provides

Arcade frontend (`davidlwatsonjr/arcade`) supports optional **Firebase Google sign-in** via `src/cloud/AccountPanel.tsx` and `src/cloud/session.ts`, configuration `src/cloud/config.ts`, local autosave, conflict reconciliation and account-scoped profile settings. Its cloud API (`davidlwatsonjr/arcade-api`) uses Firebase Admin ID-token verification, a Node 22 Cloud Run service and Firestore revision-checked per-user writes. The `davidlwatsonjr` Firebase/GCP project is used. In Arcade, **email magic links are only PLANNED**, not shipped. See `arcade/docs/ROADMAP.md#next--add-email-magic-link-sign-in`.

**Recommended reuse:** Firebase Authentication project and stable UID-based identity, proven save/revision patterns, tests and UI conventions. Keep SpeakEasy records in a **distinct namespace** (`speakeasyUsers/{uid}/...` or equivalent) and own API path, separate from Arcade's `arcadeUsers` and game save keys. Choose in implementation whether to extract a vetted shared API module or add a separate SpeakEasy Cloud Run service. **Do not assume the existing Arcade API accepts SpeakEasy keys, credentials, or origin**; its current routes and CORS restrict Arcade and it deploys separately. An isolated SpeakEasy backend implementation now exists in `server/`, but has **not been deployed** or connected. Arcade's existing service remains untouched.

## Auth providers and user journey

1. **Guest-first:** No account prompts obstructing lessons. Account/Profile button provides "Sign in to sync progress"; user can leave without signing in. Offline use and learning remain available without a server.
2. **Google:** Firebase Google provider, matching Arcade's experience, with pop-up/redirect fallback verified on browsers/mobile/PWA. A successful sign-in identifies a Firebase UID. Configure authorized domain `speakeasy.davidlwatsonjr.com` and app-specific Firebase web config through approved environment variables.
3. **Email magic link:** "Email me a sign-in link" accepts an email address and uses Firebase web `sendSignInLinkToEmail`, `isSignInWithEmailLink`, `signInWithEmailLink`, and `EmailAuthProvider.credentialWithLink` + `linkWithCredential` when adding email login to an existing Google UID. Activate Email/Password and Email link in the Firebase console, but **do not expose password-based sign-in UI**. ActionCodeSettings must use a verified HTTPS authorized return URL on the SpeakEasy origin, `handleCodeInApp:true`. Test GitHub Pages routing and service-worker behavior; a query-based completion handler under root (`/?auth=finish`) avoids unsupported server routes. Use current Firebase SDK and Hosting-backed action handling, **not deprecated Firebase Dynamic Links**.
4. **On same device** remember pending email only in session/local storage for completion; on a different browser/device, prompt the user to re-enter the destination email. **Never place the email, credentials or progress data in the sign-in URL**. After completion remove sensitive query parameters/history state; avoid logging any link or token. Used/expired/invalid links show a friendly resend path and rate-limited controls.
5. **Account linking:** If an existing signed-in Google user adds email-link login, link credentials to that UID and verify both methods reach exactly the same profile. If another account already owns a credential, offer a safe explicit recovery/merge path; do not silently switch accounts, merge by email text, overwrite one profile, or duplicate/erase saves.
6. **Session:** Profile shows account identity, linked providers, "Synced" / "Saving locally" / "Sync paused" / "Conflict" states, last sync time, manual retry, sign-out and optional account data export/delete. Auth state persists when appropriate; sign-out disconnects cloud writes without deleting account data. Avoid displaying the email address unnecessarily.
7. **Guest-to-account:** First sign-in scans only supported local SpeakEasy keys, shows a clear import/reconciliation choice when remote data exists, and confirms before replacing a local state. Never move another signed-in user's cache to the next UID.

## Data model and merge strategy

Treat these present local stores as distinct, versioned schemas rather than syncing raw `localStorage` wholesale:
- `speakeasy:state:v1`: preferences, selected systems, starred symbols, generic card mastery, and up to 50 test sessions.
- `speakeasy:morse-training:v1`: Koch level/pass streak, recognition latency/errors, head-copy session history.
- `speakeasy:morse-timing:v1`: character/effective WPM, pitch, volume.
- `speakeasy:guided:asl:v1`, `speakeasy:guided:braille:v1`: lesson index, passing streak, attempts/session history.
- Account-owned metadata (new): schema version, device identifier, last accepted remote revision, sync cursor/baseline, modified timestamps, last confirmed upload, pending change queue.

**Separate records** by domain and course, e.g. `profile`, `study-progress`, `morse-progress`, `morse-timing`, `guided-asl`, `guided-braille`, `test-history`. Use server-issued revision/ETag or transaction CAS on each record, and owner scope derived **only from verified Firebase UID**. Explicit schema validation, bounded documents/quotas and no arbitrary client paths. Store enough information to deduplicate and merge sessions by stable globally unique session ID; existing Date.now() IDs need a one-time device-namespaced migration strategy for collision-free imports.

Initial reconciliation policy (to validate with tests):
- Generic/mastery counters: do not add two independently imported totals blindly; preserve a per-device incremental log or monotonic per-symbol/per-device contributions and deduplicate known events. Avoid claiming sum/maximum alone is always correct.
- Lesson unlocks: safely retain the furthest verified level, but **qualifyingPasses must not be summed** or promoted across unrelated sessions. Re-evaluate from deduplicated passing session records if available.
- Sessions/replays/errors: deduplicate by stable session/attempt IDs, merge newest unique events, retain bounded history with clear cutoff rather than multiplying counters.
- Favorites and user preferences: use versioned updates or explicit conflict choice (including deletions/tombstones). For conflicting scalar preferences, offer the newest known or user-selected value, preserving an undo/snapshot.
- On first sign-in, use an **explicit import/keep account data** choice when guest and remote records are both populated. Never overwrite cloud history automatically.
- On concurrent devices, use per-record CAS/revisions and retry/re-merge; expose unresolved conflicts for manual resolution, never silent last-write-wins for learning history. Add local durable outgoing writes; a failed network request must not lose an attempted answer.
- PWA offline: always write locally first. Queue/reconcile when network/auth returns; show status. Leaving the app or going offline must never require waiting on the cloud.
- Deletion: user-triggered "delete progress" needs explicit **local-only vs all synced devices** semantics; revisioned cloud deletion/tombstones prevent deleted data from reappearing from stale clients. Sign-out is not deletion.

## Security, privacy, cost and operations

- Use Firebase ID tokens server-side with Admin verification; enforce per-UID data isolation, strict CORS for the exact SpeakEasy origin, payload size limits, rate limits, logging redaction, replay/conflict protection and least-privilege service account. Firebase web configuration is public; backend credentials are not. Avoid client Firestore access unless rules are proven in emulator tests. Never reuse Arcade's game-save namespace.
- Settings: authorized custom domain and Firebase Authentication provider enablement; add required Vite `VITE_SPEAKEASY_FIREBASE_*` values through repository variables/secrets as appropriate, and backend Cloud Run/GCP permissions, Firestore collection and deployment configuration. Keep unauthenticated hosting and PWA working when not configured.
- **Important quota:** Firebase's current Spark-plan email-link sending limit is **5 sign-in emails/day** (Blaze currently 25,000/day). Evaluate billing, anti-abuse, resend limits and rate controls **before making magic link an advertised production login**. Do not assume the actual project's current plan/quota. Alternative transactional-email delivery would be a separate server-side project with security, compliance and operational cost.
- Firebase documentation notes the legacy Dynamic Links handling is deprecated. Use supported modern web email-link action flows; test browser and installed PWA on Android/iOS. Never put emails in action-code URLs.
- Define retention, account export, account deletion (Auth + cloud + local), delete confirmation, privacy statement and consent. Cloud sync should remain opt-in, especially for learning histories and activity metadata.
- Prevent cross-app account confusion: same Firebase account may authenticate both Arcade and SpeakEasy, but each app has isolated data, permissions, API domain and sign-out behavior.

## Delivery phases and acceptance

**AUTH-0 — Design and backend decision (P1).** Decide shared Cloud Run API module vs dedicated SpeakEasy API; document constraints, project billing and email-link quotas, exact Firestore schema, server revisions, Firebase configuration and data migration. Write conflict test matrices. *Exit:* approved architecture and staging data-flow/security tests.

**AUTH-1 — Optional Google sign-in + end-to-end sync (P1).** Reuse Arcade-style Profile and Google auth; implement one vertical slice of real cross-device profile/progress storage (not a disconnected auth-only button). Account-controlled import of guest data, local-first autosave, revision conflicts, retry, and offline fallback. *Exit:* save guided Braille/Morse/ASL on device A, sign in on B and resume exact lesson + preferences; no loss or duplication, signed-out guests unaffected.

**AUTH-2 — Magic link + provider linking (P1).** Email link request, completion, resend, cross-browser email prompt, current-Google-user link, same-UID recovery, invalid/used links and abusive resend throttling. *Exit:* email-only login on two devices and linked Google/email login both retrieve same prior progress, including mobile/PWA and privacy verification.

**AUTH-3 — Robustness, portability and deletion (P1/P2).** Per-entity conflict tests, retry and offline replay, backup/export/import, multi-device deletion and account closure, instrumentation limited to necessary operational diagnostics. *Exit:* concurrency/race/corruption/conflict suite passes; user can revoke/delete cloud data and see synced-state recovery clearly.

All phases require unit tests for schema/migration/merge; cross-device emulator integration; browser keyboard/axe tests; offline boot and local save; positive/negative authorization tests (UID A cannot access UID B); CI/Pages green; explicit **manual production acceptance on two devices**. Maintain README, handoff, roadmap and companion Google Drive documents after each phase.

## Acceptance test matrix (minimum)

- Existing guest can complete lessons offline with Firebase unconfigured or unavailable.
- New Google sign-in imports progress by explicit choice and it is visible on another browser.
- New email-link sign-in survives separate device flow with email reentry, expired and duplicate completion.
- Linked Google and email credentials give same UID and same data; collision resolves safely without merging by matching email alone.
- Two devices take different tests while offline, then reconnect; unique sessions preserved without double counting; level cannot regress.
- Device A changes a preference/favorite while device B deletes it; conflict is surfaced or resolved according to documented tombstone policy.
- Account A cannot read/write account B; invalid bearer, oversized payload, stale revision and rate limit are rejected.
- Sign-out and guest mode do not leak previous user's data; deleting remote progress prevents reappearance on another device.
- Browser/PWA on Android and desktop, refresh/back/forward and service worker upgrade do not break magic-link completion or normal deep links.
- Plan quota reached: magic link flow offers a clear message and Google option, without disabling the offline learning app.

## Sources

- [Arcade cloud implementation](https://github.com/davidlwatsonjr/arcade/tree/main/src/cloud)
- [Arcade API architecture](https://github.com/davidlwatsonjr/arcade-api)
- [Firebase email-link authentication](https://firebase.google.com/docs/auth/web/email-link-auth)
- [Firebase multi-provider account linking](https://firebase.google.com/docs/auth/web/account-linking)
- [Firebase Auth sending quotas](https://firebase.google.com/docs/auth/limits)

## Implementation checkpoint — December 12, 2026

Source modules now exist: `src/cloud/auth.ts`, `api.ts`, `snapshot.ts`, `sync.ts`, `AccountPanel.tsx`, tests, and `server/api.mjs`, `server/index.mjs` with Node-native tests. All account UI is behind the Firebase/API build configuration. Magic-link requests are further gated by `SPEAKEASY_MAGIC_LINKS_ENABLED=true`. The isolated backend is **not deployed**, provider configuration/quotas are unverified, and cross-device sync has not been tested end-to-end. A successful frontend build cannot be counted as successful AUTH-1/2 delivery.

Explicit limitations before launch: users choose between cloud/device state instead of automatic event merges; conflicting record writes pause and need a conscious keep-device/keep-cloud choice; account delete/export and complete cloud deletion are not implemented; data size and rate limits need operational verification. API errors leave local data intact. Do not promise safe automatic merging of independently completed sessions until that work is built and tested.

Refer to [AUTH_IMPLEMENTATION.md](AUTH_IMPLEMENTATION.md) for manual Cloud Run/Firebase setup and acceptance gates. Do not activate cloud config in production until security, privacy, quota, and cross-device tests pass.
