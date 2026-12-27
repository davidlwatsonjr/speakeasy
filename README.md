# SpeakEasy

> **Project continuity:** Start at [docs/PROJECT_HANDOFF.md](docs/PROJECT_HANDOFF.md) for verified state, priorities, repo and Google Drive documents. Update the handoff in both places after material work.

> **Single feature roadmap:** [docs/ROADMAP.md](docs/ROADMAP.md) covers Morse, ASL and Braille together. Braille and ASL now have initial guided courses; see [guided training implementation](docs/GUIDED_TRAINING.md) for scope and current verification.

**Learn a new way to communicate.** A static, mobile-first React + TypeScript learning app for ASL fingerspelling, visual uncontracted English Braille, and International Morse code.

## Practice modes

- **Study:** Flip cards, reverse front/back, save favorites, self-rate, track mastery.
- **Test:** Letters or words; symbol-to-text and text-to-symbol; 10 questions, 60-second sprint, or 3-minute session. Words read from symbols are typed; reverse questions offer four choices. Results include accuracy, mean response time, correct answers/minute, and correct characters/minute.
- **Type:** Encode-only text conversion to ASL fingerspelling, visual Braille and Morse representations; selecting Type focuses/selects the input. Morse audio is optional in Settings, and dedicated Morse listening exercises generate tones offline.
- Saved progress, favorites, audio preference, and last 50 test sessions remain in localStorage, with a compatible local progress key. Guest practice works without an account. Activated accounts can sync progress across devices.

## Notes

ASL here covers the *fingerspelling alphabet*, not ASL as a language; J and Z require motion and use static illustrations of the motion paths. Word tests avoid those moving letters until animated references are available. Braille is a **visual** representation only and does not teach touch, contractions, or encoding capitalization marks. The Morse examples use International Morse code.

## Local development

```bash
npm install
npm test
npm run build
npm run dev
```

## Deployment

GitHub Actions uses Node.js 24 to run tests, build a production Vite bundle, inject the app assets into the service-worker precache and publish `dist/` to GitHub Pages.

Unknown paths use the branded static `public/404.html` with an HTTP 404 status, a home link and no search indexing. Release tests exercise nested missing URLs without JavaScript and check keyboard access and accessibility.

Custom domain: `speakeasy.davidlwatsonjr.com` (`public/CNAME`). Select GitHub Actions as Pages source; add the DNS CNAME pointing to `davidlwatsonjr.github.io`.

The PWA manifest and app icons are in `public/`; all assets required to study (including local ASL alphabet illustrations) are hosted in the repository and cached for offline use after first successful load.

## Renaming the repository and domain

GitHub repository name: `speakeasy` (rename from `alltheways` in Settings → General).

The browser treats the old and new subdomains as separate origins. Existing localStorage does not transfer automatically. On the old domain, back up the localStorage value `alltheways:state:v1` before moving the Pages custom domain; import it into the new domain using the browser console if retaining personal progress is important.

## Offline-first verification

SpeakEasy is a static progressive web app. Every feature (Study, Test, Type, local progress, Braille and ASL graphics, and Morse playback) works without internet **after the initial online load has installed its service worker and cached all assets**.

- Fonts (DM Sans and Outfit) are bundled locally from Fontsource, not loaded from Google Fonts.
- The build enumerates every published file, creates a revision-specific precache, and checks its completeness. A failed cache installation leaves the prior working version active.
- There is no visible offline-status banner. Open the app online at least once and allow the service worker to cache the application before testing offline.
- To test, launch the app online and wait for that status, switch to airplane mode, completely close it, reopen from your home screen, and exercise all three modes and J/Z diagrams. Your quiz scores and favorites remain on the device.
- Progress is in localStorage. Private browsing, clearing site data, or changing devices can erase it. The first visit on a new device still requires a connection; GitHub Pages cannot be visited offline before the app is cached.
- External links and app updates require internet. Guest practice works offline. Account sign-in and cloud progress sync require a connection.

CI runs unit tests, compiles the app, precaches the complete site, and simulates an offline service-worker launch. A missing file, remote CSS dependency, or offline loading failure fails the production build.

## Discoverability and SEO

The root page has static introductory content, a canonical URL, social metadata and WebApplication structured data. Three standalone, crawlable reference guides under `public/learn/` link to the corresponding interactive course and are included in the offline cache. `public/robots.txt` and `public/sitemap.xml` expose the four canonical URLs. The app reads the optional `?course=asl|braille|morse` parameter to open a course directly. Query variants use the homepage canonical. Submit the sitemap in Google Search Console after verifying the site; review indexing, search queries and Core Web Vitals periodically. No analytics or external runtime dependencies are added.

## Deep links

Use root query parameters rather than path-based client routes, so GitHub Pages and the offline service worker both serve the same app for direct visits.

- `/?course=asl&mode=study&card=J` opens the J flashcard.
- `/?course=braille&mode=study&filter=numbers&card=3&reverse=1` opens a reversed number card.
- `/?course=morse&mode=test&unit=word&direction=decode&length=60` preconfigures a 60-second word test. The learner must press Start.
- `/?course=braille&mode=type` opens Braille encoding (Type is encode-only).

