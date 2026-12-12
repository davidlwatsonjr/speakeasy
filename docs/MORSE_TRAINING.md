# Morse training architecture and delivery

Status: Implemented phases 1–3 and initial phase 4 (December 2026). The curriculum is optional, does not gate ordinary Study/Test/Type, and is only offered when Morse is the sole selected system.

## Instructional foundation
- Koch: audio-first character recognition, K/M first, one character added per level. 39 levels covering 40 characters in a configurable ordered dataset.
- Advancement: two separate, consecutive 20-question Koch sessions at >=90% accuracy. An unsuccessful session resets the pass streak without revoking unlocked content. The final lesson stays unlocked.
- Farnsworth: 20 WPM per character and 5 WPM effective default, independent adjustable controls; only intercharacter and interword spacing stretched. Reference PARIS=50 timing unit derivation in timing.ts.
- Instant recognition: 15 audio-only prompts weighting unseen and previously mistaken characters; records latency from end of transmission, not initial play.
- Head copy (initial): five short dictionary words (3–6 letters), available only after enough characters have been learned to yield 12+ candidates. Words are not shown until submission; requires typed answer. Does not automatically grant Koch progress.

## Implementation
- `src/morse/audio/timing.ts` — deterministic testable tone-event timeline and Farnsworth spacing.
- `src/morse/audio/scheduler.ts` — Web Audio synchronized oscillator schedule, click-free ramps, cancellable playback.
- `src/morse/curriculum/lessons.ts` — lesson order, mastery qualification, per-character confusion/latency, adaptive selection and bounded history.
- `src/morse/curriculum/progress.ts` — versioned local persistence; no account or server.
- `src/morse/MorseTraining.tsx` — responsive guided curriculum, audio-only prompting, repeat/replay, feedback, results, speeds and adaptive practice.
- `src/morse/morse.test.ts` — math, masteries and adaptation.
- `scripts/a11y-browser.mjs` — verifies navigation, key focus, settings, offline and Morse training.

## Playback and safety
All symbols use the canonical Morse mapping from `src/data/courses.ts`. The answer is hidden until the prompt has completed and the learner has answered. Timing uses Web Audio scheduled audio events independent from browser repaint/interval time. UI input is activated only after the announced audio duration and replay restarts the prompt. Playback is stopped when leaving the training component. Audio contexts can require activation through a user gesture; the Start / Replay controls provide that gesture.

## Progress model
`speakeasy:morse-training:v1`: lesson, qualifyingPasses, per-character asked/correct/latency/confusions, last 50 training sessions. Scores reflect one submitted answer per prompt and total replays. Koch unlocks are independent of generic flashcard mastery. Progress in existing keys is preserved.

## Acceptance and remaining work
Implemented: accurate Farnsworth tone plan, replay, pitch/volume, lesson advancement, weak-character weighting, audio-only word copy, offline bundling and responsive app integration.
Pending: sending/keying with timing feedback, structured phrase copying, common CW procedures/call signs, weak signal simulations, optional advanced speed drills, alternative Koch orders, cross-device synchronization, and usability evaluations with radio learners. Do not consider these delivered.

## Training references
ARRL learning Morse code: https://www.arrl.org/Learning-Morse-Code
ARRL Farnsworth timing standard: https://www.arrl.org/files/file/Technology/x9004008.pdf
Koch method ordering: https://learnmorse.app/learn/koch-method/
