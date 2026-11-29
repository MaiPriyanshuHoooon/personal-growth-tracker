# 001 TypeScript for JS devs

⭐ Key: **TS is JS plus types checked at build time; at runtime it is plain JS, so validate untrusted input with Zod.**

## What it is
- A superset of JS: every JS file is valid TS. `tsc` checks types, then the types are erased.
- Inference does most of the work: annotate function inputs and public shapes, let the rest be inferred.
- Types catch typos, missing fields and wrong arguments in the editor, before tests run.

## Why we use it here
- Web, API and contracts share one set of types, so an API change breaks the web build instead of production.
- `packages/contracts` holds Zod schemas; types come from them with `z.infer`, so schema and type never drift.

## Diagram
```mermaid
flowchart LR
  Z[Zod schema<br/>packages/contracts] -->|z.infer| T[TS type]
  Z -->|.parse at runtime| API[apps/api boundary]
  T --> WEB[apps/web compile-time checks]
  T --> API
  SRC[.ts source] -->|tsc / Vite strips types| JS[plain JS runs]
```

## JS vs TS pairs
```ts
// JS: function add(a, b) { return a + b }   add("1", 2) -> "12"
function add(a: number, b: number) { return a + b }   // return type inferred: number

// Inference: no annotation needed
const minutes = 30                                     // number

// interface vs type: both describe objects
interface Task { id: string; title: string; minutes: number }
type Status = "open" | "done" | "skipped"              // unions need `type`

// Generics: one function, many types, still checked
function first<T>(items: T[]): T | undefined { return items[0] }
const t = first<Task>([])                              // Task | undefined

// Narrowing a union
type Result = { ok: true; value: Task } | { ok: false; error: string }
function show(r: Result) { return r.ok ? r.value.title : r.error }

// Zod: schema first, type derived
import { z } from "zod"
const TaskSchema = z.object({ id: z.string().uuid(), title: z.string().min(1), minutes: z.number().int().positive() })
type TaskDto = z.infer<typeof TaskSchema>
const dto = TaskSchema.parse(untrustedJson)            // throws if bad, typed if good
```
- Rule of thumb: `interface` for object shapes you may extend, `type` for unions, tuples and derived types.

## Where it lives in this repo
- `packages/contracts/` Zod DTOs (planned)
- `apps/api/src/modules/<m>/routes.ts` parses input at the boundary (planned)
- `tsconfig` with `strict: true` in each app (planned)

## Gotcha
- Types vanish at runtime: `req.json() as Task` checks nothing. Use `TaskSchema.parse`.
- `any` turns checking off silently; prefer `unknown` and narrow it.

## Self-quiz
1. Why derive `TaskDto` with `z.infer` instead of writing an interface by hand?
2. In `r.ok ? r.value : r.error`, why does TS allow `r.value` only in the first branch?

<details><summary>Answers</summary>

1. One source of truth: change the schema and the type follows, and the same schema validates at runtime.
2. `ok` is a discriminant; checking it narrows the union to the `{ ok: true }` member.
</details>