The URL follows course, mode, and public study card or test configuration. Browser Back/Forward restores course and mode entries; changes within a mode replace the current URL. The app no longer exposes a copy-link control; addresses can still be copied from the browser. Favorites and review filters refer only to each device's own deck, and their current cards are never serialized. Typed messages, audio preferences, quiz attempts, and progress are excluded from deep links. Unknown or unsupported parameters fall back safely. Installed-app shortcuts open each course where supported. The guide reference charts link directly to individual cards. Query variants retain the homepage canonical for SEO.

## Accessibility

The app targets WCAG 2.2 AA. Keyboard-accessible custom selectors, guided lessons, native modal focus containment, non-color answer feedback, readable symbol descriptions, responsive reflow and local accessibility preferences are supported. Timed tests are optional; a 10-question untimed session and accuracy-only display are available. Morse speed and volume are adjustable offline. Automated checks do not by themselves establish WCAG conformance; manual screen-reader, zoom and assistive-technology testing remain necessary. ASL descriptions are supplementary to visual handshapes; Braille is visual or dot-position instruction, not tactile instruction.

Run `npm run lint:a11y` for static JSX accessibility checks. After `npm run build` and `npx playwright install chromium`, run `npm run test:a11y` for axe WCAG 2.2 AA checks, keyboard tab and question focus tests, settings dismissal and persistence, and 320 CSS-pixel reflow. Both checks gate Pages deployments.

## Guided word practice

Visual Braille Study adds uncontracted 3–6 letter words after the digits lesson. Read the cells in order and type the word. The drill mixes missed words and letters into later sessions.

ASL Study adds 3–9 letter fingerspelling recall after the mixed alphabet lesson. Step through handshapes at your own pace or choose timed playback, then type the word or replay it. Guided word prompts omit J and Z pending validated motion assets. Both lessons work offline and use the existing course progress.

## Word Recall (sequential visual word test)

Under **Test → Word Recall**, choose an easy/normal/hard/expert pace and a 5-, 10- or 20-word session. Each word has 3–9 letters and appears one encoded letter at a time (ASL handshape, Braille cell or Morse pattern). The last letter disappears before text entry appears. Replays restart the whole word and are counted. Incorrect guesses can be retried without revealing the answer; **Skip** reveals it and records an unsolved item. The session records **successful words, first-try rate, attempted-answer accuracy, attempts per success, replays, and average seconds to completion** (from initial playback, including replays). Results persist locally with other test sessions. The complete, locally bundled 7,270-word dictionary is credited in `src/data/WORD_RECALL_LICENSE.md` and does not require a network connection.

## Simplified controls and multi-language display

Use the single toolbar below the header to choose one, two, or all three systems and switch between Study, Test, or Type. The language selector is an accessible custom multi-select; the mode and test configuration fields use matching custom listboxes. Multiple systems display in parallel on flashcards, standard tests, sequential Word Recall, and live encoding. Study options and optional Morse audio are in Settings. Type is encode-only; selecting Type focuses the text area and selects its content. In-app link copying and the offline-status banner have been removed without disabling deep links, local progress, or offline support.

## Settings and progress dialogs

A compact footer links back to https://davidlwatsonjr.com. The Settings dialog has keyboard-accessible tabs for Study, Audio and Accessibility; the separate Progress dialog reports per-language letter mastery and recent saved test results, with the optional destructive progress reset in that dialog alone. Both native dialogs constrain their height to the visual viewport and scroll internally on small screens; focus returns to the invoking header control on dismissal.

## Guided Morse Training (December 2026)

When selecting Morse alone in **Study**, the default contextual view is **Guided training**, with **Flashcards** as an unrestricted alternative. Other language combinations retain their existing Study experience. The Morse course introduces audio-first Koch lessons (starting K and M, introducing one character per lesson), Farnsworth spacing, adaptive instant recognition, and a first head-copy word drill once enough alphabet letters are learned. All training is synthesized and stored locally; no backend, account, network audio, payment features, or subscription are required.

Character and effective WPM are independent (default 20 and 5), with adjustable frequency and volume. The scheduler uses Web Audio clock events and 1/3 element ratios; Farnsworth widens letter and word gaps only. The audio prompt is hidden from the answer UI until after playback. Every Koch lesson requires two distinct 20-question sessions scoring at least 90% to advance. Recognition sessions weight weak characters, and training persists in `speakeasy:morse-training:v1`; existing preferences and test history are not migrated or overwritten. Data deletion from Progress also clears the Morse training key.

Code is split into `src/morse/audio`, `src/morse/curriculum`, and `src/morse/MorseTraining.tsx`, with timing and advancement unit tests. Guided training covers receiving first; sending/keying, head-copy phrases, simulated QSOs, simulated signal noise, alternate character orders and multi-device sync remain planned, **not implemented**. See `docs/MORSE_TRAINING.md` for implementation details, testing and remaining tasks.

### Morse Head Copy progression (December 2026)

