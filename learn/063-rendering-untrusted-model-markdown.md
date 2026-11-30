# 063 Rendering untrusted model markdown safely

⭐ Key: **Treat model output as untrusted input (OWASP LLM05, improper output handling). Render it with react-markdown and rehype-sanitize, never add rehype-raw, and only show `https:` links, with `rel="noopener noreferrer"`.**

## What it is
- A prompt injection can make the model write `<script>`, `<img onerror>`, `<iframe>` or `[x](javascript:…)`. If that reaches the DOM as HTML, it is XSS.
- `react-markdown` builds React elements and never uses `innerHTML`. It treats raw HTML as text unless you add `rehype-raw`, and we never add it.
- On top of that: `rehype-sanitize` uses a GitHub-style allowlist, `disallowedElements` with `unwrapDisallowed` drops img, iframe and script, and a custom `a` renderer turns any non-`https:` URL into a plain `<span>`.

## Why we use it here
- Chat replies are markdown (bold text, lists, links to docs) and the model's text can't be trusted.
- We stack defences: if one layer has a bug, the next one still catches the payload.
- User messages are rendered as plain `<p>` text, not markdown, so a user can't style or link anything in their own text.

## Diagram
```mermaid
flowchart LR
  M[model text] --> RM[react-markdown<br/>no rehype-raw]
  RM --> SAN[rehype-sanitize<br/>allowlist]
  SAN --> DIS[disallowedElements<br/>img iframe script]
  DIS --> A{link href}
  A -->|https:| L["a target=_blank<br/>rel=noopener noreferrer"]
  A -->|javascript: data: http:| S[span text only]
```

## Where it lives in this repo
- [apps/web/src/chat/ChatPage.tsx](../apps/web/src/chat/ChatPage.tsx): `Markdown`, `markdownComponents`, `isHttps`
- [apps/web/src/chat/ChatPage.test.tsx](../apps/web/src/chat/ChatPage.test.tsx): "ChatPage: markdown" (script, img onerror and iframe cases; https rel; javascript:, http: and data: shown as text)
- Background: [016 OWASP](016-owasp-top10-2025.md)

## Gotcha
- `isHttps` uses `new URL(href).protocol`, not `startsWith("https")`. A check like `href.includes("https")` lets `javascript:alert('https')` through.
- `noopener` stops the new tab from reaching `window.opener`, and `noreferrer` keeps our URL out of the other site's logs. `target=_blank` needs both.

## Self-quiz
1. What exactly would adding `rehype-raw` change?
2. Why do `http:` links become text and not links?

<details><summary>Answers</summary>

1. Raw HTML inside the markdown would be parsed into real elements. Sanitize would then be the only thing standing between the page and a model-written `<img onerror>`.
2. We only allow `https:`. A model could point to a plain-HTTP page that can be tampered with in transit, and an allowlist of one scheme is the easiest rule to check.
</details>
