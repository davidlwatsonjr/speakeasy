# SpeakEasy — Shared Guided Training Implementation

**Updated:** December 12, 2026. **Status: VERIFIED** in [Actions 48940257124](https://github.com/davidlwatsonjr/speakeasy/actions/runs/48940257124), including Pages deploy on 2026-12-12, SHA `b2d45d2f3f0bacf54bf4be0867d83f942c06b592`. The prioritized backlog is [ROADMAP.md](ROADMAP.md), and user-facing curriculum design is [ASL_BRAILLE_GUIDED.md](ASL_BRAILLE_GUIDED.md).

## Delivered first increments

- `src/guided/curriculum.ts`: pure `GuidedLesson`, alphabet/symbol course definitions, prompt generation, dot comparison and explicit two-session threshold.
- `src/guided/progress.ts`: versioned persisted progress, migration-safe parsing, bounded attempt histories, errors-to-review aggregation. Two separate keys, `speakeasy:guided:asl:v1` and `speakeasy:guided:braille:v1`.
- `src/guided/GuidedTraining.tsx`: contextual Study course UI, lesson map, 15-question sessions, typed visual recognition, accessible six-dot composition, immediate feedback, mastery progression and progress summary.
- `src/guided/guided.css`: compact responsive layout with 44px+ controls and high-contrast compatibility.
- `src/guided/guided.test.ts`, `scripts/a11y-browser.mjs`: lesson definitions, accessibility, progress, keyboard interactions, composition, and normal flashcard fallback.
- `src/main.tsx`: Guided/Flashcards switch only when one ASL or Braille course is selected in Study, separate from Morse Guided. Progress dialog reads both progress stores; reset clears all guided stores. Existing multi-language practice, tests and Type remain unchanged.

## Course details

**Braille visual v1:** Orientation depicts dot numbering left 1/2/3, right 4/5/6. Lesson stages: cell foundations A–E, A–J, K–T, U–Z, composition using toggled six-dot buttons for A–Z, then digits 1–0. Digits show number indicator + the appropriate A–J-derived cell. The composition lesson tests the character's cell (not full numeric prefixes); it contains letters only. Learners should be told this is *visual practice*, not tactile proficiency. No contractions or formal UEB grammar beyond basic numeral representations.

**ASL fingerspelling v1:** Staged static handshape recognition, closely related handshape families, orientation reminders and explicit movement descriptions for J and Z. This does *not* teach full ASL grammar, conversation or expressive fluency. The existing SVGs are educational aids, not video-based validation. Specialist review of motion/handshape assets is outstanding.

**Progress:** Each lesson includes 15 prompts: its published symbols plus up to five from earlier recognition lessons, weighted toward unseen and missed ones with the Morse picker. Quick recognition flashes any learned symbol and, like a lesson ended early, is saved for review without changing the unlock count; two successful sessions with >=90% correct (14/15) advance. One unsuccessful session resets the qualifying streak, not completed lessons. Wrong answers enter the local "Worth reviewing" summary. No separate clock or time-pressure threshold. Local progress is independent of generic flashcard mastery and Morse lessons. Browser storage clearing/Private browsing can erase it.

**Drill flow (shared with Morse):** `src/training/` holds the header, progress track, answer keys, results and finish sound. A right answer advances on its own; a miss leaves the prompt open, and only the first answer is graded. Type or tap an answer; for Braille composition, 1–6 (or F D S / J K L) raise dots and the finished cell advances without Enter. A finished word also advances without Enter; ASL words play by themselves (one at a time under reduced motion), and typing stops playback. `scripts/training-browser.mjs` plays whole lessons by keyboard.

## Scope limitations

This first iteration does **not** contain Braille guided word lessons, full tactile practice, contracted Braille, six-key chord input, ASL timed fingerspelling sequences, true signer transition video, handshape recognition via camera or self-recorded assessment. It is not enough to claim a full course in either language.

## Implementation and verification

Commands: `npm test`, `npm run lint:a11y`, `npm run build`, `npm run test:a11y`. CI in `.github/workflows/deploy.yml` also checks service-worker offline install, browser accessibility and responsive reflow before publishing GitHub Pages.

For any new task verify latest repo head and Actions run, fix CI failures without disabling tests, and update `PROJECT_HANDOFF.md`, `ROADMAP.md` and the Google Drive handoff/roadmap. Follow user preference: small atomic commits directly to main, no pull requests.

## Next increments

1. Braille guided word reading, confusion-focused review and meaningful uncontracted sentences with verified numeral/capitalization rules.
2. ASL timed receptive fingerspelling with movement-accurate J/Z assets and expert-checked recognition groupings, then manually assessed production rubric.
3. Shared longer-term retention model and optional progress export/import.
4. Morse curated natural-language phrase copy remains a cross-track P1 candidate; reassess rather than strictly following one language.

## Release evidence

[GitHub Actions 48940257124](https://github.com/davidlwatsonjr/speakeasy/actions/runs/48940257124) succeeded, with 40 unit tests, accessibility lint, Vite production build, offline precache/launch verification and Playwright/axe tests for Braille and ASL guided curricula, Braille composition, progress dialogs, regular flashcard fallback and the existing Morse training. This is automatic regression evidence; manual assistive technology and educator reviews are still pending.

## Guided word lessons

The Braille word lesson follows digits and presents one uncontracted whole word at a time. The ASL word lesson follows mixed alphabet and presents static handshapes at a selected Word Recall pace or one step at a time. Both use 15 distinct offline dictionary items with up to five prompts drawn from recent errors when available. Existing lesson indices and storage keys are preserved. ASL motion validation and adding J/Z to scored word sequences remain part of the motion phase.
