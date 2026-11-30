# E035 · Gemini model no longer available to new users

⭐ Key: **Google retires older Gemini models for new API keys. The agents service still had `gemini-2.5-flash` hard-coded as its default, so every live turn returned 500 before any text was generated. Tests use `FakeAdapter`, so they couldn't catch this. Before changing the default, list the models your key can actually use.**

## Symptom
The first live smoke test returned `500 Internal Server Error` from `pgt-agents` immediately on all three agents. The Vercel function log showed:
```text
google.genai.errors.ClientError: 404 NOT_FOUND. This model models/gemini-2.5-flash is no longer available to new users. Please update your code to use models/gemini-3.8-flash
```

## Root cause
- `DEFAULT_MODEL = "gemini-2.5-flash"` in `agents_svc/gateway/core.py`, chosen in session 1.
- The model still appears in `ListModels`, but `generateContent` refuses it for keys created after it was retired.

## Fix
First tried `gemini-3.8-flash`, which the error message suggested. It returned `503 high demand` and then `429 RESOURCE_EXHAUSTED` on the free tier. A 5-token probe of each model showed that `gemini-3.5-flash` answered, so `DEFAULT_MODEL = "gemini-3.5-flash"`. To switch models without a code change, set `GEMINI_MODEL` in the `pgt-agents` env vars.

## How to spot it next time
- A 500 from the agents service with no delay means it failed before the model replied. Read the function logs: `npx vercel@latest logs --project pgt-agents --scope <team> --since 15m`.
- List models with the key in a header, never in the URL: `curl -H "x-goog-api-key: $GEMINI_API_KEY" .../v1beta/models`.

## Test that guards it
`apps/agents/tests/test_gateway.py` asserts that the default model is `gemini-3.5-flash` when `GEMINI_MODEL` is unset.
