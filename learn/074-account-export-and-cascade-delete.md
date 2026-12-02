# 074 Account export + delete by typed email + ON DELETE CASCADE

⭐ Key: **`GET /export` returns every row you own, each query filtered by `user_id = you`, as a JSON download with no secrets. `DELETE /account` needs `{ confirm: "<your exact email>" }`. Then it deletes the single `users` row, and Postgres `ON DELETE CASCADE` removes everything else that belongs to you.**

## What it is
- **Export:** `rowsOf(table)` = `select * from table where user_id = $userId`, run over 22 user tables in parallel and grouped into sections (`tracks`, `tasks`, `cards`, … `guitar.{exercises,tempoLogs,repertoire,sessions}`). The profile is only `email, name, createdAt`. Auth tables (`session`, `account`, `twoFactor`, `verification`) are never read. Sent with `content-disposition: attachment; filename="growth-export-<IST date>.json"` and `cache-control: no-store`.
- **Delete:** `AccountDelete` (Zod: `confirm`, 1–320 chars) validates the body. Inside one transaction it reads your email and compares it **exactly** (case-sensitive) with `confirm`. A mismatch throws `ConfirmationMismatchError`, which becomes 400. A match deletes `users where id = $userId` and returns 204.
- **Cascade:** every user-owned FK is `references(() => users.id, { onDelete: "cascade" })` (34 in `schema.ts`). That includes sessions, so the deleted user is signed out everywhere at once.

## Why we use it here
- Data ownership: you can take your data and leave. Deny by default and userId scoping still apply, because the route is behind `requireUser`.
- One `DELETE` plus DB constraints means a new table can't be forgotten in app code. Its FK makes it part of the delete.
- Typing the email stops a misclick and a CSRF-style forced delete. The UI also keeps the button disabled until `typed === email`.

## Diagram
```mermaid
flowchart TD
  U[DataCard: type exact email] -->|DELETE /account confirm| R[requireUser]
  R --> Z[AccountDelete.parse]
  Z --> TX[transaction: select email where id=userId]
  TX -->|email != confirm| E[400 Bad Request, nothing deleted]
  TX -->|match| D[DELETE users WHERE id=userId]
  D -->|ON DELETE CASCADE| C[tracks, tasks, cards, chat, guitar, sessions, ...]
  D --> OK[204, UI reloads signed out]
```

## Where it lives in this repo
- [apps/api/src/modules/account/index.ts](../apps/api/src/modules/account/index.ts): `exportData`, `deleteAccount`, `ConfirmationMismatchError`
- [apps/api/src/app.ts](../apps/api/src/app.ts): `GET /export`, `DELETE /account`, and the `onError` mapping to 400
- [packages/contracts/src/index.ts](../packages/contracts/src/index.ts): `AccountDelete`, `ExportResponse` (strips extra user keys such as `passwordHash`)
- [apps/api/src/db/schema.ts](../apps/api/src/db/schema.ts): `onDelete: "cascade"` FKs
- [apps/web/src/settings/DataCard.tsx](../apps/web/src/settings/DataCard.tsx): download + typed-email confirm
- Tests: [account-routes.test.ts](../apps/api/src/account-routes.test.ts) (each section holds only the caller's row, no `OTHER` data, no secrets, bad bodies → 400, every table emptied for the owner only, deleted credentials can't sign in), [account.test.ts](../packages/contracts/src/account.test.ts)

## Gotcha
- A new user table without `onDelete: "cascade"` makes the delete fail with an FK violation, or worse, leaves orphan rows if the FK is missing altogether. Add the table to `exportData` and to the account test's seed in the same commit.
- The email check is exact. `Owner@x.com` ≠ `owner@x.com`. That's deliberate: the UI shows the email to copy.

## Self-quiz
1. Why delete only the `users` row instead of deleting from each table in app code?
2. What stops one user's export from containing another user's rows?

<details><summary>Answers</summary>

1. The DB enforces it atomically and can't forget a table. App-code deletes need updating for every new table, and a missed one leaves personal data behind.
2. Every `rowsOf` query has `where user_id = <session userId>`, and `userId` comes from `requireUser`, never from the request body. The test seeds an `OTHER` user and asserts that the string never appears in the export.
</details>
