# M8 — Modules, chat panel, readable roadmap, roadmap editor

Source: Priyanshu's feedback, 2 Dec 2026. Today the app looks cluttered: there are 4 destinations, cards are crammed into each one, and 75% of the sidebar is empty.

## 1. Shell (lane A, `AppShell.tsx`, `LiquidGlass`, `useSpecular`, `styles.css`)
- **Brand:** the brand text reads "Personal Growth Tracker", not "Growth".
- **No glow on the sidebar:**
  - Remove the static highlight that sits on the logo and title.
  - Remove the circle that follows the pointer. The sidebar must not call `useSpecular`; the simplest way is to stop using `LiquidGlass` for the nav.
- **Transparent sidebar:** use the same translucent glass material as cards (`--card-bg`, hairline, blur), so it matches the room instead of looking like an opaque slab.
- **No black flash on module change:**
  - Remove `document.startViewTransition` from navigation. Its root snapshot shows the WebGL scene canvas as black for one frame.
  - Page change is instant. If motion is allowed, the incoming page fades in with opacity only, ≤150 ms.
  - The lazy-chunk `Suspense` fallback stays a skeleton inside the page, never a full-screen blank.
- **Sidebar = modules with sub-items:**
  - Clicking a module opens its first sub-item and expands its sub-list (a disclosure, `aria-expanded`).
  - The active sub-item has `aria-current="page"`.
  - On mobile (<768px) the sidebar becomes a bottom bar of modules, and sub-items show as a segmented switch at the top of the page.

| Module | Path | Sub-items (path) |
|---|---|---|
| Today | `/` | — (Day view only) |
| Roadmap | `/roadmap` | Plan `/roadmap`, Customize `/roadmap/edit` |
| Learn | `/learn` | Review `/learn/review`, Practice `/learn/practice`, Topics `/learn/topics` |
| Studio | `/studio` | Tuner `/studio/tuner`, Metronome `/studio/metronome`, Timer `/studio/timer`, Exercises `/studio/exercises`, Repertoire `/studio/repertoire` (plus Tabs if `GuitarPage` has it) |
| AI Agents | `/agents` | Guitar coach `/agents/guitar-coach`, Planner `/agents/planner`, Skill architect `/agents/skill-architect`, Revision coach `/agents/revision-coach`, Insights analyst `/agents/insights-analyst`, Career coach `/agents/career-coach`, Proposals `/agents/proposals` |
| Progress | `/progress` | — |
| Career | `/career` | — |
| Settings | `/settings` | pinned to the bottom of the sidebar; replaces the Profile sheet (`/profile` redirects to `/settings`) |

  - Studio shows one tool per sub-item, full width. The Studio tile grid and the Coach card are removed from Studio; the coach lives under AI Agents.
  - Each agent sub-item renders the existing `CoachCard` for that agent. Proposals renders the existing proposals list.
  - Unknown paths go to `/`. Old paths keep working: `/profile` → `/settings`.
- **Top-right chrome:** two buttons, Appearance (palette icon) and Chat (sparkles or message icon, label "Chat"). Remove the Search, Jump to and Quick add sections. The command bar sheet is deleted.
- **Appearance popover:**
  - Anchored under its button. It holds the existing `AppearanceCard` controls.
  - Picking an option applies it live and the popover **stays open**.
  - It closes on Escape, outside click or the button. Focus goes to the popover on open and returns to the button on close.
- **Chat panel (VS Code style):**
  - Chat and ⌘/Ctrl+K toggle a right-side panel holding the existing `ChatPage`, which already has conversations and history from the API.
  - The panel shows a conversation list: new chat, pick an old one, and history persists through the existing conversations endpoints.
  - **Width:** ≥1024px, it docks right (width 400px, drag-resizable 320–640px with a handle; the width is kept in localStorage `pgt-chat-width`) and the main content shrinks.
  - **Narrow screens:** below that it overlays full height.
  - It is `role="complementary"` with `aria-label="Chat"`, and Escape closes it.
  - **Persistence:** open/closed survives navigation within the session.

