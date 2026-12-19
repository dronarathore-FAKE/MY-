#!/usr/bin/env bash
set -euo pipefail
export NODE_OPTIONS="--experimental-sqlite"
if [ ! -d node_modules ]; then
  npm install
fi
npm run dev
