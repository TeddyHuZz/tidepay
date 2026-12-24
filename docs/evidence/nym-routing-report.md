# Routing Report: tidepay-crank-bnb

Generated 2026-12-24T13:45:08.502Z on Node 26.10.0. Result: **PASS**

The flows below run through the crank's real transport (`createBnbProvider`), the same code path the keeper uses.

## 1. Outbound flows

| Flow | Route | Reason for clearnet |
|------|-------|---------------------|
| eth_chainId | mixnet |  |
| eth_blockNumber | mixnet |  |
| eth_call TidePayConfidential.getAllPlanIds | mixnet |  |

## 2. Source IP seen by an echo service (https://checkip.amazonaws.com)

| Path | IP |
|------|----|
| Mixnet | 85.17.239.108 |
| Direct | (redacted) |

Result: PASS, the IPs differ

## 3. Bypass check

Mechanism: `net.client.socket` diagnostics channel (Node >= 22.17 / 24.2). Proxy: `socks5h://127.0.0.1:1080`.
Every TCP connection opened in the app phase must go to the local SOCKS client.

| Host:port (app phase) | Connections |
|-----------------------|-------------|
| 127.0.0.1:1080 | 11 |

Result: PASS, no connection other than the SOCKS client

Limits: detects new TCP connections only (a reused keep-alive socket is invisible), no UDP, main thread only, and it detects but does not block. This process only sees its own sockets, so the gateway connection made by `nym-socks5-client` is not listed.

## 4. Latency (median ms)

| Flow | Mixnet | Direct |
|------|--------|--------|
| eth_chainId | 2858 | 116 |
| eth_blockNumber | 3211 | 114 |
| eth_call TidePayConfidential.getAllPlanIds | 2770 | 128 |

## What the mixnet hides

- The BSC RPC provider (data-seed-prebsc-1-s1.bnbchain.org) sees the Nym exit's address, not the keeper's.
- Local DNS lookups are resolved at the exit (`socks5h`).
- The exit node still sees the destination host and the JSON-RPC payload. Gateway operators see timing and volume.
- Signed transactions are public on BSC once mined. The mixnet hides who submitted them, not that they exist.

## Setup of this run

- Client: `nym-socks5-client` 1.1.91, release `nym-binaries-v2026.24-kyoto`, sha256 `564222b18ca16450649fa9d5eaa0c9c98652df10baa794ffdf021aea03011fed` (matches the release `hashes.json`).
- Ran in Docker (`linux/amd64`, emulated on an Apple Silicon Mac), published on `127.0.0.1:1080`.
- Entry gateway: `exit-node.finland-10.nym.cat`. Network requester: exit gateway node 3381 (NL, performance 0.99), chosen from the Nym directory with the same ranking as `scripts/nym-pick-requester.py`.
- Echo services are tried in order and the first one that answers on both paths is used. `api.ipify.org` was blocked on the direct path from this network, so `checkip.amazonaws.com` was used.
- The first request after setup is slow, and the emulated client adds overhead. Latency of about 3 s per call is higher than the 0.6 to 2.6 s Nym's docs report for warm native clients.
- The report covers reads through the crank's transport (`createBnbProvider`). It does not cover a signed `processEpoch` transaction.