## 2. Content (lane B, `PlanPage.tsx`, `InsightsPage.tsx`, `Charts.tsx`, `Heatmap.tsx`, own CSS files)
- **Roadmap → Plan view is readable:**
  - No side-by-side cards of uneven height.
  - Phases are sections with a title, dates, targets and checkpoint.
  - Each week is a full-width row: "Week N · dates · done/total" with a slim progress bar.
  - Topics show as a bulleted list (split the topics string on `·`, `,` or `;`).
  - Expanding a week shows its tasks as a bulleted or checklist list with resources.
  - The current week is expanded and marked.
  - Long titles wrap, and nothing stretches neighbours. Keyboard: weeks are disclosure buttons.
- **Progress, empty states become graphics instead of "Not enough data / 0 days":**
  - Streak: a 30-day dot or bar strip, plus a ring showing current vs best. It renders with zeros.
  - Forecast: a planned-vs-done cumulative line chart over the plan (planned line from plan tasks, done line from completions). Empty "done" is a flat line at 0, never a text-only card. A one-line hint sits under it.
  - Charts read `--data*` tokens only.
- **Activity heatmap:**
  - On hover or focus the cell magnifies (existing) and gets a 2px white ring via a new token `--heat-ring` (white in all rooms).
  - Month labels (Jan, Feb, …) sit above the first column of each month.
- **Career:** `CareerBoard` moves out of Progress into the Career module page (lane A wires the route; lane B just removes it from Progress if it lives there).

## 3. Settings and scenes (lane A)
- **Settings page** in standard settings-list style: grouped sections with a heading, rows with the label (and secondary text) on the left and the control on the right, one row height, one button size (`.btn-sm`).
  - **Tracks:** a row per track with Edit, plus an "Add track" row.
  - **AI usage:** a requests/tokens meter row.
  - **Passkeys:** a list plus "Add passkey".
  - **Your data:** "Download my data" [Download] and "Delete account" [Delete…]. Both buttons are the same size, and Delete is danger-styled. Delete opens the existing confirm-by-email step inline.
  - **Account:** Sign out.
  - Appearance is not on Settings; it is in the popover.
- **Scenes:** keep `calm`, `autumn`, `spring`, `ocean` and `aurora`. Remove `seasonal`, `winter`, `monsoon` and `cosmos`, along with their world files, registry entries, tiles and the pre-paint script values. Saved removed values (including the old `seasons`) migrate to `calm`. Update the CSP hash.

## 4. Roadmap editor (lane C API + contracts; lane D web)
A user owns their roadmap fully. The default roadmap is only a template.
- **API (all `requireUser`, all queries scoped by `userId`, Zod at the boundary):**
  - **`POST /plan/seed` body `{ template: "default" | "blank", startDate?, weeks? }`:**
    - The default template keeps current behaviour, with an optional startDate.
    - "blank" creates a plan with N empty weeks (1–104) grouped in one phase.
    - With no body it acts as today's default template.
  - **`PATCH /plan` `{ name?, startDate?, dailyCapacityMin? }`:** a startDate change shifts every phase, week and task date in the plan by the same day delta, in one transaction.
  - **`PATCH /plan/phases/:number` `{ name?, targets?, checkpoint? }`.**
  - **`POST /plan/weeks` `{ topics, phaseNumber? }`:** appends a week after the last week.
  - **`PATCH /plan/weeks/:weekNo` `{ topics }`.**
  - **`DELETE /plan/weeks/:weekNo`:** deletes the week and its tasks, then renumbers the later weeks and shifts their dates back 7 days, in one transaction.
  - **`PATCH /tasks/:id` `{ title?, minutes?, plannedDate?, topic? }`.**
  - **`DELETE /plan`:** deletes the plan and its tasks, so the user can start again from a template. 404 when there is no plan.
  - Return the updated `PlanResponse` (or `Task` for tasks). Unknown ids return 404, not 403.
- **Web (`/roadmap/edit`, plain language, no jargon):**
  - **No plan yet:** two big choices, "Use the starter roadmap" and "Start blank", plus start date and week count.
  - **With a plan:**
    - A "Plan details" form (name, start date, minutes per day).
    - A list of phases (inline rename, targets, checkpoint).
    - Weeks, each with an editable topics field.
    - Tasks: add, edit inline (title, minutes, day), delete.
    - "Add week".
    - "Delete week…" with a confirm.
    - "Start over…" with a confirm that names what will be deleted.
  - Every save shows "Saved" and keeps focus.
  - A short "How this works" note at the top: 3 bullets.

## Out of scope
Drag-reordering weeks, sharing roadmaps, importing files.
