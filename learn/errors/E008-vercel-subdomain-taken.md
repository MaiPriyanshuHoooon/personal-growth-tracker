# E008 · Vercel subdomain already taken

⭐ Key: **`*.vercel.app` names are global, first come first served. Check a name with `curl` before you name the project.**

## Symptom
Opening the expected URL showed someone else's disabled deployment:
```text
$ curl -sI https://personalgrowth.vercel.app
HTTP/2 402
x-vercel-error: DEPLOYMENT_DISABLED
```

## Root cause
- `NAME.vercel.app` is a single global namespace across all Vercel accounts. Another account already owned `personalgrowth`.
- Vercel gave this project a different alias (name plus a suffix), not the one we assumed.
- Renaming the project later does **not** change its original `*.vercel.app` alias. The first domain stays.

## Fix
Before: picked the name and assumed `https://personalgrowth.vercel.app` would be ours.

After: check a name first, then create the project with a free one:
```sh
curl -sI https://NAME.vercel.app | grep -i x-vercel-error
# DEPLOYMENT_NOT_FOUND  -> likely free
# DEPLOYMENT_DISABLED   -> taken (owner's deployment is off)
# no header, HTTP 200   -> taken and live
```
- Already created? Add the free name under Project → Settings → Domains. Don't rely on the rename.
- Use the domain shown in the dashboard or `vercel ls` as the source of truth for URLs (passkey RP ID, CORS, docs).

## Outcome
- `mypersonalgrowth.vercel.app` was free and is now the production alias:
```sh
vercel alias set <deployment-url> mypersonalgrowth.vercel.app
vercel domains add mypersonalgrowth.vercel.app personalgrowth
```
- Lesson: check a name with `curl -sI` first (`x-vercel-error: DEPLOYMENT_NOT_FOUND` = free, `402 DEPLOYMENT_DISABLED` = owned), and ask the owner (Priyanshu) before choosing another name.

## How to spot it next time
- 402 / `DEPLOYMENT_DISABLED` or a stranger's site on "your" URL means the name is owned elsewhere.
- The project's Domains tab lists a different alias from the project name.

## Guarding test
- None automated (external namespace). Checklist step: run the `curl` check before `vercel link` / project creation.

## Self-quiz
1. You rename project `foo` to `bar`. Does `bar.vercel.app` now serve it?
2. What does `DEPLOYMENT_NOT_FOUND` tell you about a name?

<details><summary>Answers</summary>

1. No. The original `foo...vercel.app` alias stays. Add `bar.vercel.app` in Domains, and only if it's free.
2. No deployment answers on that name, so it's probably unclaimed. It's still not guaranteed until you add it.
</details>
