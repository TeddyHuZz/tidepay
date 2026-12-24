#!/usr/bin/env bash
set -euo pipefail

if [[ -n "${NYM_PROXY_URL:-}" ]]; then
  command -v nym-socks5-client >/dev/null || { echo "NYM_PROXY_URL set but nym-socks5-client is missing" >&2; exit 1; }
  # Pick a live network requester from the Nym directory; the one in older docs was removed.
  : "${NYM_NETWORK_REQUESTER:?set NYM_NETWORK_REQUESTER to an active exit-gateway network requester address}"

  [[ -d "$HOME/.nym/socks5-clients/tidepay-crank" ]] || \
    nym-socks5-client init --id tidepay-crank --provider "$NYM_NETWORK_REQUESTER"
  nym-socks5-client run --id tidepay-crank &

  port="${NYM_PROXY_URL##*:}"
  for _ in $(seq 1 60); do
    (exec 3<>"/dev/tcp/127.0.0.1/${port%%/*}") 2>/dev/null && break
    sleep 1
  done || true
  (exec 3<>"/dev/tcp/127.0.0.1/${port%%/*}") 2>/dev/null || { echo "nym-socks5-client did not open port ${port}" >&2; exit 1; }
  export REQUIRE_NYM=1
fi

exec pnpm --filter @tidepay/crank start
