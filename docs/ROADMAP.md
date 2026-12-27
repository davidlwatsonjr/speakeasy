# SpeakEasy — Unified Product Roadmap

Reviewed December 13, 2026. [Project handoff and release history](PROJECT_HANDOFF.md).

This is the active cross-feature roadmap. Completed releases and current implementation evidence are in the project handoff. Fix verified accuracy and accessibility defects first. The initial guided word increments are implemented. Phase 4 is in pilot verification. Phase 5 tracks email magic-link acceptance.

## Product mission and boundaries

Make SpeakEasy an excellent, offline-first, accessible platform for learning **ASL fingerspelling**, **visual/uncontracted Braille**, and **Morse receiving**, with guided curricula that respect the fundamental differences among them. Do not conflate ASL fingerspelling with full American Sign Language; it is a complete language with grammar, movement, expression and cultural context. Do not claim that visually recognizing simulated Braille cells teaches tactile Braille reading. Future full-ASL and tactile training require appropriate specialist input and media/hardware.

Preserve compact two-dropdown navigation (Languages and Mode), multimode and multi-language free practice, Type, Word Recall, existing saved progress and deep links. Single-system Study may gain a contextual **Guided training / Flashcards** switch, following Morse. Store curricula separately from generic flashcard mastery; keep training offline without login.

## Active phases

| Phase | Priority | Work | Completion criteria |
| --- | --- | --- | --- |
| 1 | Critical | Accuracy and accessibility | Audit ASL J/Z motion, Braille dot and number-indicator data, and keyboard, screen-reader and narrow-screen behavior. Braille number-mode correction, keyboard focus and narrow-screen checks implemented. J/Z motion review continues in Phase 10. |
| 2 | High | Braille guided word reading | Implemented offline 3–6-letter whole-word recognition and error-focused review with existing progress preserved. |
| 3 | High | ASL receptive word practice | Implemented offline 3–9-letter recall with Word Recall pacing, manual stepping and replay. Guided scored words omit J/Z until Phase 10 validates motion assets. |
| 4 | High | Independent backend and Google sync | Google sign-in and the dedicated Cloud Run API have reached pilot testing. The client schedules a sync every two seconds for an active, online account, with one authenticated snapshot request per cycle. Verify the matching API and Pages deployments, then check automatic two-device sync with the Account dialog closed, guest import, offline recovery and Firestore usage. |
| 5 | High | Email magic links | Validate delivery, cross-device completion, same-UID provider linking, expired links and mobile/PWA callbacks. Keep the email feature flag off until these checks pass. |
| 6 | High | Sync hardening and privacy | Before broad rollout, verify retry durability and concurrent edits, improve event-level conflict merging, and implement account export/deletion, cloud progress deletion and abuse controls. Public [Privacy Policy](https://speakeasy.davidlwatsonjr.com/privacy/) added; verify deployment and register URL in OAuth Branding. |
| 7 | High | Natural-language Morse head copy | Add curated phrases and short sentences, calibrated speed progression and learner checks. Preserve offline playback and Farnsworth timing. |
| 8 | Medium | Shared retention and portable progress | Add spaced review, per-skill trends and portable local progress import/export. Keep mastery measures specific to each skill. |
| 9 | Medium | Uncontracted Braille conventions | Validate UEB capitalization, numeric mode and punctuation. Add uncontracted sentence practice and accessible six-key input. |
| 10 | Medium | ASL motion and production practice | Obtain rights-cleared signer video and qualified review, including J/Z movement and transitions. Add variable-speed receptive drills and a self-assessment rubric. Learner recordings stay local. |
| 11 | Medium | Morse sending and radio practice | Add keyboard and touch keying with timing feedback, followed by optional callsigns, Q codes, simulated exchanges and noisy-signal drills. |
| 12 | Blocked | Contracted and tactile Braille | Requires specialist-reviewed UEB content and suitable tactile hardware or materials. |
| 13 | Blocked | Full conversational ASL | Requires Deaf-informed curriculum, qualified review and rights-cleared video for vocabulary, grammar, expression and cultural context. |

## Architecture and release gates

SpeakEasy and Arcade each own their runtime services, identity, data and deployment credentials. SpeakEasy keeps its backend in `server/` with an independent Cloud Run deployment workflow. Portfolio-wide SSO is deferred unless demonstrated user value or substantial measured costs warrant a separate decision.

Preserve offline guest learning, deep links and saved progress. Run the existing unit, API, accessibility, build, offline and browser checks before release. Cloud releases also require verification against the staged service, including two-device recovery and project-scoped token validation. See [AUTH_IMPLEMENTATION.md](AUTH_IMPLEMENTATION.md) and [ASL_BRAILLE_GUIDED.md](ASL_BRAILLE_GUIDED.md).

## Suggested success metrics

Per learner and per system: lesson completion rate, first-try symbol/word accuracy, confusion pairs, 7/30-day retention, optional repetition count, time-to-accurate-recognition. Report progress by domain; don't merge ASL, Braille and Morse into a misleading single proficiency score. Review impact on regular Study/Test adoption and accessibility regressions. No analytics collection or external tracking by default.

## Authoritative sources for instructional design

- National Association of the Deaf — [Learning American Sign Language](https://nad.org/knowledge-hub/american-sign-language/learning-american-sign-language/) (ASL grammar, expression, fingerspelling limitations).
- Lifeprint / ASL University — [ASL lessons](https://www.lifeprint.com/asl101/lessons/lessons.htm) (fingerspelling, receptive practice, vocabulary, grammar and Deaf culture).
- American Printing House for the Blind — [Braille Brain](https://www.aph.org/blog/introducing-braille-brain/) (programmed progression through UEB uncontracted and contracted).
- Perkins School for the Blind — [GoTap Braille](https://www.perkins.org/resource/gotap-braille-ipad-app-framework-teaching-braille/) (tactile discrimination, cells/words, auditory feedback).
- American Printing House — [Braille Bridge](https://www.aph.org/product/braille-bridge/) (meaningful real-world contracted and uncontracted reading).

- Visual regression evidence: reuse Chromium and existing accessibility gates for shared dropdowns across phone/tablet/desktop. See README; Fixed 320px Mode menu overflow in 0.2.1. CI comparison and physical-device review complement existing acceptance, not replace it.

### December 27 scope decisions

The shared retention phase now includes daily personalized letter-symbol practice, configurable symbol goals and streaks, plus standard flashcard/test integration ([#11](https://github.com/davidlwatsonjr/speakeasy/issues/11)). Portable progress import/export remains separate work. Installed-app improvements: course shortcut icons ([#22](https://github.com/davidlwatsonjr/speakeasy/issues/22)), share text into Type ([#23](https://github.com/davidlwatsonjr/speakeasy/issues/23)), and opt-in practice reminders ([#21](https://github.com/davidlwatsonjr/speakeasy/issues/21)). Keep current status and acceptance in those GitHub issues rather than a second tracker. No push infrastructure or new cloud records introduced.
