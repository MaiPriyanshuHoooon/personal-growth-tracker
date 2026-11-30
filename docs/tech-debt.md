# Tech debt

- The inline theme script in `apps/web/index.html` needs a CSP hash (or nonce) once the web CSP ships in M7.
- TypeScript is held at 6.x because typescript-eslint does not support TS 7 yet; Dependabot ignores TS majors. Lift the ignore when typescript-eslint adds TS 7 peer support.
- `createTrack` inserts the track and its metric definitions non-atomically on neon-http; move to neon-serverless Pool (websocket) transactions or a single CTE.
- Track parent cycles and self-parenting are not prevented in `updateTrack`.
- Password hashing uses Better Auth's default scrypt, not Argon2id.
- Auth rate limiting trusts `x-forwarded-for`; check Vercel's header semantics before relying on it.
- Today: Undo clicked while the original `completeTask` request is in flight can reach the server out of order; serialise per-task requests or send an expected-status precondition.
- Web: a session that expires mid-use leaves AuthGate signed in while calls return 401; route 401 `ApiError`s back to sign-in.
- Today: `RevisionCard` still shows static placeholder data until M3.
- API tests boot a fresh PGlite per case (slow, needed `testTimeout: 20_000`); share one PGlite per file and truncate between cases if the suite gets slow.
- `seedRoadmap` inserts plan, phases, weeks and tasks non-atomically on neon-http with a best-effort rollback; two concurrent first seeds race on `plans_user_id_name_idx` and one returns 500. Move to a transaction when the Pool driver lands.
- `rescheduleOverdue` reads every open task for the user and repacks in memory; fine for ~1k tasks, bound it to a date window if plans grow.
- `rest_days` has no API yet; rows are only read by reschedule.
- Roadmap seed start date is fixed at 2026-11-30 and Sunday block minutes (20/30/30/10) are an assumption; Appendix A gives no Sunday durations.
- Tests in `apps/api` resolve `@pgt/contracts` from `dist`, so new contract exports read as `undefined` until `npm -w packages/contracts run build`.
