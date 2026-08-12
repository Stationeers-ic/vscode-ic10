#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

echo "==> Cleaning out/"
rm -rf out tsconfig.src.tsbuildinfo
mkdir -p out

echo "==> Lint"
bun run lint

echo "==> Format check"
bun run format:check

echo "==> Compile TypeScript"
npm run compile

echo "==> Run tests"
bun test

echo "==> Package extension"
npm run package

echo "==> Done"
