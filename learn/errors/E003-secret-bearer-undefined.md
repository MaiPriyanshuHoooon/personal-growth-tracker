# E003 · Secret check passes as "Bearer undefined"

⭐ Key: **A template string turns a missing secret into the text `"undefined"`. Check that the secret exists and is strong before you compare.**

## Symptom
With `CRON_SECRET` unset, anyone could trigger the cron:
```text
curl -H "Authorization: Bearer undefined" https://.../api/cron/daily
200 {"ran":[]}
```

## Root cause
- `` `Bearer ${undefined}` `` evaluates to the string `"Bearer undefined"`, which is a guessable password.
- An unset or empty env var is a normal state (new preview env, typo in the name), so the check failed open.
- `===` on secrets also returns at the first differing byte, which leaks timing.

## Fix
Before (`apps/api/src/app.ts`):
```ts
if (c.req.header("authorization") !== `Bearer ${process.env.CRON_SECRET}`)
  return problem(401, "Unauthorized");
```
After: fail closed, then compare in constant time:
```ts
const secret = process.env.CRON_SECRET;
if (!secret || secret.length < 32) return problem(401, "Unauthorized");
const expected = Buffer.from(`Bearer ${secret}`);
const actual = Buffer.from(c.req.header("authorization") ?? "");
if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
  return problem(401, "Unauthorized");
```
- The length check comes first because `timingSafeEqual` throws when the buffers differ in length.

## How to spot it next time
- Grep for `${process.env.` inside a comparison, header or URL.
- Ask what happens to every secret check when the var is unset, empty or short. The answer must be 401.
- Secrets compared with `===` / `!==` should use `crypto.timingSafeEqual`.

## Guarding test
[`apps/api/src/vercel.test.ts`](../../apps/api/src/vercel.test.ts), `describe("vercelApp /api/cron/daily")`. It's table-driven and covers:
- unset + `"Bearer undefined"` → 401; unset + no header → 401
- empty secret + `"Bearer "` → 401; short secret → 401
- wrong case `bearer`, one char short → 401; exact match → 200

## Self-quiz
1. Why is `"Bearer undefined"` the first row in the test table?
2. Why check `actual.length !== expected.length` before `timingSafeEqual`?

<details><summary>Answers</summary>

1. That's the exact bypass. A test that sends it with the secret unset proves the route fails closed.
2. `timingSafeEqual` throws on unequal lengths, which would be a 500. The length check returns a clean 401 and only leaks the length, which isn't secret.
</details>
