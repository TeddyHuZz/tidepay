# Deploying TidePay

TidePay deploys as **three Vercel Next.js projects** (`apps/web`, `apps/dashboard`, `apps/api`) plus **one Railway service** running the unified Solana + NEAR + BNB keeper crank (`packages/protocol/crank`) with the Nym client in the same container. Blink clients such as dial.to only load Actions over public HTTPS, so the API must be deployed before Blinks can be validated.

## 1. Vercel projects (web, dashboard, API)

In Vercel, import the GitHub repository for each app:

| Project | Root Directory | Framework | Domain |
| --- | --- | --- | --- |
| `tidepay-landing` | `apps/web` | Next.js | `https://tidepay.vercel.app` |
| `tidepay-dashboard` | `apps/dashboard` | Next.js | `https://app-tidepay.vercel.app` |
| `tidepay-api` | `apps/api` | Next.js | `https://api-tidepay.vercel.app` |

Leave the build and install commands at their defaults. Vercel detects the pnpm workspace and installs from the repository root, so `@tidepay/sdk`, `@tidepay/sdk-near`, and `@tidepay/types` resolve. If the install step fails on the pnpm version, set `ENABLE_EXPERIMENTAL_COREPACK=1` so Vercel uses the pinned `pnpm@12.10.1`.

Deploy each project once to get its URL, then set the variables below and redeploy. `NEXT_PUBLIC_*` values are inlined at build time, so changing one requires a redeploy.

## 2. Vercel environment variables

**`tidepay-landing`** (`apps/web`)

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_APP_URL` | `https://<landing-project>.vercel.app` |
| `NEXT_PUBLIC_DASHBOARD_URL` | `https://<dashboard-project>.vercel.app` |
| `NEXT_PUBLIC_API_URL` | `https://<api-project>.vercel.app` |

**`tidepay-api`** (`apps/api`)

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | `https://<api-project>.vercel.app` |
| `NEXT_PUBLIC_DASHBOARD_URL` | `https://<dashboard-project>.vercel.app` |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | Solana Devnet RPC (dedicated provider recommended, e.g. Helius) |
| `SOLANA_RPC_URL` | Same Solana Devnet RPC (server-side Actions & relayer) |
| `RELAYER_SECRET_KEY` | Solana relayer keypair as a JSON byte array (**Sensitive**) |
| `RELAYER_ALLOWED_MERCHANTS` | Allowed Solana merchant wallet addresses (comma-separated) |
| `NEAR_NETWORK_ID` | `testnet` |
| `NEAR_SPONSOR_ACCOUNT_ID` | Funded NEAR testnet account paying gas sponsorship (`*.testnet`) |
| `NEAR_SPONSOR_PRIVATE_KEY` | Matching `ed25519:...` private key for `NEAR_SPONSOR_ACCOUNT_ID` (**Sensitive**) |
| `ONECLICK_JWT` | NEAR Intents 1Click partner JWT, needed for confidential quotes (**Sensitive**) |
| `BSC_TESTNET_RPC_URL` | Optional BSC Testnet RPC for `/api/bnb/rpc` |
| `NYM_PROXY_URL` | **Leave unset on Vercel.** There is no Nym client next to a serverless function, and pointing it at a public proxy would expose an open relay. `/api/bnb/rpc` then reports `transport: direct`. |

