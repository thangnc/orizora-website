---
name: pr-draft
description: Prepare an Orizora website pull request title, description and verification evidence.
---

Inspect the full diff against origin/main including untracked files. Follow .github/pull_request_template.md with a substantive answer under each heading. Explain visitor impact and document checks actually run, omissions and risks. Validate the imperative title with `.githooks/check-pr-title "<title>" "<branch>"`. Match the branch type.

The controller adds the single issue-closing line, checks, reviewed SHA and Codex attribution. Omit those generated lines in worker output. For a manual PR include the correct issue and attribution. Return the draft for review unless publication is authorized.
