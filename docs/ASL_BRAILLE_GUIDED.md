# Proposed Guided Curricula — ASL Fingerspelling and Braille

**Status: PLANNED ONLY, no code implementation.** 2026-12-12. Prioritization is owned by [ROADMAP.md](ROADMAP.md).

## ASL track: Fingerspelling first

### Instructional constraints

The current app contains stylized SVG alphabet depictions, including J and Z as movement illustrations. Static letter cards are not demonstrations of real transition timing, nonmanual cues, or conversational ASL; ASL has grammar and vocabulary beyond fingerspelling. Label this clearly. Avoid automated webcam scoring or generalized "fluent in ASL" badges. Any authentic sign/motion videos require signed permission or appropriate licensing, accuracy review by fluent Deaf/ASL educators, and offline bundling/caching strategy.

### Proposed lessons

1. **Orientation:** hand dominance, handshapes, palm orientation, movement J/Z, ergonomics and Deaf culture context; explain limits of diagrams.
2. **Handshape families:** small subsets arranged by *shape similarity* and visually distinct contrast pairs, with explicit expert validation of grouping.
3. **Recognition:** identify signs from static depictions, separate visually confusable letters, progressively reduce hints; track errors, not just binary mastery.
4. **Fingerspelling sequences:** 3–9 letter words with per-letter animated progression and adjustable speed/interval, replay with all signs removed before typing; J/Z movement treated accurately.
5. **Production/self-assessment:** guided practice prompts and self-check rubric (shape, orientation, motion); no unvalidated automatic correctness claims.
6. **Next-stage resource path:** properly licensed native-signer video sequences, nonmanual markers and real-world receptive variation; only after content review.
7. **Future full-ASL:** separate curriculum with vocabulary, syntax, space, expression and Deaf-cultural instruction; not a linear "alphabet level 7."

### v1 scope / acceptance

- Guided/Flashcards choice appears only when solely ASL selected, parallel to Morse.
- Three short handshape lesson clusters or carefully reviewed grouping; introductions, recognition practice, error remediation and Word Recall reuse.
- Existing local 26-letter cards remain accessible; J/Z motion is clearly presented, not measured from static assets.
- Completion measured by two accurate short sessions as a **configurable default**, not treated as pedagogically validated yet.
- Keyboard/touch controls, no forced camera, guided progression and opt-out, screen reader descriptions and responsive/offline CI.
- Collect no personal video or training analytics remotely.
- Validate accuracy/assets and appropriateness with a Deaf fluent ASL educator before promoting beyond self-paced fingerspelling.

## Braille track: visually represented uncontracted UEB

### Instructional constraints

The six-dot representations are **visual**. A screen without tactile output cannot teach tactile discrimination or genuine braille reading by touch. Be explicit and offer accessible descriptions, keyboard input and compatible external resources. Use Unified English Braille as the target ruleset and validate number/capital signs before expanding. Existing letter and digit data can power v1; contractions and punctuation must not be improvised.

### Proposed lessons

1. **Orientation:** cell geometry and numbering (left 1-2-3; right 4-5-6), raised versus unraised dots, tactile vs visual distinction.
2. **Letters A–J:** top-dot foundations and cell discrimination; dot-number awareness.
3. **Letters K–T:** systematic addition of dot 3 to A–J patterns; compare close cells.
4. **Letters U–Z:** additional dot patterns, W exception, confusable-cell drills.
5. **Read cells and words:** randomized symbols, uncontracted 3–9 letter words, spaced review and error-pair practice.
6. **Write cells:** accessible six-dot on-screen entry and optional six-key Braille-style keyboard layout; show synthesized cell and label.
7. **Digits:** UEB numeric indicator followed by A–J patterns (1–0), read/write and numeric-mode boundaries.
8. **Next UEB stages:** capital indicator, punctuation, contractions, sentences and meaningful passages; review standard rules with a qualified Braille instructor.
9. **Tactile extension:** optional embosser, refreshable display or tactile activity companion; not included until hardware/testability and expertise are available.

### v1 scope / acceptance

- Guided/Flashcards choice only for sole Braille selection. Progress independent from generic flashcard mastery and Morse training.
- Lessons organized by dot-structure, not only alphabetical order.
- Reading and dot composition, numbers, words; recognition of cell patterns and common confusions.
- Device independent controls and no reliance on color; no visual-only feedback for correctness. Browser 320px, high zoom, keyboard, screen-reader, offline CI.
- Explicit disclaimer: **visual Braille practice, not tactile Braille proficiency**.
- Standards-aligned expansion requires checking with APH/UEB references and practitioner review; avoid unreviewed Grade 2 contractions.
- Existing sessions and deep links continue to work.

## Common architecture acceptance

- Minimal generic contract: LessonDefinition + CourseAdapter + TrainingProgress; per-course pure generators/scorers; React shell reused for drill navigation, progress, results and focus management.
- Storage namespaced by course/version. Document migration, reset and backup semantics.
- Follow current SpeakEasy direct-to-main workflow; unit tests + axe/Playwright + build + offline verification gate Pages.
- Cross-course selection continues regular combined practice; contextual Guided appears only for one selected system.
- Retention and spaced review should be based on actual attempts, not simply time in a view.
- No unsupported learning-effectiveness claims, external tracking, monetization material, or network media dependencies.

## References

- National Association of the Deaf: https://nad.org/knowledge-hub/american-sign-language/learning-american-sign-language/
- ASL University: https://www.lifeprint.com/asl101/lessons/lessons.htm
- APH Braille Brain: https://www.aph.org/blog/introducing-braille-brain/
- Perkins GoTap: https://www.perkins.org/resource/gotap-braille-ipad-app-framework-teaching-braille/
- APH Braille Bridge: https://www.aph.org/product/braille-bridge/
