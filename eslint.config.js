import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/dist/**", "**/node_modules/**", "**/*.generated.*", ".vercel/**", ".neon/**", ".claude/worktrees/**", "**/.venv/**"] },
  ...tseslint.configs.recommended,
);
