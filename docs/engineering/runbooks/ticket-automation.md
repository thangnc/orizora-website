# Website ticket automation

Start in a clean main checkout of thangnc/orizora-website, with origin/main current. Complete [clone setup](worktrees.md). Authenticate the Codex CLI and GitHub CLI outside this repository. Use the thangnc account with access to [ORIZORA Project 3](https://github.com/users/thangnc/projects/3). Live writes require repository and project permissions. The controller accepts the linked project and its existing Todo, In progress and Done options. It assigns website work to thangnc. Infrastructure and media production need manual routing.

```sh
npm test
npm run agent -- doctor
npm run agent -- plan
npm run agent -- plan 12
npm run agent -- status
```

Doctor checks trusted hooks, isolated App Server threads and GitHub configuration without starting a model turn. Plan reads GitHub and shows eligibility before local reservations or journal history. An empty listing means no matching open project items. Status reads the local SQLite journal and creates it if missing. Use one controller clone per machine.

## Implement

Use the actual issue number in place of 12. The examples below make real changes. Get explicit authorization for the named operation.

```sh
npm run agent -- run 12 --apply
npm run agent -- status 12
npm run agent -- resume 12 --apply --answer "Use option A"
npm run agent -- resume 12 --apply --ship
```

Run checks the ticket, assignment, dependencies, board and existing PRs, sets In progress and creates a linked checkout. The worker has a workspace sandbox without network or external MCP tools. The parent runs fixed checks. Local runs leave edits and artifacts/agent/report.json for inspection. The controller rejects automated changes to the harness and dependencies. Use a manual worktree for those.

For defects inspect artifacts/agent/options.md and give a human choice with --answer. The controller requires a new failing assertion before implementation and checks the same test passes afterward. Report browser-only cases for manual handling. See [verification](verification.md).

Each invocation requires fresh grants. --ship covers signing, verifying, independent read-only review, pushing, opening or updating the PR and waiting for CI. --file-bugs authorizes filing confirmed additional issues after template and duplicate checks. Without that flag, inspect the local bug drafts. Do not publish raw worker output. Review any missing evidence or uncertain write before resuming.

## Queue and recovery

Use `route 12 --apply` or `route-all --apply` only for authorized assignment. Prefix all commands with `npm run agent --`. Use `next --apply --workers 1` for one batch or `watch --apply --workers 2 --priority P0` to poll in the foreground. Watch waits a minute between batches. Stop with Ctrl-C. Use `pause --apply` and `unpause --apply` to control new dispatches. The scheduler prefers P0, P1, P2 then unranked tickets. It skips previous jobs, blockers, epics, conflicting assignees and existing PRs. Concurrent jobs require disjoint area: labels. Unknown scope reserves every area.

Keep artifacts/agent/runs.sqlite and the worker intact after interruptions. Inspect status, the branch, local evidence and GitHub before resume. Handle stale bases and unexpected commits manually. Review or CI failures require guidance via --answer. Signed verification can trigger up to two repairs. Never clear the journal, overwrite human edits or retry a remote write blindly.

## Merge

After CI and human review, use `npm run agent -- approve 12 FULL_TESTED_SHA --apply` only when the human explicitly approves that full 40-character SHA. The controller rechecks the PR, tested revision, base, assignment and checks, requests a regular merge pinned to the head, confirms issue closure and marks Done. If GitHub is still processing the merge, inspect the remote and retry that same approved revision. Reports may be archived under artifacts/agent/archive/. Worktrees with extra local evidence are retained. No command deploys the site.
