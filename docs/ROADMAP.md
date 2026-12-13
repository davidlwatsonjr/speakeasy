# SpeakEasy — Unified Product Roadmap

**Owner:** SpeakEasy project. **Reviewed:** 2026-12-12. **Status:** first shared guided foundation and introductory ASL/Braille curricula VERIFIED in CI and Pages deployment 48940257124.

**This is the single canonical cross-feature roadmap.** Prioritization and status live here; dedicated curricula record pedagogy and acceptance criteria. The Google Drive *Projects/SpeakEasy — Unified Roadmap* is the readable companion, not a competing tracker. New agents should read [PROJECT_HANDOFF.md](PROJECT_HANDOFF.md), then this document.

## Product mission and boundaries

Make SpeakEasy an excellent, offline-first, accessible platform for learning **ASL fingerspelling**, **visual/uncontracted Braille**, and **Morse receiving**, with guided curricula that respect the fundamental differences among them. Do not conflate ASL fingerspelling with full American Sign Language; it is a complete language with grammar, movement, expression and cultural context. Do not claim that visually recognizing simulated Braille cells teaches tactile Braille reading. Future full-ASL and tactile training require appropriate specialist input and media/hardware.

Preserve compact two-dropdown navigation (Languages and Mode), multimode and multi-language free practice, Type, Word Recall, existing saved progress and deep links. Single-system Study may gain a contextual **Guided training / Flashcards** switch, following Morse. Store curricula separately from generic flashcard mastery; keep training offline without login.

## Roadmap prioritization policy

Rank each candidate by (a) real learning benefit / skill gap, (b) learner reach across systems, (c) prerequisites and safety/accessibility, (d) implementation effort and asset/licensing risks. Priorities are relative, **not promises or dates**. Reassess after each release and when tests, bugs or user learning feedback reveal a more valuable cross-system task. Switch tracks when a shared foundation unlocks more value than continuing one curriculum.

**Status vocabulary:** VERIFIED = working and successful CI/Pages run; IMPLEMENTED–UNVERIFIED = code shipped to branch but no successful run confirmed; PLANNED = approved design/backlog only; BLOCKED = dependency prevents safe implementation.

## Current verified baseline

