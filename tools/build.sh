#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

echo "==> Cleaning out/"
rm -rf out out-tests tsconfig.src.tsbuildinfo tsconfig.src.bun-check.tsbuildinfo
mkdir -p out

echo "==> Lint"
bun run lint

echo "==> Format check"
bun run format:check

echo "==> Type check"
bun run check

echo "==> Bundle extension"
bun run compile

echo "==> Run tests"
bun test

echo "==> Package extension"
npm run package

echo "==> Done"
