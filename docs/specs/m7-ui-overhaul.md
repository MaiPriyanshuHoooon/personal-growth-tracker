# UI overhaul: speed, layout, structure

From the 1 Dec 2026 live check (session 3) and the web perf audit. Measured on the live site: 16 `/api/today` calls in 6 tab switches, CLS 0.63, main chunk 790 kB / 248 kB gzip, content capped at 1000 px on a 1440 px screen.

## Lane A: data (API + fetching)
1. `GET /tasks?from=YYYY-MM-DD&to=YYYY-MM-DD` (max 42 days, `from <= to`, Zod-validated, scoped by `userId`, deny by default) returns the same task shape `/today` uses, grouped as `{ days: [{ date, tasks }] }` for every date in the range (empty days included).
2. `PlanPage` makes one `/tasks` call per week instead of 7× `/today`.
3. Web `lib/api.ts`: GETs go through a small in-memory cache (same path within 30 s returns the same promise). Any non-GET clears cached entries whose path shares the first segment, and `/today` and `/tasks` are always cleared together. A failed GET is not cached.
4. `TodayPage` starts `/today`, `/activity` and `/tracks` together (the date comes from the `today` prop `AppShell` already computes), not one after another.
5. Today's "Due for revision" shows real cards from `getDue(today)` (top 3, overdue first), with an empty state. No more sample data.

6. **Topics on every task.** Tasks get a nullable `detail` text column (new migration). The roadmap seed fills it by splitting the week's `topics`: in phases 2–3 the `;` groups map to DSA, Backend and System design blocks (the main DSA/design/backend block of each weekday gets the next comma item of its group, cycling); in phase 1 the comma items before `; capstones:` go to the "AI course" block Mon–Sat in order (cycling), and Saturday's course block also gets the capstone text; Recall gets "Recall: <previous day's detail>"; Sunday blocks get the week's topics. `GET /today`, `/tasks` return `detail`. Existing seeded plans are backfilled once: `GET /plan` fills any null `detail` on tasks that have a `planWeekId`, using `originalDate ?? plannedDate` for the weekday, scoped by `userId`.
7. **Roadmap view:** Plan's Roadmap card lists every phase → every week (week number, dates, topics as chips, "this week" highlighted, past weeks dimmed) and expands a week to its days and tasks with their `detail`.

## Lane B: room themes
See `m7-room-themes.md`.

## Lane C: new information architecture (option A, chosen 1 Dec 2026)
Research: Oura's 3-tab redesign (Today as home), Structured (timeline is the plan), Things 3 (Today/Upcoming as views of one task system), Duolingo (single learning path), Apple HIG (3–5 tabs → sidebar on wide screens), Linear/Raycast (⌘K command bar), Linear's quiet sidebar.

1. **Destinations (real URLs, History API, no router dependency):** `/` Today, `/learn` (`/learn/review`, `/learn/practice`, `/learn/topics`), `/progress`, `/studio`. Profile sheet at `/profile` (deep-linkable). Back/forward work; refresh stays; unknown → Today. Phone tab bar: Today · Learn · Progress · Studio, avatar top-right opens the profile sheet. Desktop: quiet sidebar with the same 4 + "Proposals (n)" and "Career" shortcuts + profile at the bottom.
2. **Today (home):** large title + date; week strip (7 days, swipe/arrow, tap a day to view it); rings + streak chip in one row; "Next up" hero card (next open task: title · detail · minutes, Start/Done); vertical timeline of the day's tasks with topics (time rail, coloured capsule per track, done rows dimmed). A `Day | Roadmap` segmented switch: Roadmap = 34-week phase bands with a today line; tap a week → 7-day board with move. Desktop: 12-col grid, timeline 8 cols, right rail (rings, streak, mini heatmap, due cards nudge).
3. **Move task:** phone = half-height sheet with chips (Tomorrow, Next free day, +1 week, Pick day) + mini 2-week calendar; desktop = popover anchored to the task. Opaque `--mat-pop`/`--mat-sheet`, never see-through glass over text. Undo toast after moving.
4. **Learn:** segmented Review | Practice | Topics. Review = progress bar, card, reveal, 4 rating buttons in thumb reach (existing revision flow). Practice = existing mock interview + scorecard. Topics = Duolingo-style vertical path of roadmap weeks/topics (current node large, done muted, review nodes between). Desktop: two panes.
5. **Progress:** forecast hero (pace vs 25 Jul 2027), heatmap (single shared tooltip; cells scale 1.3 on hover/focus), streak stats, charts in a 2-up bento grid, constellation, then a Career section (kanban).
6. **Studio:** tiles (2 cols phone, 4 desktop) — Metronome, Tuner, Timer, Tabs, Repertoire, Exercises, Coach — each with icon, title and one live stat; a tile opens its tool in place.
7. **⌘K command bar** (also a search/sparkle button in the header on phone): one sheet for Ask AI (chat, streaming, conversations), Quick add task, Jump to page, Proposals inbox (approve/reject from all agents). Replaces the Chat and Agents pages.
8. **Profile sheet:** Themes (Appearance tiles), Tracks, AI usage, Account, Passkeys, sign out.
9. **Pages stay mounted** once visited (`hidden`), lazy-loaded except Today. No `key` remounts.
10. **Layout system:** `.main` is a size container; wrapper `max-width: 1280px; margin-inline: auto`; 12-col grid at `@container (min-width: 900px)`, single column below; cards full width by default with `.span-4/.span-6/.span-8` opt-ins. Section headers are muted labels separated by space, not lines. Cards 20px radius, 16px padding, 12px gaps. One h1 per page.
11. **Glass only on floating chrome** (tab bar, sidebar, sheets, command bar, segmented controls). `Button` is a plain button.
12. **Skeletons** at real heights with `aria-busy` on every data card; no late-mounting cards.
13. **Micro-interactions (transform/opacity only, reduced-motion = instant):** card press scale .97; tick = check stroke + row dims to .5; sheet slides up with spring, drag-to-dismiss; flashcard next slides in on X.
14. **Polish:** zero rings draw no end-cap dots; day labels "Mon 30 Nov"; `CountUp` from previous value; tuner sets state only on change; chat rows memoised; constellation class no longer `.star`.
15. **Caching:** `vercel.json` `/assets/(.*)` → `Cache-Control: public, max-age=31536000, immutable`.

## Acceptance
- Today → Learn → Today makes one `/today` call; opening the Roadmap week board makes one `/tasks` call.
- CLS < 0.1 on Today, Plan, Insights on the live site.
- Main JS chunk < 150 kB gzip.
- At 1440 px, content fills up to 1280 px; at 375 px no horizontal scroll.
