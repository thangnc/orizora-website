# Git and worktrees

Use Node 26 and Git 2.43+. Inspect .githooks, .codex/hooks.json, .codex/hooks/adapter.mjs and the imported checkers before trusting this project. Review both PreToolUse and PostToolUse in Codex `/hooks` for the active checkout. If either is missing, verify workspace trust and restart Codex in that root. Never edit user trust records to bypass the prompt.

## Clone setup

Use an existing GitHub SSH signing key with its public key listed for your Git email in .github/allowed_signers. Keep private keys outside the repository. Have another maintainer review signer changes. From the main clone, replace the example public key path and use local configuration.

```sh
git config --local core.hooksPath .githooks
git config --local gpg.format ssh
git config --local user.signingkey "$HOME/.ssh/your-signing-key.pub"
git config --local gpg.ssh.allowedSignersFile "$PWD/.github/allowed_signers"
git config --local commit.gpgsign true
```

The pre-push check verifies new commits and branch names. CI verifies GitHub signatures and checks PR titles against the branch. Use a branch prefix from .githooks/check-branch-name followed by a slash and a kebab-case slug. Example branches include feat/12-home-page and fix/nav-focus. Sign with `git commit -S` and check `git verify-commit HEAD`.

## Start and finish

For work outside the controller, inspect `git worktree list`, `git status --short --branch` and the origin URL. Start on clean main with no pending work on the chosen branch. Run `node tools/worktrees.mjs create feat 12-home-page`. The manager fetches origin/main and creates an independent checkout. Use the printed path as the new workspace root. Confirm `git rev-parse --path-format=absolute --git-dir --git-common-dir` prints two different paths. Install any dependencies locally. Never share writable build output, ports or credentials between workers.

Preserve ignored evidence before cleanup. After a regular merge, run `node tools/worktrees.mjs remove 12-home-page` from main. It refuses dirty trees, ignored local files and work missing from origin/main. The branch remains available. Inspect discrepancies and obtain permission for branch deletion. Never force cleanup of a peer's checkout.
