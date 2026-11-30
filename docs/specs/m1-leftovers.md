# M1 leftovers: passkeys, metric definitions UI

## Passkeys (Better Auth `@better-auth/passkey`, matches better-auth 1.7.29)
- Server: add `passkey({ rpID, rpName: "Growth", origin })` to the plugins in `apps/api/src/app.ts`. `rpID` = hostname of `BETTER_AUTH_URL` (prod `mypersonalgrowth.vercel.app`, tests `localhost`). Drizzle table `passkey` per the plugin schema (migration 0007).
- Routes come from the plugin under `/auth/passkey/*`. Tests: registration options require a session (401 signed out); `generate-authenticate-options` works signed out; a full WebAuthn ceremony is not simulated (no authenticator in tests) — tests assert options shape (rp.id, challenge, user verification "preferred") and that list/delete passkey routes are user-scoped.
- Web: Settings/Account card "Passkeys": "Add a passkey" (calls `navigator.credentials.create` via the plugin client), list with device name and delete. Sign-in page: "Sign in with a passkey" button (conditional UI when supported). Hidden when `window.PublicKeyCredential` is missing. Tests stub the plugin client functions.

## Metric definitions UI
- Contracts: `METRIC_TYPES = ["number","duration","count","boolean","text","rating"]`, `MetricDefinition { id, trackId, key, label, type, unit|null }`, `MetricCreate { label 1–40, type, unit 0–16 }` (key = slug of label, unique per track → 409).
- API: `GET /tracks/:id/metrics`, `POST /tracks/:id/metrics` → 201, `DELETE /tracks/:id/metrics/:metricId` → 204. Cross-user 404. `label` column added (migration 0007; existing rows label = key).
- Web: on each track in Tracks (More), "Metrics" disclosure: list with type chips, add form (Label, Type select, Unit), delete with confirm.
