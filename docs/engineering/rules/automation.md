# Repository automation

Treat changes to the trusted controller, hooks, workflows, dependencies and operating instructions as manual maintenance in a linked worktree. The ticket controller excludes these paths from automated delivery. Keep CLI and workflow check names synchronized with tools/agent/policy.mjs. Pin actions and minimize permissions.

Use argument arrays for subprocesses. Never evaluate ticket, branch or hook event text. Keep stderr free of credentials and event contents. Preserve the separation between approval, implementation, review and publication. Keep workers sandboxed and network-disabled. Do not auto-trust a hook or approve a worker request.

Exercise changes with isolated local Git fixtures and mocked GitHub and App Server responses. Include a refusal case for each permission gate and a recovery case for stateful operations. Run npm test. Do not mutate live tickets as a test.
