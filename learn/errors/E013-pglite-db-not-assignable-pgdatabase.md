# E013 · PgliteDatabase not assignable to PgDatabase

⭐ Key: **Type the repo's `db` as `PgDatabase<PgQueryResultHKT, typeof schema>` (with `import type * as schema`). A bare `PgDatabase<PgQueryResultHKT>` defaults the schema to `Record<string, never>`, which no real client matches.**

## Symptom
`npm run typecheck` when the tracks test passed the PGlite DB into the repo:
```text
error TS2379: Argument of type 'PgliteDatabase<typeof import(".../src/db/schema")> & { $client: PGlite; }'
is not assignable to parameter of type 'PgDatabase<PgQueryResultHKT, Record<string, never>, ...>'
with 'exactOptionalPropertyTypes: true'. Consider adding 'undefined' to the types of the target's properties.
```

## Root cause
- `PgDatabase<THKT, TFullSchema = Record<string, never>, ...>`: leaving out the 2nd generic means "a DB with no schema".
- `drizzle(new PGlite(), { schema })` returns a DB whose `query` / `_` fields are typed by our schema. Those don't fit `Record<string, never>`, and `exactOptionalPropertyTypes` makes TS strict about the optional fields, hence TS2379 (not the usual TS2345).
- Casting to `any` would compile, but `any` is banned by lint (`no-explicit-any`) and drops all query typing.

```mermaid
flowchart LR
  P["PgliteDatabase&lt;typeof schema&gt;"] -->|pass to| A["PgDatabase&lt;HKT&gt;<br/>schema = Record&lt;string, never&gt;"] --> X[TS2379]
  P -->|pass to| B["PgDatabase&lt;HKT, typeof schema&gt;"] --> OK[compiles]
  N["NeonHttpDatabase&lt;typeof schema&gt;"] --> B
```

## Fix
Before ([`repo.ts`](../../apps/api/src/modules/tracks/repo.ts)):
```ts
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

export type Db = PgDatabase<PgQueryResultHKT>;
```
After:
```ts
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as schema from "../../db/schema.js";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
```
- `import type * as schema` brings in only the type, so no runtime import is added (`verbatimModuleSyntax` keeps it erased).
- `PgQueryResultHKT` is the base result type, so both the PGlite and the Neon HTTP DB fit one `Db` type.

## How to spot it next time
- `Record<string, never>` in the error's target type = a generic schema parameter was left at its default.
- "with 'exactOptionalPropertyTypes: true'" in the message is a hint about the strict flag, not the real cause. Look at the generics first.

## Guarding test
- `npm run typecheck` (fails on TS2379) plus [`tracks.test.ts`](../../apps/api/src/modules/tracks/tracks.test.ts), which calls `createTracksService(db)` with the PGlite DB from `createTestDb()`, so the assignment is type-checked on every run.

## Self-quiz
1. Why is the default `TFullSchema` a problem and not a safe "any schema"?
2. Why `import type * as schema` instead of `import * as schema`?

<details><summary>Answers</summary>

1. `Record<string, never>` means "no tables at all", the narrowest possible schema. A DB that has tables isn't assignable to it.
2. Only the type is needed. A type-only import is erased at compile time, so the repo doesn't load the schema module just for a type.
</details>
