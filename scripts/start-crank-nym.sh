#!/usr/bin/env bash
set -euo pipefail

if [[ -n "${NYM_PROXY_URL:-}" ]] && command -v nym-socks5-client >/dev/null 2>&1; then
  nym-socks5-client init --id tidepay-crank --provider "${NYM_NETWORK_REQUESTER:-}" || true
  nym-socks5-client run --id tidepay-crank &
  sleep 3
fi

exec pnpm --filter @tidepay/crank start
