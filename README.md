# Orizora website

The Orizora coming soon page at `/` uses Vite, TypeScript and Three.js. The HTML and local illustrations work independently of JavaScript. Hosting is outside this repository.

Use Node 26 (`nvm use`), Git 2.43 or later, Bash and npm.

```sh
npm ci --ignore-scripts
npx playwright install chromium
npm test
npm run test:browser
npm run agent -- --help
```

Use `npm run dev` for local development and `npm run preview` after a production build. Scroll or use the arrow keys to travel between prints. Tap the crane or focus it and press Space for a wingbeat. Sound is opt-in.

The sound button loads two local MP3s on first use. The Kagemichi main theme loops for 37.05 seconds with a 2.2-second crossfade. The export repeats the first 300 ms at the end so the Web Audio loop points in `src/sound.ts` can skip encoder padding. Keep those points in sync if replacing the clip. The page turn comes from Kenney’s RPG Audio collection (CC0). Both files are website exports. Keep the original masters out of this repository.

The original scenery is generated offline from `scripts/landscape.mjs`. After changing the illustration, crane or camera, use `npm run posters` to regenerate the WebP layers and stills in `public/` with Chromium. Review the portrait and landscape results before building.

For work on an issue, set up [Git signing and worktrees](docs/engineering/runbooks/worktrees.md), review [AGENTS.md](AGENTS.md) and follow [ticket automation](docs/engineering/runbooks/ticket-automation.md). Check [verification](docs/engineering/runbooks/verification.md) before shipping.

The controller, worktree manager, Git checks and Codex event adapter are adapted from Orizora Kagemichi revision `de80ec5fb6c44e450f6e59fe90441222008ad5ed`. This checkout needs no sibling repository. Website content and site dependencies belong here. Game code, master artwork and strategy documents stay in their own repositories.
