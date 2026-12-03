# E042 · Chat bubbles invisible, error card under "Use my data"

⭐ Key: **Two same-specificity rules: the one loaded later wins. `practice.css` is imported after `chat.css`, so its `.practice-message[data-role]` radius and colours beat `.chat-message[data-role]`.**

- Symptom: assistant bubbles had a background of `rgba(255,195,200,.024)` (the theme's `--fill-3`), so they were invisible on scenes; corners stayed 14px; the user bubble's pink text sat on pale pink.
- Fix: scope chat rules as `.practice-thread .chat-message[...]` (one extra class); user bubble solid `--tint` + `--on-tint`; assistant bubble `--mat-pop` glass.
- Second bug: `.chat-page { height: 100dvh }` sat 138px below the page title, so the page overflowed by about 170px and the sticky footer covered the thread. Fix: on ≥768px `.main:has(> .page-chat)` is a 100dvh flex column and the chat fills what's left.
- Third bug: a failed send kept the user's message in the thread and put it back in the composer, so Try again showed it twice. The local message is now removed on failure.
- Spot it next time: check `getComputedStyle` in the browser when a style "doesn't apply"; compare `document.scrollingElement.scrollHeight` with `innerHeight` on full-height pages.
- Guard: `ChatPage.test.tsx` "Try again resends the failed message…" (one "Hello?" after retry, friendly 5xx text).
