# Tech debt

- The inline theme script in `apps/web/index.html` needs a CSP hash (or nonce) once the web CSP ships in M7.
- TypeScript is held at 6.x because typescript-eslint does not support TS 7 yet; Dependabot ignores TS majors. Lift the ignore when typescript-eslint adds TS 7 peer support.
