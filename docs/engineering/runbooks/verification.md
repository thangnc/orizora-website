# Verification

Run `npm test` at the root before sharing. The checks can also be run independently.

- `npm run test:agent` uses disposable repositories under artifacts/, simulated GitHub and App Server responses, and a local SQLite journal. It exercises hooks, branch and signature checks, worktree isolation, scheduling, bug reproduction, review and merge gates. It makes no live API or model calls.
- `npm run check:site` checks tracked and non-ignored new files, including JSON, JavaScript syntax, common credential patterns, HTML language, title, viewport and image alt attributes. It runs tests/**/*.test.mjs with Node's test runner, restricted filesystem permissions and a minimal environment. Use only trusted local code. The Node permission model and pattern checks are limited safeguards. Inspect diffs manually for secrets, unexpected file types and untrusted execution.

The post-edit hook checks touched files or the full dirty set after shell commands. Fix reported errors and recheck. The shell guard catches common mistakes and cannot interpret every shell program. Keep the workspace sandbox enabled.

For a visitor-facing change use $website-check. Exercise real navigation, keyboard focus, form validation, links and layout in narrow and wide viewports. Include route, browser, width, observed results and any console or network errors. Keep sanitized screenshots in ignored artifacts/. For performance work capture comparable before and after measurements. Review rendered metadata and accessibility in context.

`npm test` also runs `npm run lint`, `npm run typecheck` and `npm run build`. With Playwright Chromium installed, run `npm run test:browser` after the build. It serves dist on loopback and exercises the production page, including navigation, responsive views and fallbacks. These steps run in CI. The controller's restricted source checks alone do not exercise the renderer. Run full verification in a trusted manual worktree before handoff. Browser measurements use software rendering and cannot establish real device or field performance.
