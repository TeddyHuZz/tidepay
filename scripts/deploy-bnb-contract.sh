#!/usr/bin/env bash
set -euo pipefail

if [[ -z "${BSC_TESTNET_PRIVATE_KEY:-}" ]]; then
  echo "BSC_TESTNET_PRIVATE_KEY is required" >&2
  exit 1
fi

pnpm --filter @tidepay/contracts-bnb compile
pnpm --filter @tidepay/contracts-bnb deploy:bsc-testnet
