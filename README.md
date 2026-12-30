# Code Hunger

A coding-practice and contest interface built with React, TypeScript, Vite and an Express API. This repository is an isolated local portfolio demonstration, not a public code execution service.

## Demonstrated scope

- Browse the seeded problem catalogue and individual problem details.
- Explore the editor, contest pages, learning paths, profiles and progress UI.
- Practice locally: drafts are saved separately by problem and language in this browser, including empty drafts. Reset the current language or mark a problem practiced manually; this marker is not a scored submission.
- Use the built-in in-memory storage for disposable demonstrations.
- See a clear unavailable state when execution or scored submission is requested.

The judge is intentionally paused on the server. Neither execution nor scored submissions execute browser-supplied code. Some screens are prototype features; accounts, collaboration, third-party problem rights, persistent storage and production authorization have not been independently certified. Do not use real customer or candidate data.

## Local setup

Node.js 22.18 or later; use the pinned npm lockfile.

```bash
npm ci --ignore-scripts
npm run check
npm run test:judge-pause
npm run build
HOST=127.0.0.1 PORT=3000 npm start
```

Open http://127.0.0.1:3000 in your browser. Stop with Ctrl+C. Keep the demonstration local; no AI API key or external judge is needed. The helpbot is disabled without a configured provider. Never place credentials in the repository.

## Verification

```bash
npm run check
npm run test:judge-pause
npm run build
node scripts/portfolio-smoke.mjs
```

The smoke test starts an isolated built server on the loopback interface, checks the homepage, health endpoint, seeded catalogue, problem API and direct browser-route HTML, and confirms both judge endpoints return 503 rather than executing an input.

Optional browser regression check (with a disposable local server already running): install Python Playwright and its Chromium browser in a test virtual environment, then run `CODE_HUNGER_TEST_URL=http://127.0.0.1:3000 python scripts/check-local-practice.py`. It checks local drafts and manual practice at desktop and phone viewport sizes, with external browser requests blocked. This does not validate hosted collaboration or real accounts.

See [judge release gate](docs/judge-release-readiness.md) for the independent review requirements before any hosted judge or real-user release. No claim of commercial launch readiness or verified ownership of third-party exercise content is made.
