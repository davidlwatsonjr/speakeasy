# SpeakEasy — Project Handoff

**Updated:** 2026-12-12. **Audience:** a new ChatGPT conversation or developer with no chat history.

> This is the repo's durable entrypoint. Before changes, verify the latest branch and workflows; this is a point-in-time snapshot. Keep this document and the Google Drive handoff in sync after material work. The project is not dependent on any previous ChatGPT conversation.

## Canonical links

- **Repository:** https://github.com/davidlwatsonjr/speakeasy
- **Production:** https://speakeasy.davidlwatsonjr.com
- **Drive folder:** https://drive.google.com/drive/folders/1KiOd4AvbvG4DnebvbDPiWHzWgzS6nOR_
- **Drive handoff (current state):** https://docs.google.com/document/d/1YAqAPPSdRLanlSk6l4wG9sshaYL_zxt8eSjqbXHQG_k/edit
- **Drive Morse curriculum / architecture:** https://docs.google.com/document/d/1AOzhtVgEqY38QkfuDrXjyHdEK_boHkG58YsO_ssze7w/edit
- **Unified product roadmap (all learning systems):** [docs/ROADMAP.md](ROADMAP.md) and [Google Drive roadmap](https://docs.google.com/document/d/13NKmAs1DKRNGLGT9vPUrjZJ_HZDzEpqk6pB0eaPxi0I/edit)
- **Guided ASL and Braille curriculum design:** [ASL_BRAILLE_GUIDED.md](ASL_BRAILLE_GUIDED.md)
- **Guided training implementation:** [GUIDED_TRAINING.md](GUIDED_TRAINING.md)
- **Authentication and cross-device sync plan (PLANNED):** [AUTH_SYNC_PLAN.md](AUTH_SYNC_PLAN.md)
- **Morse implementation details:** [docs/MORSE_TRAINING.md](MORSE_TRAINING.md)
- **Repo overview:** [README.md](../README.md)

## December 24 privacy checkpoint

Public [Privacy Policy](https://speakeasy.davidlwatsonjr.com/privacy/) added, linked from the app footer, account panel and learning guides. It describes existing data practices and request-based access/export/deletion; in-app cloud export/deletion is still planned. The policy is included in offline verification and responsive browser accessibility checks. Confirm the 0.2.2 Pages release and public URL in CI and production; Google Cloud Branding configuration is an owner action.

## Product and architecture

SpeakEasy is an offline-first static React/TypeScript Vite PWA, published to GitHub Pages. It teaches ASL fingerspelling, visual Braille, and Morse, individually or in combinations. The app has two compact dropdowns (languages and Study/Test/Type), accessible custom selects, flashcards, quizzes, sequential Word Recall, encode-only typing, settings and separate progress dialogs, light/dark-aware layout, offline service worker, local persistence, deep links and a portfolio link in the footer. Preserve existing learning activities, keyboard access, and local progress.

**Morse Study** (Morse alone) defaults to Guided Training, with Flashcards as a separate option. Implemented: deterministic Farnsworth character/effective WPM timing, Web Audio scheduling, Koch character lessons beginning K/M with two qualifying 20-question sessions at >=90%, adaptive instant recognition, latency/error-confusion/replay scoring, and initial offline word head-copy. Core files are in `src/morse/`; see the technical design for code paths and architecture. Legacy general Morse visualization and quizzes are still available.

Koch progress uses `speakeasy:morse-training:v1`; timing settings use `speakeasy:morse-timing:v1`. Generic app preferences/progress use existing keys and are not migrated. The Progress dialog's delete operation clears the new training data as well.

## Current sync pilot — December 15, 2026

The production pilot reached Google sign-in and the cloud progress lookup. The latest source batches the five progress records into one authenticated `GET /v1/progress` request and schedules a sync every two seconds for an active, online account, matching NextHarbor’s interval. The backend uses Firestore `getAll` for the five documents. In-flight syncs do not overlap. Verify the matching Cloud Run and Pages releases and test two-device progress with the Account dialog closed. Email magic-link delivery, same-account linking and mobile/PWA callbacks remain separate acceptance checks.

- Polling change: [5479fd8](https://github.com/davidlwatsonjr/speakeasy/commit/5479fd84b6f0bdf5a14278e6e3a2cfc1b6dce1d1)
- Batch API change: [b9584d4](https://github.com/davidlwatsonjr/speakeasy/commit/b9584d4bd3bc0297cb8d294fa527ce9a4c86bcba)

The December 12 entries below record the original dormant release.

## Last VERIFIED release

- **Latest verified application SHA:** `880db62db03ad8208a5b599dcb421f7bf3f3dc54` (main on 2026-12-12, **dormant auth code**, no live cloud services).
- **Result:** https://github.com/davidlwatsonjr/speakeasy/actions/runs/48943438769 — production build, all tests and GitHub Pages deployment successful.
- **Checks:** 48 passing Vitest tests in 11 files, 3 isolated Node API security tests, accessibility lint, TypeScript/Vite build, 45 offline assets verified without fetch, and browser Playwright/axe accessibility suite. Actual Firebase/Firestore and two-device sync are NOT covered by these source tests.
- **Important:** As soon as other commits land, this snapshot may be stale. Check the current head and Actions results before claiming the latest changes are deployed.

## Current development increment — progressive head-copy

- **Implementation:** `src/morse/headCopy.ts` and `src/morse/MorseTraining.tsx` now provide three audio-only head-copy tiers: short 3–4 letter words, longer 5–7 letter words, and two-word groups (3–6 letters per word). Each tier is unlocked only if the existing Koch character set supports sufficient dictionary words. No new word lists or network dependencies.
- **Evidence:** `src/morse/headCopy.test.ts` checks learned alphabet gating, generated two-word material, recent-session trend calculations, and speed suggestions; `scripts/a11y-browser.mjs` exercises the new controls, playback/answer flow and listening-history display.
- **Progress:** Last-ten-session aggregate accuracy, replays per prompt and time per prompt; a voluntary +1 effective-WPM suggestion only after two qualifying head-copy sessions (>=80% correct, <=1 replay per prompt).
- **Verification status:** VERIFIED in successful workflow [48937512665](https://github.com/davidlwatsonjr/speakeasy/actions/runs/48937512665), including GitHub Pages deployment on 2026-12-12.

## Consolidated roadmap and ASL/Braille planning — 2026-12-12

- **VERIFIED:** Initial guided ASL fingerspelling and visual/uncontracted Braille courses are deployed; see [Actions 48940257124](https://github.com/davidlwatsonjr/speakeasy/actions/runs/48940257124). Pedagogical stages, asset/standards constraints, test acceptance and scope limitations are in [ASL_BRAILLE_GUIDED.md](ASL_BRAILLE_GUIDED.md).
- **Priority source of truth:** [ROADMAP.md](ROADMAP.md) combines Morse, ASL, Braille and shared work into one ranked backlog; Google Drive companion [SpeakEasy — Unified Product Roadmap](https://docs.google.com/document/d/13NKmAs1DKRNGLGT9vPUrjZJ_HZDzEpqk6pB0eaPxi0I/edit). Do not create additional independently ranked trackers.
- **Next development:** Stage the SpeakEasy-owned backend and two-device Google sync. The guided word lessons are implemented. Qualified J/Z motion and asset review remains with ASL motion work.
- **Learning boundaries:** ASL fingerspelling is not a complete sign language curriculum. On-screen Braille recognition is not tactile Braille proficiency. Full ASL, contractions and tactile methods need appropriate expert review and media/hardware.
- **Release baseline:** The latest preplanning production workflow is [48937739628](https://github.com/davidlwatsonjr/speakeasy/actions/runs/48937739628), completed successfully at `efc2f7f1cad7b166c69315b8424d251022c71946`. The planning commits preceded the verified guided-course implementation.

## Auth implementation status — December 12, 2026

**CODE EXISTS, NOT OPERATIONAL:** See [AUTH_IMPLEMENTATION.md](AUTH_IMPLEMENTATION.md) for an exact source inventory, isolated Cloud Run API contracts, test commands, Google/Firebase and repository variable setup, and manual multi-device acceptance checklist. No backend has been deployed or Firebase configuration activated. Guest/offline use continues unchanged; the Account icon is deliberately hidden unless required variables are present. Do not claim the account or email magic-link flows work in production.

- Implemented in source: Firebase Google login + email-link/provider-link functions, optional Account UI and sync status, a guest-to-account choice, conflict-safe CAS cloud adapter, per-UID local backup and restore, isolated backend with allowlisted progress records and admin token verification.
- Planned/hardening: staging Firestore integration, operational email quotas and links, app-specific server deployment and IAM, multi-device tests, event-level merge, delete/export and account closure. Magic links are independently gated until verified.
- Root CI now runs both existing Vitest/accessibility/offline gates **and** Node-native API security tests (`npm run test:api`). Verify the latest Actions outcome after any source change; the backend remains independently undeployed.

## Authentication and cloud-sync plan — 2026-12-12

- **SOURCE IMPLEMENTED / NOT ACTIVATED:** Auth and cloud API code exist, but no live Firebase/Auth config or deployed SpeakEasy API is verified. Current users remain local-only. No operational cross-device sync claims.
- [AUTH_SYNC_PLAN.md](AUTH_SYNC_PLAN.md) documents an **optional guest-first** Firebase Google sign-in plus email magic link, account/provider linking, UID isolation, local-first autosave, explicit guest import, revisioned conflict reconciliation, offline retention, deletion/export, security and rollout test matrix.
- **Infrastructure requirement:** SpeakEasy requires its own Firebase/GCP project, Firebase Auth users and provider configuration, Firestore database, Cloud Run service, service accounts, secrets, Artifact Registry and deployment pipeline. Keep the backend in `server/` in the SpeakEasy repository and deploy it with a dedicated Cloud Run workflow. Arcade is an architectural reference. Credentials and tokens are project-scoped, and SpeakEasy must reject Arcade tokens. Portfolio-wide SSO is deferred until there is demonstrated user value or a measured, substantial near-term cost impact that warrants a separate decision. See [AUTH_IMPLEMENTATION.md](AUTH_IMPLEMENTATION.md) for cost and rollout details.
- **Priority:** P1; implement AUTH-0 architecture/quotas and AUTH-1 Google+real sync after the near-term guided word-learning and correctness work, then AUTH-2 magic links and AUTH-3 robust recovery. Do not deliver an auth button without persisted cross-device data.
- **Quota risk:** Firebase's published Spark quota is 5 sign-in emails/day; check the project's actual tier and production capacity before enabling the link flow. Preserve existing guest/offline capability on all errors.
- **Current verification:** Google/email auth and sync **source safely builds and deploys dormant** in [Actions 48943438769](https://github.com/davidlwatsonjr/speakeasy/actions/runs/48943438769), SHA `880db62db03ad8208a5b599dcb421f7bf3f3dc54`. External Firebase, Firestore, Cloud Run and cross-device operation **remain unconfigured/unverified**.

## Planned, not yet implemented

All outstanding work is prioritized in [ROADMAP.md](ROADMAP.md); no separate per-feature ranked backlog should override it. The next checkpoint is Phase 4 two-device sync verification, followed by Phase 5 email magic-link acceptance. Morse meaningful phrase-copy, retention and sending remain queued based on that shared roadmap.

Do not claim the pending work has shipped. Commercial/monetization planning is private and must not be placed in the public repo.

## How to resume safely

1. Read this file, README, [ROADMAP.md](ROADMAP.md), and relevant technical docs; read the Drive handoff, unified roadmap, and applicable curriculum plans.
2. Fetch the **current** `main` head and newest GitHub Actions runs. Compare to the verified snapshot. Separate **VERIFIED**, **IMPLEMENTED BUT NOT VERIFIED**, **PLANNED**, and **BLOCKED**.
3. Locate the affected implementation and tests before editing. Prefer small atomic changes, push **directly to main** for this project (no PRs unless explicitly requested).
4. Run `npm install`, `npm test`, `npm run lint:a11y`, `npm run build`, and `npm run test:a11y` as relevant; the mandatory `.github/workflows/deploy.yml` also runs these and publishes Pages on main pushes.
5. Preserve offline-first behavior, deep links, prior user data, accessible keyboard/focus behaviors and all existing tests. Never disable tests to force a green pipeline.
6. Confirm successful CI and Pages deployment via actual workflow results. Be candid about anything not verified.
7. **Before finishing any material change, update this file, relevant repo docs, and the Drive handoff/plans** with actual evidence, decisions, blockers, follow-on work and links. Avoid redundant or contradictory trackers.

## Universal project documentation rule

For **every user project**, maintain a context-independent starting point in the repo (when applicable) and its corresponding Drive project folder. Each should identify ownership, purpose, canonical links, current architecture, verified release, open decisions, prioritized next actions, how to test/deploy, and what changed most recently. Update both together as part of completing work. New conversations must not need access to past chat history to resume.

## Latest release checkpoint — 2026-12-12

GitHub Actions [48943438769](https://github.com/davidlwatsonjr/speakeasy/actions/runs/48943438769) completed successfully on commit `880db62db03ad8208a5b599dcb421f7bf3f3dc54`: **48 Vitest tests**, **3 backend API security tests**, accessibility lint, TypeScript/Vite build, offline precache verification and browser accessibility suite, followed by GitHub Pages deployment. The account UI is gated by unconfigured Firebase/API environment variables, so **this does not activate login or cloud sync for users**. For the next session, start with [AUTH_IMPLEMENTATION.md](AUTH_IMPLEMENTATION.md) for backend setup/acceptance, then update this handoff after real two-device evidence. Documentation changes after this commit require independent CI verification.

## Roadmap maintenance — December 13, 2026

The shared guided foundation and introductory Braille/ASL courses are complete and retained above as release history. The [active roadmap](ROADMAP.md) is numbered 1–13. The accuracy fixes and guided word lessons are implemented. Google sync staging and email magic-link verification follow. SpeakEasy and Arcade each own their runtime services, identity, data and deployment credentials. SpeakEasy keeps its backend in `server/` with an independent Cloud Run deployment workflow. Portfolio-wide SSO is deferred unless demonstrated user value or substantial measured costs warrant a separate decision.

## Guided words and accuracy increment

- Visual Braille Study now adds a 3–6-letter uncontracted word lesson after digits and reuses missed words or letters in later sessions. Live Braille Type and copy share numeric indicator handling for consecutive digits. Reference: [UEB Online numeric mode](https://uebonline.org/wp-content/uploads/2022/01/Unified-English-Braille-Training-Manual-Introductory-Mathematics-First-Edition-Rev7.pdf#page=8).
- ASL Study now adds a 3–9-letter word lesson after mixed alphabet, with timed and manual playback and replay. J/Z are excluded from scored word prompts pending qualified motion validation and rights-cleared motion assets. Existing reference diagrams remain available. Reference: [Cleary School fingerspelling chart](https://www.cdc.gov/hearing-loss-children-guide/media/pdfs/fingerspelling.pdf).
- Existing lesson positions and storage keys remain stable. The browser suite checks 320px word views, keyboard progression, timed playback and replay. Release verification is tracked on the corresponding main commit in Actions.

## December 18 release process

SpeakEasy 0.2.0 uses package.json and a CI-stamped Git SHA for running footer identity. The network-only version manifest drives a nonmodal Update now/Later notice; no automatic refresh or storage clearing. Build-time service worker identity gates explicit reload. Release browser test covers foreground detection, manual refresh, offline relaunch, local storage preservation and dismissal. See AGENTS.md for test and semantic version policy. Local unit/API, build and offline/release checks passed; confirm the new workflow and production identity before claiming deployment. Existing project priorities remain unchanged.

- Shared visual regression checks added to existing frontend CI; see README for scope and artifact review. The 320px check exposed Mode menu overflow; right-align its menu to the trigger, patch version 0.2.1. No API changes. CI/production verification remains separate.

December 25: Privacy policy branding refinement (0.2.3) matches the SpeakEasy teal-accented wordmark, Outfit headings, DM Sans text and navy gradient panel. Fonts reuse existing content-hashed local bundles and are precached. Verify build, accessibility and Pages deployment. No data-handling changes.

## December 27 — PWA convenience and retention increment

- [#11](https://github.com/davidlwatsonjr/speakeasy/issues/11): daily personalized symbol review, 5/10/15/20 distinct-symbol goals, local-day streak and spaced intervals in the existing profile. Old progress preserved; guided curricula retain independent records. Portable import/export remains a subsequent increment.
- [#22](https://github.com/davidlwatsonjr/speakeasy/issues/22): ASL/Braille/Morse installed shortcuts now have accurate labels and distinct 192px icons.
- [#23](https://github.com/davidlwatsonjr/speakeasy/issues/23): offline POST share target into Type; 120-character cap, opaque consumed token, no text in the URL or profile.
- [#21](https://github.com/davidlwatsonjr/speakeasy/issues/21): optional in-app daily reminder and recurring calendar download; no background push.
- See README for behavior and tests. GitHub issues are authoritative for deployment and acceptance; physical installed-PWA shortcuts, share sheet, calendar import and signed-in cross-device acceptance remain open.
