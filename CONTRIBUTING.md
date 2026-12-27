# Contributing to highlighttext.js

Thanks for helping. Small, focused pull requests are the easiest to review.

## Good first contributions

- **A word that is not found, or found where it should not be.** Add the case to [test/match.test.js](test/match.test.js) if it is about letters, or to [scripts/browsers.mjs](scripts/browsers.mjs) if it is about HTML. Then fix it.

## How it works

[src/match.ts](src/match.ts) finds words in a string. It compares simplified text (lower case, no accents) and remembers where each letter came from.

[src/index.ts](src/index.ts) collects the visible text of the page, one string per paragraph or other block, and turns matches into ranges. The browser paints the ranges with the CSS Custom Highlight API.

The package must load without a page, for server rendering.

## Setup

```sh
git clone https://github.com/ckgiri/highlighttext.js.git
cd highlighttext.js
npm install
npm test
```

Node 22 or newer is recommended for development. `npm run demo` serves the demo page.

The demo page is [docs/index.html](docs/index.html). GitHub Pages serves the `docs` folder. After changes in `src`, run `npm run build:site` and commit the copies in `docs`.

## Checks

`npm run check` runs lint, formatting, types, tests with coverage, and package checks. Run `npm run format` to fix formatting.

`npm run test:browser` tests real browsers. Install them once with `npx playwright-core install chromium firefox webkit`.

## Releasing

1. Update the version in `package.json` and add a section to `CHANGELOG.md`.
2. Commit, then push a tag such as `v1.0.1`. The release workflow publishes to npm and creates the GitHub release.
