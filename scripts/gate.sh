#!/usr/bin/env bash
# Needs Node 22 and a Playwright Chromium. There is no type check: plain JavaScript.
set -euo pipefail
cd "$(dirname "$0")/.."

npm ci
npm run lint
npm run build
npm test
npm run test:e2e
