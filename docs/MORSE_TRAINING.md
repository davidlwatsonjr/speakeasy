# Morse training architecture and delivery

Status: Implemented phases 1–3 and expanded phase 4 (December 2026); verified successfully in GitHub Actions run 48937512665 on 2026-12-12. The curriculum is optional, does not gate ordinary Study/Test/Type, and is only offered when Morse is the sole selected system.

## Instructional foundation
- Koch: audio-first character recognition, K/M first, one character added per level. 39 levels covering 40 characters in a configurable ordered dataset.
- Advancement: two separate, consecutive 20-question Koch sessions at >=90% accuracy. An unsuccessful session resets the pass streak without revoking unlocked content. The final lesson stays unlocked.
- Farnsworth: 20 WPM per character and 5 WPM effective default, independent adjustable controls; only intercharacter and interword spacing stretched. Reference PARIS=50 timing unit derivation in timing.ts.
- Instant recognition: 15 audio-only prompts weighting unseen and previously mistaken characters; records latency from end of transmission, not initial play.
- Head copy: tiered copy of five 3–4 letter words, five 5–7 letter words, or five two-word groups (each word 3–6 letters), unlocked dynamically by the characters learned in Koch. Candidate pools are derived from the bundled dictionary; no network calls. Words are not shown until submission; head-copy outcomes never grant Koch advancement.
- Listening trends: average accuracy, replays per prompt and seconds per prompt for the latest ten Koch/head-copy sessions. Voluntary +1 effective-WPM suggestion after two head-copy sessions scoring >=80% with <=1 replay/prompt. This is not automatic speed progression and does not modify historical results.

## Implementation
- `src/morse/audio/timing.ts` — deterministic testable tone-event timeline and Farnsworth spacing.
- `src/morse/audio/scheduler.ts` — Web Audio synchronized oscillator schedule, click-free ramps, cancellable playback.
- `src/morse/curriculum/lessons.ts` — lesson order, mastery qualification, per-character confusion/latency, adaptive selection and bounded history.
- `src/morse/curriculum/progress.ts` — versioned local persistence; no account or server.
- `src/morse/MorseTraining.tsx` — responsive guided curriculum, audio-only prompting, repeat/replay, feedback, results, speeds and adaptive practice.
- `src/morse/morse.test.ts` — math, masteries and adaptation.
- `src/morse/headCopy.ts` / `headCopy.test.ts` — eligible words, tier unlocks, two-word generation, trends and speed recommendation.
- `scripts/a11y-browser.mjs` — verifies navigation, key focus, settings, offline and Morse training.

## Playback and safety
All symbols use the canonical Morse mapping from `src/data/courses.ts`. The answer is hidden until the prompt has completed and the learner has answered. Timing uses Web Audio scheduled audio events independent from browser repaint/interval time. Character drills need no Enter: a right answer plays the next sound, a wrong one stays silent and leaves the prompt open, so a repeated character is never mistaken for a miss. A key pressed during a sound is graded when it ends. Space replays. Only the first answer is graded; after two misses the answer is shown. Finishing a session plays a synthesized fanfare (longer when a lesson unlocks); ending early does not. Word copy still uses Enter. Playback is stopped when leaving the training component. Audio contexts can require activation through a user gesture; the Start / Replay controls provide that gesture.

## Progress model
`speakeasy:morse-training:v1`: lesson, qualifyingPasses, per-character asked/correct/latency/confusions, last 50 training sessions. Scores reflect one submitted answer per prompt and total replays. Koch unlocks are independent of generic flashcard mastery. Progress in existing keys is preserved.

## Acceptance and remaining work
Implemented: accurate Farnsworth tone plan, replay, pitch/volume, lesson advancement, weak-character weighting, audio-only word copy, offline bundling and responsive app integration.
Pending: curated multiword phrases and sentences, sending/keying with timing feedback, common CW procedures/call signs, weak signal simulations, advanced speed drills, alternative Koch orders, cross-device synchronization, and usability evaluations with radio learners. Do not consider these delivered.

## Training references
ARRL learning Morse code: https://www.arrl.org/Learning-Morse-Code
ARRL Farnsworth timing standard: https://www.arrl.org/files/file/Technology/x9004008.pdf
Koch method ordering: https://learnmorse.app/learn/koch-method/

## Verified release — December 12, 2026

Head-copy tiers, two-word playback, progress trends and optional speed suggestions passed the full GitHub Actions pipeline (unit tests, static accessibility, build/offline verification, Playwright/axe including new phrase-copy flow, and Pages publish) at `4bbdb05dc19b5da505430e7957f86eaa17813bab`. Workflow: https://github.com/davidlwatsonjr/speakeasy/actions/runs/48937512665. Continue tracking improvements in the shared project handoff.
