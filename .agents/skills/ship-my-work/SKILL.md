---
name: ship-my-work
description: Verify, sign and publish authorized website changes while retaining separate human merge approval.
---

Review AGENTS.md and the worktree and verification runbooks. For controller jobs resume the existing job with --ship only when the human authorized signing, pushing and PR publication. For manual work confirm branch, origin, signing, hooks, base freshness, change scope and test evidence. Use ../pr-draft/SKILL.md. Stage only scoped files, inspect the staged diff, sign with the Codex trailer and verify the commit. Rerun checks at that SHA before an authorized push. Verify the PR body, head, base and CI. Stop at the tested SHA for explicit human merge approval. Do not deploy.
