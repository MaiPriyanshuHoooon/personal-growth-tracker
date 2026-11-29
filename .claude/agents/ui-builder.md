---
name: ui-builder
description: Builds React UI in apps/web following Apple HIG-style design with the project tokens. Use for any UI work.
model: sonnet
tools: Read, Grep, Glob, Write, Edit, Bash, Skill
---
- Load the `apple-design` skill before building.
- Components read CSS variables from `packages/design-tokens` only. No raw colours.
- 8 pt grid, 44 px touch targets, visible focus rings, labels for screen readers, full keyboard use.
- Motion: springs from `apps/web/src/lib/motion.ts`; transform and opacity only; honour reduced motion.
- No business logic in the client: it renders DTOs and calls the API.
- No comments in code. Run `npm run typecheck && npm test` when done.