Three levels of audio-only copy are gated by the learner's unlocked Koch characters: 3–4 letter words, 5–7 letter words, and two-word groups. Progress summarizes the last ten listening sessions; users may opt in to a suggested 1-WPM effective-speed increase after consistently strong results. The source of truth for current verification and the remaining work is [docs/PROJECT_HANDOFF.md](docs/PROJECT_HANDOFF.md); the technical design is in [docs/MORSE_TRAINING.md](docs/MORSE_TRAINING.md).

## Guided Braille and ASL (December 2026)

When exactly one language is selected in **Study**, **Guided training / Flashcards** is available for Braille and ASL as well as Morse. Braille Guided includes six-dot orientation, A–J / K–T / U–Z, six-dot visual cell composition, and numbers with the numeric indicator. ASL Guided includes alphabet handshape recognition in staged groups, moving-letter notes for J/Z, and mixed alphabet review. Each guided session has 15 prompts; two sessions scoring at least 90% advance. Wrong answers are tracked for review. The progress keys `speakeasy:guided:braille:v1` and `speakeasy:guided:asl:v1` are separate from general card mastery and Morse progress. The separate Progress dialog shows both curricula; deleting local progress clears all guided state.

**Scope:** Visual Braille training does not teach tactile recognition, and static ASL fingerspelling illustrations are not a full ASL language course. Authentic signer videos, contractions, tactile practice, longer words and production assessment remain on the [unified roadmap](docs/ROADMAP.md). Implementation and tests: [docs/GUIDED_TRAINING.md](docs/GUIDED_TRAINING.md).

## Privacy

The public [Privacy Policy](https://speakeasy.davidlwatsonjr.com/privacy/) explains guest storage, optional accounts, progress sync, data retention and request-based export/deletion. It is accessible without signing in from the footer and account panel, and available offline after the current app cache installs. Account export/deletion UI and cloud deletion hardening remain on the roadmap.

## Optional accounts and cross-device progress

The production pilot reached Google sign-in and the cloud progress lookup. The latest source batches the five progress records into one authenticated `GET /v1/progress` request and schedules a sync every two seconds for an active, online account, matching NextHarbor’s interval. The backend uses Firestore `getAll` for the five documents. In-flight syncs do not overlap. Verify the matching Cloud Run and Pages releases and test two-device progress with the Account dialog closed. Email magic-link delivery, same-account linking and mobile/PWA callbacks remain separate acceptance checks.

See the [project handoff](docs/PROJECT_HANDOFF.md), [authentication setup](docs/AUTH_IMPLEMENTATION.md) and [API contract](server/README.md).

## Release identity and updates

The footer shows the automatically calculated semantic app version (Git release tags are authoritative) and the running build identifier (short Git commit SHA in CI). The published `version.json` identifies the latest build; compare it with the footer to check for a stale tab. Foreground tabs check for updates every minute and on focus/reconnect. A nonmodal notice offers Update now or Later; updates never reload automatically. Existing offline data is retained. Run `npm run test:release` against a fresh production build to verify the real service-worker update flow. See [AGENTS.md](AGENTS.md) for release policy.

### Visual regression evidence

After the normal build, run `npm run test:visual` (Chromium installed). Synthetic guest Language and Mode dropdowns at 320/768/1280 CSS pixels check target size, arrow alignment/inset, text overlap, keyboard focus restoration and reflow. CI compares matched screenshots against the previous main revision and uploads `visual-evidence` (candidate, base and advisory highlighted pixel differences). The build identity footer is masked; no external requests or real user progress are used. Existing axe, offline, release, unit and API gates remain mandatory.

Release automation, user-facing notes and the curated public roadmap: see [release-notes/README.md](release-notes/README.md).

## Daily practice, reminders and installed app shortcuts

Study offers a daily symbol review for the selected communication systems. Previously missed or overdue symbols are prioritized, then unfamiliar symbols; early reviews do not inflate spacing. Correct due reviews advance through 1-, 3-, 7-, 14- and 30-day intervals, and a miss returns the card to one day. Daily practice covers letter symbols (ASL J/Z excluded pending qualified motion review). Ordinary flashcard and standard/recall test symbol ratings also contribute to the goal; guided-course sessions retain their separate pedagogy and progress. Each eligible symbol/system counts once per local calendar day. A 5/10/15/20-symbol goal and recent completed-day streak are saved in the existing optional synced profile; goal changes after the first review apply the following day. Prior mastery is retained, and streaks begin with new rated activity.

Settings → Study includes opt-in daily reminders at a chosen local time. In-app reminders appear while the app is open and the goal is incomplete; dismiss for the day or disable any time. Download a recurring calendar reminder for closed-app alerts; importing, editing and removing that event is managed in the user's calendar. No background push service or OS notification permission is required.

The manifest shortcuts use distinct ASL, Braille and Morse icons and open each system's Study view. On platforms supporting installed PWA share targets, share text into SpeakEasy to open Type with the current language selection. The service worker accepts a same-origin POST and hands off at most 120 characters using an opaque one-time token and a short-lived local cache entry; shared text never enters the URL, learning profile or cloud sync. The browser test exercises the real offline share path; OS-level installation, shortcut and share-sheet acceptance remains device-specific.