**`tidepay-dashboard`** (`apps/dashboard`)

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_APP_URL` | `https://<dashboard-project>.vercel.app` |
| `NEXT_PUBLIC_API_URL` | `https://<api-project>.vercel.app` |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | Solana Devnet RPC (dedicated provider recommended) |
| `NEXT_PUBLIC_TIDEPAY_NEAR_CONTRACT` | Deployed NEAR contract ID (e.g. `tidepay-mw1rpoyp.tidepay-e2e-mw1rpm6j.testnet`) |
| `NEXT_PUBLIC_NEAR_RPC_URL` | Optional NEAR RPC URL (defaults to `https://test.rpc.fastnear.com`) |
| `NEXT_PUBLIC_TIDEPAY_BNB_CONTRACT` | Deployed `TidePayConfidential` address on BSC Testnet |
| `NEXT_PUBLIC_TIDEPAY_BNB_CUSDC` | Optional cUSDC address (defaults to Zama's cUSDCMock) |
| `NEXT_PUBLIC_BSC_TESTNET_RPC_URL` | Optional BSC Testnet RPC |
| `DATABASE_URL` | Neon Postgres connection string for projects & `/api/settlements` cache (**Sensitive**) |
| `NEXT_PUBLIC_DEMO_PLAN_ADDRESS` | Optional Solana demo plan address |
| `NEXT_PUBLIC_USE_SAMPLE_DATA` | `1` only for UI-only preview deployments |

## 3. Unified Keeper Crank on Railway (`@tidepay/crank`)

One process runs the Solana worker, the NEAR crank and the BNB crank, plus an HTTP health endpoint on `PORT`. The Nym client runs in the same container, so no separate Nym service is needed: `NYM_PROXY_URL=socks5h://127.0.0.1:1080` is a localhost address. Only the BNB crank uses it.

### Create the service

1. In Railway, **New Project > Deploy from GitHub repo** and pick this repository. Leave the root directory at the repo root.
2. Add the service variable `RAILWAY_DOCKERFILE_PATH=Dockerfile.crank`. Railway only auto-detects a file named exactly `Dockerfile`. Leave the start command empty; the image starts `scripts/start-crank-nym.sh`.
3. **Settings > Deploy**: set the healthcheck path to `/` and the restart policy to **On failure** (or Always). Do not enable Serverless / App Sleeping.
4. **Settings > Build > Watch Paths** (so a push to `apps/*` does not rebuild the crank):
   `/Dockerfile.crank`, `/scripts/start-crank-nym.sh`, `/pnpm-lock.yaml`, `/packages/protocol/**`, `/packages/protocol-near/**`, `/packages/protocol-bnb/**`, `/packages/sdk/**`, `/packages/sdk-near/**`, `/packages/sdk-bnb/**`, `/packages/types/**`
5. A public domain is optional. Railway runs the healthcheck internally, and the crank stays awake on its own (see below).

Railway injects `PORT`, and the health server already listens on it.

### Variables

| Variable | Value |
| --- | --- |
| `RAILWAY_DOCKERFILE_PATH` | `Dockerfile.crank` |
| `SOLANA_RPC_URL` | Dedicated Solana Devnet RPC URL |
| `CRANK_SECRET_KEY` | Solana crank keeper keypair JSON byte array (**Sensitive**) |
| `POLL_INTERVAL_MS` | `15000` |
| `TIDEPAY_NEAR_CONTRACT_ID` | Deployed NEAR contract account ID |
| `NEAR_NETWORK_ID` | `testnet` |
| `NEAR_CRANK_ACCOUNT_ID` | Funded NEAR testnet keeper account |
| `NEAR_CRANK_PRIVATE_KEY` | Matching `ed25519:...` private key (**Sensitive**) |
| `NEAR_RPC_URL` | `https://rpc.testnet.near.org` (or dedicated testnet RPC) |
| `NEAR_CRANK_POLL_MS` | `10000` |
| `BNB_CRANK_PRIVATE_KEY` | Funded BSC Testnet keeper key (**Sensitive**) |
| `TIDEPAY_BNB_CONTRACT_ADDRESS` | Deployed `TidePayConfidential` address |
| `BNB_POLL_INTERVAL_MS` | `15000` |
| `NYM_PROXY_URL` | `socks5h://127.0.0.1:1080` (enables the Nym client and `REQUIRE_NYM=1` at start) |
| `NYM_NETWORK_REQUESTER` | An active exit-gateway network requester address. Get one with `python3 scripts/nym-pick-requester.py` (required when `NYM_PROXY_URL` is set) |

If `NYM_PROXY_URL` is unset the container skips Nym and the BNB crank talks to BSC directly.

> On NEAR, the crank discovers new subscribers automatically via RPC `view_state` (`b"s"` prefix), skips depleted prepaid balances, and registers keeper token storage once when claiming bounties (`NEAR_CRANK_WATCH` is optional).

### Keeping the crank awake

Railway's Free plan runs container services serverless: a service sleeps after 5 to 10 minutes without *outbound* traffic. The crank polls three chains continuously and the Nym client sends its own traffic, so it should not sleep, and no HTTP pinger is needed. Two cautions:

- **Use Hobby ($5/month, always-on) for the demo and judging window.** Free caps a service at 1 vCPU and 0.5 GB RAM, with about $5 of usage a month; when it runs out the service stops. Node plus three workers plus the Nym client may not fit in 0.5 GB (not measured). A new account's Trial may also be a "Limited Trial" with restricted outbound network, which can block the mixnet gateway connection.
- **Missed cycles are settled back to back.** The BNB contract advances `nextEpochTimestamp` by one interval per `processEpoch` call, so after downtime the keeper settles each missed cycle in a row (I did not check the Solana and NEAR programs for the same behavior). Keep the crank running before judging, and pause or cancel stale demo subscriptions.

A deploy takes a few minutes to build, plus 4 to 30 seconds for the Nym tunnel on start. Check `nymMixnetEnabled`, `bnbCrankEnabled` and `uptimeSeconds` on the health endpoint after every deploy. The container disk is ephemeral, so the Nym identity is re-created on each start; do not attach a volume, since that would remove zero-downtime redeploys.

## 4. Solana Relayer wallet

The Solana relayer pays network fees and rent so a wallet with no SOL can subscribe. Use a dedicated Devnet key and never one that holds real funds.

1. Generate a key (or reuse the one in `apps/api/.env.local`, which is gitignored):
   ```bash
   node -e 'const {Keypair}=require("@solana/web3.js");const k=Keypair.generate();console.log(k.publicKey.toBase58());console.log(JSON.stringify([...k.secretKey]))'
   ```
   Run it from `apps/api` so `@solana/web3.js` resolves.
2. Fund the printed address with 1–2 SOL from <https://faucet.solana.com> (Devnet).
3. Put the byte array in `RELAYER_SECRET_KEY` and the merchant wallet in `RELAYER_ALLOWED_MERCHANTS`.

## 5. Post-deploy verification

1. Open the dashboard, sign in, and create a plan on **Solana Devnet** or **NEAR Testnet** with a **60s demo** interval.
2. Validate Solana Blinks: paste `https://<api-project>.vercel.app/api/actions/subscribe/<plan>` into <https://dial.to>.
3. Subscribe on checkout (and top up/cancel on NEAR) and verify automatic epoch renewals settle after ~60s.
4. For BNB: create a 60s plan on BNB Testnet, subscribe at `/checkout/bnb/<plan>`, and confirm the keeper log shows `transport=nym-mixnet` and a `processEpoch` settles.
5. Run `pnpm --filter @tidepay/crank-bnb routing-report` from a machine with the Nym client and commit `docs/evidence/nym-routing-report.md`.

## Checks

```bash
curl -i https://<api-project>.vercel.app/actions.json                     # 200, Actions CORS headers
curl -i https://<api-project>.vercel.app/api/actions/subscribe/<plan>     # 200, X-Blockchain-Ids: Devnet
curl -i https://<dashboard-project>.vercel.app/checkout/not-a-plan        # 404
curl -s https://<railway-crank>.up.railway.app/                          # (needs a public domain) {"status":"ok","nearCrankEnabled":true,"bnbCrankEnabled":true,"nymMixnetEnabled":true,...}
curl -s https://<api-project>.vercel.app/api/bnb/rpc                      # {"transport":"direct",...} on Vercel is expected
curl -X POST https://<api-project>.vercel.app/api/near/intents/quote -H 'content-type: application/json' \
  -d '{"originAsset":"nep141:sol-5ce3bf3a31af18be40ba30f721101b4341690186.omft.near","amount":"10000000","refundTo":"<solana-address>","recipient":"alice.near","dry":true}'
```
