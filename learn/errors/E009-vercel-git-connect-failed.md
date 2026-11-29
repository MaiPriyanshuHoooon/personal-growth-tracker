# E009 · Vercel can't connect the GitHub repo

⭐ Key: **Vercel needs two separate grants: a GitHub login connection on your Vercel account, and the Vercel GitHub App allowed on that specific repo.**

## Symptom
`vercel git connect` (or Project → Git in the dashboard) failed twice in a row:
```text
Error: Failed to link ... You need to add a Login Connection to your GitHub account first (400)
```
then, after fixing the first:
```text
Error: Failed to connect ... Make sure there aren't any typos and that you have access to the repository if it's private.
```

## Root cause
- First error: the Vercel account had no GitHub *login connection*, so Vercel didn't know which GitHub user you are.
- Second error: the *Vercel GitHub App* wasn't installed, or was installed with "Only select repositories" and this repo wasn't selected. Vercel could see you but not the repo.
- These are two separate permission systems: OAuth identity and App installation scope.

## Fix
Before: CLI deploys only, with no Git integration (no preview deploy per PR).

After:
1. Vercel → Account Settings → **Login Connections** → connect GitHub.
2. GitHub → Settings → Applications → **Vercel** → Configure → Repository access → add this repo (or All repositories).
3. Retry:
```sh
vercel git connect
```
- Least privilege: pick "Only select repositories" and add just this one.

## How to spot it next time
- "Login Connection" in the error → identity problem (step 1).
- "make sure you have access to the repository" when it's obviously your repo → App scope problem (step 2).
- The repo is missing from Vercel's "Import Git Repository" list → same App scope issue.

## Guarding test
- None automated (third-party permissions). After connecting, open a PR and confirm a Vercel preview check appears on it.

## Self-quiz
1. You own the repo, but Vercel says you lack access. What's the likely cause?
2. Why prefer "Only select repositories" for the App?

<details><summary>Answers</summary>

1. The Vercel GitHub App is installed but not granted this repo. Repo ownership doesn't matter here, only the App's repository access does.
2. Least privilege. If Vercel or its token is compromised, only the repos you listed are exposed.
</details>
