---
name: implement-ticket
description: Implement a numbered Orizora website issue through the local Codex ticket controller.
---

Read AGENTS.md and docs/engineering/runbooks/ticket-automation.md. Work from main as the operator. Inside an assigned worker follow only the supplied phase.

Run `npm run agent -- plan <number>` and inspect eligibility. For an explicitly requested implementation run `npm run agent -- run <number> --apply`. This claims the issue and changes board status. Report the worktree and blockers. Use resume for recorded work, passing only grants the human supplied for this operation. Never use a real issue for testing.

Use --ship only for authorized signing, pushing and PR creation or update. Use --file-bugs only with permission to file additional issues. Wait for a human decision at the bug choice and a separate approval of the full tested SHA before using approve.
