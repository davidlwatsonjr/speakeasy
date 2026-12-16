# SpeakEasy — Authentication/Sync Implementation Handoff

**Updated December 15, 2026.** The production pilot reached Google sign-in and the cloud progress lookup. The latest source batches the five progress records into one authenticated `GET /v1/progress` request and schedules a sync every two seconds for an active, online account, matching NextHarbor’s interval. The backend uses Firestore `getAll` for the five documents. In-flight syncs do not overlap. Verify the matching Cloud Run and Pages releases and test two-device progress with the Account dialog closed. Email magic-link delivery, same-account linking and mobile/PWA callbacks remain separate acceptance checks. The setup steps and December 12 release evidence below describe the initial rollout.

## Source delivered

- `server/api.mjs`: small HTTP API with Firebase ID-token verification injected by `server/index.mjs`, fixed record key allowlist, exact SpeakEasy CORS origin, 60-KiB payload cap, per-record revision compare-and-swap, and deletion tombstones.
- `server/index.mjs`: Firebase Admin verification (revocation check) and Firestore transaction implementation in dedicated `speakeasyUsers/{uid}/progress/{key}` records. This server **must** run with a least-privilege Cloud Run service account. The dedicated `deploy-api.yml` workflow deploys Cloud Run on matching main-branch changes.
- `server/api.test.mjs`: Node-native server tests for origins, valid tokens, user isolation, revision conflicts, tombstones and malformed writes. `npm run test:api` runs alongside existing Vitest tests before Pages deployment.
- `src/cloud/snapshot.ts`, `api.ts`, `sync.ts`: five allowlisted local records only, schema-bound progress snapshots, versioned server reads/writes, per-UID local baselines, offline guest backup, explicit first-sync source selection, 3-way per-record conflict detection, manual keep-device / keep-cloud choices, and cached account data restored across sign-out. No unapproved `localStorage` keys are sent.
- `src/cloud/auth.ts`: Firebase client login with Google, email-link request and completion, email credential linking to the signed-in Firebase UID, and token retrieval. The email feature is independently gated.
- `src/cloud/AccountPanel.tsx`: optional accessible Account dialog with sign-in, guest vs cloud progress selection, sync state/Retry, conflict choices, email linking and sign-out.
- `src/main.tsx`: render Account only if configured, protect incoming email-link action parameters until completion, restore guest data if Firebase session disappears, prevent the older "local delete progress" action from unexpectedly deleting cloud progress.
- `vitest.config.ts`: excludes Node-native server tests from Vitest, which run separately.

## Required infrastructure boundary

SpeakEasy requires its own Firebase/GCP project, Firebase Auth users and provider configuration, Firestore database, Cloud Run service, service accounts, secrets, Artifact Registry and deployment pipeline. Keep the backend in `server/` in the SpeakEasy repository and deploy it with a dedicated Cloud Run workflow. Arcade is an architectural reference. Credentials and tokens are project-scoped, and SpeakEasy must reject Arcade tokens. Portfolio-wide SSO is deferred until there is demonstrated user value or a measured, substantial near-term cost impact that warrants a separate decision.

Separate projects may use the same Cloud Billing account for payment and reporting. This grants no runtime access, though a billing-account suspension can affect both projects. Firestore allows one free database per project. Cloud Run and Artifact Registry free usage aggregate by billing account. Start Cloud Run with request-based billing and zero minimum instances. Estimate requests, Firestore polling and writes, build/image storage and egress before provisioning, and review project spending after staging. Firebase currently allows 5 sign-in-link emails/day on Spark and 25,000/day on Blaze. Cloud Run requires billing enabled. Keep Google sign-in first and verify the dedicated project's quota and delivery before enabling magic links.

