#!/bin/sh
set -eu
node --check public/app.js
node test.cjs
npm install --prefix .qa --no-audit --no-fund --no-save --ignore-scripts playwright-core@1.49.1 @sparticuz/chromium@131.0.1
node browser.cjs
