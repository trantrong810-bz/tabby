---
bump: patch
---

## User

## Developer

- Require a `DeepSeek:` line on every commit with delegable code; block it in the commit-msg hook and in CI (`npm run deepseek:check`)
- Put the DeepSeek rule and the repo-not-memory rule at the top of CLAUDE.md; move the notes from Claude's project memory to docs/quy-tac-lam-viec.md
- ds-task.mjs works behind the cloud proxy, prints the commit line, and refuses every Claude-only file listed in CLAUDE.md
