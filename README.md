# Orizora website

This repository contains the Codex development platform for the Orizora website. It starts without a frontend framework, deployed pages or hosting configuration.

Use Node 26 (`nvm use`), Git 2.43 or later, Bash and npm. The harness has no third-party npm dependencies.

```sh
npm ci --ignore-scripts
npm test
npm run agent -- --help
```

For work on an issue, set up [Git signing and worktrees](docs/engineering/runbooks/worktrees.md), review [AGENTS.md](AGENTS.md) and follow [ticket automation](docs/engineering/runbooks/ticket-automation.md). Check [verification](docs/engineering/runbooks/verification.md) before shipping.

The controller, worktree manager, Git checks and Codex event adapter are adapted from Orizora Kagemichi revision `de80ec5fb6c44e450f6e59fe90441222008ad5ed`. This checkout needs no sibling repository. Website content and site dependencies belong here. Game code, master artwork and strategy documents stay in their own repositories.
