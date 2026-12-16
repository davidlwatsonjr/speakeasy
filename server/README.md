# SpeakEasy API

Independent Cloud Run/Firestore API for SpeakEasy learning progress. Read [authentication implementation and setup](../docs/AUTH_IMPLEMENTATION.md) before deploying.

## Local tests

```sh
cd server
npm install
npm test
```

The test harness uses an in-memory store and injected token verifier, so no real Firebase project is required. Root CI also runs `npm run test:api`.

## Contract

- `GET /healthz` without auth.
- `GET /v1/progress` with Firebase ID token. Returns all five allowlisted records in one response, keyed by progress record. Missing documents are `null`. The server reads the documents for the verified UID with Firestore `getAll`.
- `GET /v1/progress/:key` with Firebase ID token. Returns revision, updatedAt, value or a tombstone.
- `PUT /v1/progress/:key` with Firebase ID token and `{baseRevision,value:{schemaVersion:1,storageKey:key,json:'...'}}`.
- `DELETE /v1/progress/:key` with token and `{baseRevision}`. Leaves an incremented tombstone so stale devices cannot recreate deleted progress with revision 0.
- `409 revision_conflict` for stale revision; `401 invalid_token`, `403 origin_not_allowed`, `413 payload_too_large`.
- Strict key allowlist: profile, morse-training, morse-timing, guided-asl, guided-braille.
- Firestore path: `speakeasyUsers/{verified uid}/progress/{approved key}`. Client-supplied UID or other record names are never accepted.
- Limit 60 KiB serialized request/value and permit CORS origin `https://speakeasy.davidlwatsonjr.com` exactly. Server replies always `Cache-Control: no-store`.

The runtime imports Firebase Admin SDK and must have `FIREBASE_PROJECT_ID` and keyless Application Default Credentials through a dedicated Cloud Run service account. Do not deploy over `arcade-api`; it is a separate service.

## Release and pilot verification

Approve quota/billing, rate limits and observability, validate Firestore real transactions in staging, implement deletion/export/privacy obligations, and verify the frontend configuration. Firebase SDK email-link callback and provider linking must be tested separately in a real browser. Never claim live sync based solely on passing source unit tests.
