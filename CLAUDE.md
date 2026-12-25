# Webring

Eleventy static site (`src/`, output in `dist/`) plus Netlify functions for `/next`, `/prev` and `/random` (`_lambda/`, output in `functions/`). Members live in `src/data/members.json`.

## Commands
Use Node 22 (`.nvmrc`) and npm.

- Install: `npm ci`
- Dev server: `npm start`
- Lint: `npm run lint`
- Build: `npm run build`
- Unit tests: `npm test` (tests the built functions, so build first)
- Browser tests: `npm run test:e2e` (tests `dist/`, so build first)
- Everything, as CI runs it: `bash scripts/gate.sh`

There is no type check; the code is plain JavaScript.

## Notes
- Keep `@playwright/test` at the version that matches the browser in Claude cloud sessions; do not run `playwright install` there.
- `NODE_OPTIONS=--openssl-legacy-provider` is needed because `netlify-lambda` uses webpack 4.
- The software factory process is in `docs/factory.md`.
