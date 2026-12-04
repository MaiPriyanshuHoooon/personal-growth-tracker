# E045 · Every page squeezed into a narrow centred column on laptop

⭐ Key: **Pages stay mounted after you visit them. `.main:has(> .page-chat)` matched the hidden chat page too, so after one visit to Chat `.main` stayed a flex column. A flex item with `margin-inline: auto` does not stretch, so every `.page` shrank to its content width.**

## Symptom
- Live site, 1440 px laptop: Career, Plan and Customize sit in a ~400 px column in the middle of the screen after Chat was opened once. Fresh load of the same page looks fine.

## Root cause
- `AppShell` keeps visited pages mounted with `hidden`. `:has()` does not care about `hidden`.
- `.page { margin-inline: auto; max-width: 1280px }` inside a flex column = shrink-to-fit.

## Fix
- `.main:has(> .page-chat:not([hidden]))`.

## How to spot it next time
- Layout differs depending on which page you opened first → look for `:has()` on a kept-mounted page.
- Guarded by `deploy.test.ts` › "the chat page only reshapes .main while it is visible".
