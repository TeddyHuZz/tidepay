# TidePay: BNB Chain Privacy Hackathon submission

Tracks: **Zama** (Confidential Onchain Finance), **NEAR Intents** (Confidential Intents), **Nym** (Network Privacy).
Prior work: Solana + NEAR TidePay at commit `938de9b`. Everything for Zama, Nym and Confidential Intents is on `feat/bnb-privacy`.

## 1. Zama: what is encrypted, and who can decrypt it

`TidePayConfidential` bills recurring subscriptions with ERC-7984 confidential tokens. The subscriber approves the contract as an operator and a permissionless keeper pulls each cycle.

| Data | Visibility | Who can decrypt |
|------|-----------|-----------------|
| Plan id, name, price, interval, keeper bounty, merchant, token | Public | n/a |
| Subscriber address, `cycleCount`, epoch timestamps, events | Public | n/a |
| Subscriber token balance | Encrypted | Subscriber |
| Amount moved in each pull | Encrypted | Sender and receiver |
| Whether a pull succeeded (balance was enough) | Encrypted | Subscriber, merchant (via totals) |
| `encTotalPaid` per subscriber | Encrypted | Subscriber, merchant |
| Merchant revenue (per token and per plan) | Encrypted | Merchant |
| Keeper bounty, protocol fee balances | Encrypted | Keeper, treasury |

Why confidentiality matters here: on a public chain, a merchant's revenue and every payer's solvency are readable by anyone, including competitors. A pull that fails because the payer ran out of funds is also visible. Here the ERC-7984 token transfers 0 instead of reverting when the payer is short, so a payer who runs dry does not revert and does not leak that fact.

What is not private: who subscribes to which plan, and the plan price. `cycleCount` counts billing attempts, not successful payments; whether a payment succeeded is only visible through the decrypted totals.

Cancel: `cancelSubscription` sets `active = false`, and `processEpoch` then reverts with `SubscriptionInactive`, so no further pull can happen for that plan. The ERC-7984 operator approval is token-level and shared across plans, so the subscriber can also revoke it with `setOperator(contract, 0)`.

Tests: `pnpm --filter @tidepay/contracts-bnb test` (4 tests covering the 60s keeper cycle, insufficient balance, ACL boundaries, resubscribe after cancel, and invalid input).

## 2. NEAR Intents: Confidential Intents

Cross-chain funding for the NEAR rail uses the 1Click foreign-to-foreign flow with `confidentiality: "basic" | "advanced"`.

- The swap settles on the NEAR private shard instead of NEAR mainnet.
- The origin-chain deposit and the NEAR payout are still public transactions. An observer may be able to pair them. TidePay does not claim they are unlinkable; the NEAR docs ask integrators not to.
- 1Click settles on NEAR mainnet. `.testnet` recipients fail upstream with an opaque error, so the API rejects them with a clear message and the checkout panel takes a mainnet `.near` recipient for quotes.
- Evidence: [`docs/evidence/near-confidential-quote.md`](./evidence/near-confidential-quote.md) holds live dry-run quotes for `public`, `basic` and `advanced` (BSC USDC to NEAR USDC). Pricing is identical across tiers, which matches the docs: the parameter changes where settlement happens, not the price.

The NEAR rail funds the NEAR subscription. It does not fund the BSC cUSDC subscription.

## 3. Nym: network privacy

Routed through the mixnet:
- The BNB keeper (`@tidepay/crank-bnb`): polling, `processEpoch` transactions.
- `POST /api/bnb/rpc` on a deployment that has a `nym-socks5-client` next to it.

Not routed (clearnet): the browser checkout's RPC calls, the Zama relayer calls, and the relayer SDK script loaded from the Zama CDN. The hosted `/api/bnb/rpc` on Vercel has no Nym client, so it forwards directly unless `NYM_PROXY_URL` points at one.

Fail closed: `REQUIRE_NYM=1` makes the keeper refuse to start and the RPC route return 503 when `NYM_PROXY_URL` is missing. `scripts/start-crank-nym.sh` sets it automatically when a proxy is configured.

Routing report (Nym's four-part format: flows, source IP, bypass check, latency):

```bash
nym-socks5-client init --id tidepay-crank --provider <active network requester>
nym-socks5-client run --id tidepay-crank &
NYM_PROXY_URL=socks5h://127.0.0.1:1080 TIDEPAY_BNB_CONTRACT_ADDRESS=0xa0AcD1f79a4339D1Ff96bc0C9F133a98A973322e \
  pnpm --filter @tidepay/crank-bnb routing-report
```

The report is written to `docs/evidence/nym-routing-report.md` and the command exits non-zero on a bypass or identical IPs. Needs Node 22.17+ or 24.2+.

Limits: the exit node sees the destination host and the JSON-RPC payload; gateways see timing and volume; mined transactions are public. Mixnet RPC latency is roughly 0.5 to 5 s per call, fine for a keeper polling every 15 s, not for latency-sensitive paths. The bypass check only sees new TCP connections from this process.

## 4. Three-minute demo script

1. (0:00) Problem: show a public subscription on a block explorer, with merchant revenue and payer balances readable by anyone.
2. (0:20) Create a 60s plan on `/plans/new`, network BNB Testnet (Zama FHE).
3. (0:40) `/checkout/bnb/[planId]`: Get test cUSDC, approve operator, subscribe. Show BscScan: transfer events exist, amounts do not.
4. (1:15) Decrypt balance and total paid with the EIP-712 prompt. Switch to the merchant and decrypt revenue. Try an unrelated wallet: it cannot decrypt.
5. (1:45) Wait for the keeper's `processEpoch` at +60s. Show the keeper log with `transport=nym-mixnet`.
6. (2:10) Show `docs/evidence/nym-routing-report.md`: mixnet IP differs, bypass check passes.
7. (2:30) NEAR checkout panel: preview a Confidential (Basic) quote from BNB USDC. State what stays public.
8. (2:50) Cancel. Close on the "who can see what" table.

## 5. X thread draft (tag @zama @BNBCHAIN, #ZamaDeveloperProgram)

1. Public subscriptions expose merchant revenue and whether a payer ran out of funds. TidePay bills recurring payments on BNB Chain with Zama FHE: balances, amounts and revenue stay encrypted.
2. Non-custodial: the subscriber approves an ERC-7984 operator, a permissionless keeper pulls each cycle on a time lock, cancel stops pulls.
3. Selective disclosure: subscriber and merchant decrypt their own numbers with an EIP-712 signature. Anyone else sees ciphertext.
4. The keeper routes its RPC traffic through the Nym mixnet, with a routing report showing source IP, bypass check and latency.
5. Cross-chain funding for the NEAR rail uses NEAR Confidential Intents. The swap settles on the private shard; the deposit and payout stay public, and we say so.
6. Live on BSC testnet: <contract link>. Code: <repo link>. Demo: <video link>.

## 6. Submission checklist

- [x] Run the routing report with a real Nym client and commit `docs/evidence/nym-routing-report.md` (generated 2026-12-24, PASS; rerun from the deployed setup if you can)
- [ ] Pick a live Nym network requester (`python3 scripts/nym-pick-requester.py`) and set `NYM_NETWORK_REQUESTER` on Railway
- [ ] Record the 3-minute video (script above)
- [ ] Publish the X thread
- [ ] Confirm the Vercel env has the live `NEXT_PUBLIC_TIDEPAY_BNB_CONTRACT`
- [ ] Submit repo, site, X post and video on HackQuest by January 15, 2027 23:59 UTC