Pricing references: [Firebase plans](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans), [email-link quotas](https://firebase.google.com/docs/auth/limits), [Firestore quotas](https://firebase.google.com/docs/firestore/quotas), [Cloud Run pricing](https://cloud.google.com/run/pricing), [Artifact Registry pricing](https://cloud.google.com/artifact-registry/pricing).

## Configuration gates (no values are present by default)

GitHub repository Variables used **at build time** by `.github/workflows/deploy.yml`:
- `SPEAKEASY_FIREBASE_API_KEY`: Firebase public web API key.
- `SPEAKEASY_FIREBASE_AUTH_DOMAIN`: Firebase web Auth domain.
- `SPEAKEASY_FIREBASE_APP_ID`: Registered SpeakEasy web app ID.
- `SPEAKEASY_API_URL`: HTTPS URL of deployed SpeakEasy Cloud Run service.
- `SPEAKEASY_MAGIC_LINKS_ENABLED`: set to literal `true` **only after separate email-link acceptance**.

The static site hides Account unless **all first four** are populated. When enabled, Google is shown; email-link request/linking controls require the independent fifth flag. Link completion remains supported for an outstanding issued link after the flag is turned off.

Firebase setup:
1. Create or verify the dedicated SpeakEasy Firebase/GCP project, its web app, Google provider, exact authorized domain `speakeasy.davidlwatsonjr.com`, and billing plan.
2. Provision Firestore in the SpeakEasy project and use the `speakeasyUsers` collection.
3. Create a dedicated runtime service account with the **minimum Firestore access** necessary and authorized Firebase Admin token verification. No JSON service-account keys in repo or secrets.
4. Deploy `server/` from the SpeakEasy repository as a separate **manually approved** Cloud Run service in an appropriate GCP region. Set `FIREBASE_PROJECT_ID=$SPEAKEASY_PROJECT_ID`, max instances/traffic quotas, budget alerts, and `--allow-unauthenticated` for Cloud Run ingress **because every data route independently verifies Firebase ID tokens**; verify CORS, TLS and service account.
5. Run backend `npm install && npm test` inside `server/`, and root `npm install && npm test && npm run test:api && npm run lint:a11y && npm run build && npm run test:a11y`. Actual Firestore emulator/live staging tests are still required. Verify the domain, health endpoint, uncredentialed 401 and UID isolation.
6. Set the first four GitHub repository variables and deploy the static website. Verify Google sign-in and cross-device sync before treating AUTH-1 as released.
7. Only after Firebase Email/Password + email-link providers, quota/billing, modern action-link configuration, sender/domain and callback on desktop/mobile/PWA are validated, set `SPEAKEASY_MAGIC_LINKS_ENABLED=true` for AUTH-2 rollout. Never enable password login UI.

Example manual deployment (illustrative; confirm account names and permissions first):

```bash
# From the SpeakEasy repository root, after setting SPEAKEASY_PROJECT_ID to the dedicated project:
gcloud run deploy speakeasy-api --source ./server \
  --project "$SPEAKEASY_PROJECT_ID" --region us-east1 \
  --service-account speakeasy-api-runtime@$SPEAKEASY_PROJECT_ID.iam.gserviceaccount.com \
  --set-env-vars FIREBASE_PROJECT_ID=$SPEAKEASY_PROJECT_ID \
  --min-instances 0 --max-instances 2 --memory 512Mi \
  --allow-unauthenticated
```

The command is guidance **only**; no Cloud Run deployment was performed by this implementation session.

## Present sync semantics and limitations

- Guest mode remains available offline. The account controls are hidden until API/Auth config is complete.
- First sign-in chooses **keep account progress** or **upload current device**; no implicit merge. Guest data is backed up locally before switching.
- Each stored record is fetched/reconciled independently. Local-only changes upload with CAS; remote-only changes download and rehydrate the React app; divergent simultaneous changes pause for user resolution. The client periodically retries while online and foregrounded, but a last-moment page close may leave changes pending locally.
- Signed-out account data is cached per UID and can be restored when signing back into that UID, even after an offline sign-out. Restore triggers a subsequent normal conflict check.
- A conflict can be resolved by explicitly retaining the device or cloud copy; **automatic event-level merge of simultaneous sessions is NOT implemented**, and explicit choice can replace one side. A per-account local backup is kept for cloud replacement. Treat complex two-device reconciliation as a remaining AUTH-3 task.
- App progress is stored across five keys: profile/general study, Morse learning, Morse timing, ASL guided, Braille guided. Generic `speakeasy:state:v1` may grow larger than 60 KiB; if so the API rejects it and the client keeps a local copy. Splitting that record is a planned scalability hardening task.
- Cloud progress deletion, account deletion, account export, abuse-rate limits, server quotas, server emulator integration and automatic merge are **not finished**. The current local delete button intentionally refuses to delete while an account is active. **Do not make this available as a broadly advertised production service until required privacy/deletion and security flows are complete.**
- Email-link sender domain, quota, callback behavior, account linking/recovery, Firebase App Check and email deliverability remain external setup/test gates. Firebase free Spark plans publish low email-link quotas; verify the project itself.
- **Do not put service account secrets in client Vite variables.** Firebase API keys are intentionally public IDs, unlike server credentials. Do not log one-time action codes or bearer tokens.

## Acceptance checklist (pending, NOT VERIFIED)

- [ ] Deployed isolated backend with least-privilege IAM, Firestore, TLS, CORS, token verification and distinct per-UID records.
- [ ] Google sign-in from desktop, import existing study progress, load same progress on a second physical device.
- [ ] Complete tests/lessons in both devices while offline, reconnect and resolve conflicts without losing unseen test history.
- [ ] Sign out restores guest progress. Sign in as different account never exposes prior user's records. Revoke session restores guest UI.
- [ ] Automatic periodic sync, retry, and app reload produce no duplicate sessions or level regression.
- [ ] Magic-link receive on same and different browser, resend, expired/used link, linked Google UID, installed PWA on mobile.
- [ ] Firebase quotas/billing/abuse controls and account deletion/export semantics approved.
- [ ] Full staging emulator integration and manual multi-device tests. GitHub Actions build success **alone is insufficient**.

## Repo handoff rule

Update `ROADMAP.md`, `PROJECT_HANDOFF.md`, this file and the Google Drive SpeakEasy project status after any operational/configuration change. Record exact workflow and backend deployment evidence. The next engineer must not mistake this source implementation for active production cloud persistence.

## Source CI evidence — 2026-12-12

[GitHub Actions 48943438769](https://github.com/davidlwatsonjr/speakeasy/actions/runs/48943438769) succeeded on commit `880db62db03ad8208a5b599dcb421f7bf3f3dc54` with 48 passing Vitest tests, 3 Node-native API tests, accessibility lint, production TypeScript/Vite build, 45 offline assets verified, Playwright/axe checks, and Pages deployment. This verifies the *dormant build only*. No Firebase provider configuration, cross-device login, email-link delivery, backend deployment or GCP IAM/Firestore integration has been verified. Keep Account and magic links feature-flagged off until staged verification meets all release gates.