- Morse guided Koch/Farnsworth, adaptive recognition, short/long word head copy, two-word copy, recent listening metrics, optional speed suggestion: **VERIFIED** in [Actions run 48937512665](https://github.com/davidlwatsonjr/speakeasy/actions/runs/48937512665), feature SHA `4bbdb05dc19b5da505430e7957f86eaa17813bab`.
- Subsequent documentation handoff commit `efc2f7f1cad7b166c69315b8424d251022c71946` also **VERIFIED** in [Actions run 48937739628](https://github.com/davidlwatsonjr/speakeasy/actions/runs/48937739628).
- General Study/Test/Type, visual ASL alphabet and Braille cells, multi-language selection, accessibility regression tests, offline PWA: **VERIFIED** through that workflow.
- ASL Guided Training and Braille Guided Training: **VERIFIED** in Actions 48940257124, including Pages deployment.

## Authentication implementation checkpoint — December 12, 2026

**Source code implemented; production cloud sync NOT ACTIVATED.** The optional Account UI (Google identity and separately gated email magic links), five-domain local snapshot adapters, explicit first-sync choice, per-record revision/conflict detection, account-safe guest restoration, and an isolated Firebase-verified Cloud Run API are committed. The static UI is hidden unless all required Firebase/API build variables are configured. Neither a Cloud Run service nor repository Firebase variables, provider settings, billing/quotas, or staging multi-device tests have been configured by this implementation task. Full details: [AUTH_IMPLEMENTATION.md](AUTH_IMPLEMENTATION.md) and [AUTH_SYNC_PLAN.md](AUTH_SYNC_PLAN.md).

**Completed source increments:** AUTH-0 API/data schema and security/unit-test scaffolding; AUTH-1 Google sign-in and cloud-sync path coded behind config; AUTH-2 email-link request/completion and provider linking code added behind independent flag; AUTH-3 initial account-scoped backups and explicit conflict choices. **Pending external gates:** deploy and verify service with Firestore, wire authorized Firebase app, test Google cross-device recovery; enable email provider and validate action links/quotas on phone and desktop; rate limiting, true event-level merges, data export/account deletion and privacy review.

**Next:** fix any CI regressions and confirm GitHub Pages deployment of dormant code; complete backend setup and staging tests only with suitable GCP authorization; validate AUTH-1 on two devices before advertising it. Leave magic links disabled until AUTH-2 meets its own acceptance matrix. A green Pages build means the dormant frontend still works, **not** that cloud sync is operational.

## P1 — Optional accounts, magic links, and cross-device learning continuity

**Status: SOURCE IMPLEMENTED BUT NOT CONFIGURED; production login and cloud sync are not enabled.** See [AUTH_SYNC_PLAN.md](AUTH_SYNC_PLAN.md) for architectural and test specifications. This is a **shared product foundation**, not a fourth learning system. Place the first complete auth/sync vertical slice **after urgent learning-accuracy/accessibility fixes and the next short guided word/phrase increment**, but **before advanced ASL video, Braille contractions/tactile integrations or Morse sending/radio work**. Reevaluate if users start relying on multi-device progress sooner.

1. **AUTH-0 (P1):** SpeakEasy requires its own Firebase/GCP project, Firebase Auth users and provider configuration, Firestore database, Cloud Run service, service accounts, secrets, Artifact Registry and deployment pipeline. Move the dormant backend from `server/` into a dedicated `speakeasy-api` repository before staging. Arcade is an architectural reference. Credentials and tokens are project-scoped, and SpeakEasy must reject Arcade tokens. Portfolio-wide SSO is deferred until there is demonstrated user value or a measured, substantial near-term cost impact that warrants a separate decision. Review launch costs and acceptance in [AUTH_IMPLEMENTATION.md](AUTH_IMPLEMENTATION.md).
2. **AUTH-1 (P1):** Add optional Google login and **real cloud sync** for existing Morse, ASL, Braille and general Study/Test/Type progress. Guest mode stays first-class and offline, even when cloud is down. First login offers an explicit guest-import/keep-cloud choice; versioned sync prevents lost/duplicate events.
3. **AUTH-2 (P1):** Add email **magic-link/passwordless** login beside Google, including cross-device completion, expired-link handling, account linking to the same Firebase UID, safe provider-conflict handling and PWA/browser validation. Never identify or merge data by an email address string alone.
4. **AUTH-3 (P1/P2):** Harden multi-device concurrency and offline retries, account deletion/export, provider recovery, local-vs-cloud deletion, quotas and a clear sync status. Verify both-browser/mobile manual scenarios.

**Critical rollout dependency:** Firebase documentation currently lists **5 email-link sign-in emails/day on Spark**, so verify plan and delivery quota before enabling production magic links; Blaze has a higher published allowance, but do not assume billing is enabled. Use modern Firebase email-link action URLs, not deprecated Dynamic Links. See [Firebase email-link docs](https://firebase.google.com/docs/auth/web/email-link-auth) and [published quota limits](https://firebase.google.com/docs/auth/limits).

## Ordered cross-track backlog

| Order | Track | Deliverable | Status | Rationale / gating |
| --- | --- | --- | --- | --- |
| 0 | Shared | Audit gaps in existing ASL/Braille assets and semantics; correct stale README description of removed Type decode mode | PARTIALLY VERIFIED | Low-cost foundation; avoid teaching incorrect symbols. |
| 1 | Shared | Reusable guided-curriculum contracts: lesson definitions, separate progress, review/confusion stats, criteria, accessible drill shell and 320px/zoom/offline tests | VERIFIED | One small common engine before duplicating Morse UI. |
| 2 | Braille | Guided **visual six-dot / uncontracted** alphabet course: dot numbering, A–J patterns then K–T and U–Z, confusing cells, read/write cells, numbers, typed word recognition | PARTIALLY VERIFIED | Complete content already exists, low asset risk, high utility. |
| 3 | ASL | Guided **fingerspelling** alphabet course: handshape families, J/Z movement, receptive discrimination, slowed timed letter sequences, 3–9 letter words, expression practice guidance | PARTIALLY VERIFIED | Builds on existing SVGs; verify motion accuracy and consent/licensing. |
| 3A | Shared / Auth | Optional Google sign-in and synced learning state, then email magic links and provider linking; local-first conflict-safe migration | PLANNED | P1 foundation for cross-device continuity; ship a verified cloud-sync vertical slice before advanced curricula. See [AUTH_SYNC_PLAN.md](AUTH_SYNC_PLAN.md). |
| 4 | Morse | Natural-language phrase copy (curated offline strings), graded speed and interleaved retention, learner evaluation | PLANNED | Improve meaningful comprehension, not arbitrary two-word pairs. |
| 5 | Shared | More robust spaced-retrieval schedule across systems, practice history/trends in Progress, import/export data format | PLANNED | Add only after one or more guided courses produce meaningful data. |
| 6 | Braille | UEB capitalization, number mode, punctuation; uncontracted sentences; six-key entry on keyboard/mobile; distinguish visual vs tactile | PLANNED | Requires validated UEB sequences and accessible input model. |
| 7 | ASL | Receptive fingerspelling videos including transitions and variable signing speeds; self-recording/production feedback without false auto-grading | PLANNED | Requires licensed, accurate video assets and careful privacy design. |
| 8 | Morse | Sending/keying timing feedback, then optional radio procedures/weak signals | PLANNED | Separate motor skill; receive curriculum is more mature now. |
| 9 | Braille | Grade 2/contracted UEB and meaningful stories, optional supported tactile-device use | BLOCKED ON EXPERT REVIEW | Requires reliable rules/content, tactile hardware for actual touch training. |
| 10 | ASL | Full ASL vocabulary, grammar, facial markers, conversations and Deaf culture modules | BLOCKED ON DEAF-INFORMED CURRICULUM & VIDEO | Not equivalent to static alphabet study; must be reviewed by qualified signers. |

Order is a starting recommendation, not strict feature-by-feature execution. Fix severe accessibility/accuracy bugs immediately regardless of rank.

## Phase plan and release gates

**Phase A — Shared guided foundation (P0):** Extract only durable interfaces (lesson IDs, prompt types, progress schema and adapters) from Morse, not its audio-specific scheduler. Course-specific display/response logic stays separate. Provide upgrade-safe storage, progress-reset, flashcard fallback, keyboard/focus behavior, automated a11y/offline checks. **Exit:** one reusable non-Morse training shell, not a generic framework built in advance.

**Phase B — Braille Guided v1 (P1):** Visual cells 1–6; A–J, K–T and U–Z; dot counting, letters/words, six-dot composition; add digits (number sign). Suggested 10–15 item lessons, two >=90% mastery passes (product hypothesis, adjustable), old items interleaved, error-pair drills. **Exit:** learner can recognize and compose all uncontracted alphabet cells and digits on-screen; progress persists offline; plain-language scope disclaimer and browser/screen-reader tests.

**Phase C — ASL Fingerspelling Guided v1 (P1):** Explain fingerspelling vs ASL, introduce curated handshape families (not arbitrary letter ordering), explicit J/Z motion, receptive handshape pairs, single-character and short-word recognition, adjustable playback speed and optional word replay, manually evaluated production checks. Avoid grade claims for motion from static SVGs. **Exit:** learners can interpret and practice the 26 fingerspelled letters (with honest J/Z limitations) and short sequences; 320px and screen reader tests, asset rights documented.

**Phase D — Morse meaningful copy (P1):** Curated common phrases, progressive word/sentence copy and retention; maintain precise Web Audio and independent WPM. **Exit:** accuracy, replay and speed measurement are meaningful across actual phrases.

**Phase E — Braille UEB and ASL motion (P2):** Build standards-checked Braille punctuation, capitalization, numbers, and contractions in steps; license/author motion videos for ASL, and seek specialist review. Explicitly separate Braille visual simulation from real tactile proficiency and ASL fingerspelling from true sign-language fluency.

**Phase F — Advanced practice (P2/deferred):** Sending practice, tactile integration, full conversational ASL, optional cloud sync. Do not start without relevant research/asset/hardware prerequisites.

## Shared design principles

- Each guided lesson describes skill, prerequisites, new symbols, review mix, prompts, passing metric, mastery threshold and remediation; the actual pacing should be course-specific.
- Progress tracked as `(system, curriculumVersion, lessonId)`, separate from old flashcard progress. Migrate only with explicit tested version logic; do not overwrite user data. The current `speakeasy:morse-training:v1` remains untouched.
- Use existing course data in `src/data/courses.ts`, `src/components/SymbolVisual.tsx`, `src/lib/practice.ts` and offline word bank. Validate glyphs/content against trusted sources before teaching.
- Reuse progress visualization and accessibility primitives but avoid over-generalizing audio, ASL motion, and Braille dot input.
- PWA and offline-first; no automatic image/video retrieval, accounts, external API or learner recordings sent anywhere.
- Always state when ASL or Braille practice is visual/limited rather than comprehensive. Provide nonvisual alternatives that teach semantics, but do not equate a textual answer in an inherently visual/tactile test with direct visual/tactile proficiency.
- Use domain expert validation before labeling programs formally standards-aligned or effective.

## Suggested success metrics

Per learner and per system: lesson completion rate, first-try symbol/word accuracy, confusion pairs, 7/30-day retention, optional repetition count, time-to-accurate-recognition. Report progress by domain; don't merge ASL, Braille and Morse into a misleading single proficiency score. Review impact on regular Study/Test adoption and accessibility regressions. No analytics collection or external tracking by default.

## Decision log

- 2026-12-12: User approved planning guided ASL and Braille and a **single integrated cross-system priority roadmap**. Chose to plan, not code these curricula in this task.
- Braille v1 scoped to visually mediated **uncontracted** literacy, not tactile fluency.
- ASL v1 scoped to fingerspelling, not falsely marketing a complete ASL course.
- Shared scaffolding ahead of feature-specific UI; Braille first because its basic assets are self-contained, then ASL, with Morse improvements interleaved.
- Roadmap is the prioritized source of truth. The Morse technical design and ASL/Braille curricular design provide detail, not duplicate independent priority lists.

## Authoritative sources for instructional design

- National Association of the Deaf — [Learning American Sign Language](https://nad.org/knowledge-hub/american-sign-language/learning-american-sign-language/) (ASL grammar, expression, fingerspelling limitations).
- Lifeprint / ASL University — [ASL lessons](https://www.lifeprint.com/asl101/lessons/lessons.htm) (fingerspelling, receptive practice, vocabulary, grammar and Deaf culture).
- American Printing House for the Blind — [Braille Brain](https://www.aph.org/blog/introducing-braille-brain/) (programmed progression through UEB uncontracted and contracted).
- Perkins School for the Blind — [GoTap Braille](https://www.perkins.org/resource/gotap-braille-ipad-app-framework-teaching-braille/) (tactile discrimination, cells/words, auditory feedback).
- American Printing House — [Braille Bridge](https://www.aph.org/product/braille-bridge/) (meaningful real-world contracted and uncontracted reading).

## Continuity / next action

Next implementation: **Braille whole-word recognition and review, ASL timed word sequences with accurate J/Z movement**, plus educator/asset validation. Then prioritize **AUTH-0/1 optional sign-in plus real cloud sync**, followed by AUTH-2 magic links, before the deeper specialist-dependent training phases. Morse natural-language phrase copy and retention remain important P1 work to interleave. Track CI outcomes and treat defects as higher priority. After each substantial change update this file, `docs/PROJECT_HANDOFF.md`, relevant technical docs and Google Drive project handoff + roadmap; link verified commits and Actions outcomes. See `docs/ASL_BRAILLE_GUIDED.md` for story-level spec.

## Implementation increment — December 12, 2026

**VERIFIED (Actions 48940257124):** `src/guided/curriculum.ts`, `progress.ts`, `GuidedTraining.tsx`, `guided.css` and unit/browser tests now provide a small shared lesson contract, local per-course progress and contextual Guided/Flashcards selector in Study for ASL and Braille. Braille includes six-dot orientation, alphabet groups, composition via six accessible toggles, digits (with indicator); ASL provides staged handshape recognition and J/Z motion notes. Each course uses 15 prompts and two passing sessions at >=90% to unlock the next stage. Progress is separate from existing Morse/general state. See [GUIDED_TRAINING.md](GUIDED_TRAINING.md).

**Not yet delivered:** ASL timed fingerspelling words, expressive production scoring, authentic signer videos, Braille whole-word guided recognition, tactile learning, UEB capitalization/contractions, long-term spaced scheduling. Prioritization remains owned by this roadmap; do not call these initial courses full ASL or tactile Braille instruction.

### Release verification: December 12, 2026

At SHA `b2d45d2f3f0bacf54bf4be0867d83f942c06b592`, [GitHub Actions 48940257124](https://github.com/davidlwatsonjr/speakeasy/actions/runs/48940257124) completed successfully, including **40 passing unit tests**, accessibility lint, TypeScript/Vite production build, 45-file offline-cache verification, Playwright/axe tests exercising ASL/Braille guided views, Braille dot composition, existing Morse and flashcards, and GitHub Pages deployment. All later commits must be checked independently. These are working introductory guided courses—not full-ASL instruction, tactile Braille proficiency or expert-validated teaching efficacy.

## Verified code release — 2026-12-12 (authentication dormant)

The optional account/cloud-sync source, dedicated API test code and feature flag gates passed GitHub Actions [48943438769](https://github.com/davidlwatsonjr/speakeasy/actions/runs/48943438769), commit `880db62db03ad8208a5b599dcb421f7bf3f3dc54`. The build passed **48 Vitest tests**, **3 Node-native backend tests**, accessibility lint, offline verification and Playwright/axe, and published GitHub Pages. **No production Firebase app/API configuration or backend deployment has occurred.** Thus AUTH-0 code exists, AUTH-1/2 are implemented at source level but blocked on real identity/backend and device acceptance; AUTH-3 remains partial, including manual conflict resolution rather than automatic event-level merges, with deletion/export pending. Follow [AUTH_IMPLEMENTATION.md](AUTH_IMPLEMENTATION.md).
