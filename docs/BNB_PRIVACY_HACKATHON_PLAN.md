# TidePay — BNB Chain Privacy Hackathon 2026 Implementation Plan

**Branch:** `feat/bnb-privacy` (forked from `wenfei` at commit `938de9b`)
**Target Tracks:**
1. **Zama — Confidential Onchain Finance ($10,000)** on **BSC Testnet (Chain ID 97)**
2. **NEAR Intents — Confidential Intents ($10,000)** (*Confidential Payments* category)
3. *(Optional Stretch)* **Nym — Network Privacy ($10,000)** for keeper & checkout RPC traffic

**Deadline:** January 15, 2027 (23:59 UTC) on HackQuest.
**Prior-Work Baseline:** Commit `938de9b` (`wenfei`) contains the pre-existing Solana + NEAR TidePay platform. Every package and route added on `feat/bnb-privacy` is isolated and disclosed via diff against `938de9b`.

---

## Core Product Thesis

Public on-chain subscriptions leak who pays whom, how much, and on what cadence—exposing B2B retainers, SaaS seat counts, VPN/privacy tool usage, and creator tiers. This branch upgrades TidePay with two complementary privacy layers:

1. **On-Chain Confidential Billing (Zama FHE on BSC Testnet):** Plan prices stay public for clear checkout UX, while subscriber prepaid deposits, per-cycle transfer amounts, remaining balances, and merchant cumulative revenue stay encrypted (`euint64` via ERC-7984 / FHEVM). Settlement remains permissionlessly time-locked (`block.timestamp >= nextEpochTimestamp`) and selectively decryptable via EIP-712 by the subscriber and merchant.
2. **Cross-Chain Private Funding & Settlement (NEAR Confidential Intents):** Subscribers on BNB Chain, Solana, Ethereum, or Base can fund recurring TidePay subscriptions through NEAR's TEE-backed Confidential Intents 1Click API—preventing public mempool leakage, MEV, and straightforward wallet-to-merchant correlation.

---

## Architecture Additions

```text
tidepay/
├── packages/
│   ├── contracts-bnb/          # Hardhat + @fhevm/solidity + ERC-7984 confidential subscription contract (BSC Testnet)
│   ├── sdk-bnb/                # @tidepay/sdk-bnb (viem/ethers + @zama-fhe/relayer-sdk client & ABI wrappers)
│   └── protocol-bnb/crank/     # @tidepay/crank-bnb (BSC Testnet keeper discovery & epoch settlement)
├── packages/protocol/crank/    # Wire startBnbCrankFromEnv() into unified keeper crank
├── apps/api/src/
│   ├── lib/near-intents.ts     # confidentiality ("public" | "basic" | "advanced"), BNB assets, CONFIDENTIAL_INTENTS mode
│   └── app/api/near/intents/   # Confidential quote/status & token discovery route
└── apps/dashboard/src/
    ├── app/(console)/plans/new # Add "BNB Testnet (Zama FHE)" network option
    ├── app/checkout/bnb/[planId]/ # Confidential checkout (wrap/mint cUSDC, encrypt deposit, decrypt balance, cancel)
    └── components/             # Confidential Intents toggle + BNB origin selector & encrypted revenue view
```

---

## Phased Execution Plan

### Phase 1 — Track 1: NEAR Confidential Intents + BNB Chain Rail
1. **Extend `apps/api/src/lib/near-intents.ts` & API routes**
   - Add `confidentiality?: "public" | "basic" | "advanced"` and optional `depositType` (`"ORIGIN_CHAIN"` | `"CONFIDENTIAL_INTENTS"`) to `QuoteInput` and `requestQuote()`.
   - Add BNB Chain (BSC) USDC/USDT origin asset presets and a cached `GET /api/near/intents/tokens` proxy endpoint.
   - Return clear structured auth guidance if `ONECLICK_JWT` is missing/unauthorized for confidential tiers.
   - **Verify:** `pnpm --filter api exec vitest run`.
2. **Dashboard Checkout UI for Confidential Intents**
   - Add a **Private Routing (Confidential Intents)** selector (`public` / `basic` / `advanced`) and **BNB Chain (BSC)** as a first-class origin chain in the NEAR checkout cross-chain funding panel.
   - Display a concise privacy summary explaining what is shielded on the NEAR private shard vs. visible on origin/destination chains.
   - **Verify:** `pnpm --filter dashboard exec vitest run`.

### Phase 2 — Track 2: Zama FHE Confidential Subscriptions on BSC Testnet
3. **Build `packages/contracts-bnb` (Hardhat + FHEVM + ERC-7984)**
   - Configure Hardhat for **BSC Testnet (`chainId: 97`)** with `@fhevm/solidity`, `@fhevm/hardhat-plugin`, and `@openzeppelin/confidential-contracts`.
   - Implement `TidePayConfidential.sol` (inheriting `ZamaBscConfig`) with:
     - Public plan metadata (price, interval down to 60s, keeper bounty) for transparent UX.
     - Encrypted `euint64` subscriber prepaid balance (`encDepositedBalance`), encrypted per-cycle transfers, and encrypted merchant cumulative revenue (`encTotalRevenue`).
     - Deterministic time-lock (`block.timestamp >= sub.nextEpochTimestamp`) and branchless FHE settlement (`FHE.ge` + `FHE.select`) using Checks-Effects-Interactions before `confidentialTransfer`.
     - Strict ACL (`FHE.allow`) granting decryption only to the subscriber (for their balance) and the merchant (for their revenue).
     - Instant `cancelSubscription()` returning remaining encrypted balance to the subscriber.
   - Include `ConfidentialUSDC.sol` (ERC-7984 testnet token with open testnet faucet mint for demoing) + Hardhat Ignition deployment module for BSC Testnet.
   - **Verify:** Hardhat FHEVM unit tests covering createPlan, subscribe, early crank revert, 60s epoch settlement, insufficient-balance branchless handling, ACL boundaries, and cancel refund.
4. **Build `packages/sdk-bnb` & `packages/protocol-bnb/crank`**
   - `@tidepay/sdk-bnb`: Typed ABI/contract client + `@zama-fhe/relayer-sdk` helpers for client-side encryption and EIP-712 selective decryption.
   - `@tidepay/crank-bnb`: Polls active BSC Testnet subscriptions with an in-memory lock pool and exponential backoff, wired into `packages/protocol/crank/src/index.ts`.
   - Add `scripts/deploy-bnb-contract.sh` and `scripts/test-bnb-flow.sh`.
   - **Verify:** Unit tests for `@tidepay/sdk-bnb` and `@tidepay/crank-bnb`.
5. **Dashboard Integration (`apps/dashboard`)**
   - Add **BNB Testnet (Zama FHE)** to `/plans/new` and merchant dashboard plan list with an **Encrypted Revenue** decrypt button (EIP-712).
   - Add `/checkout/bnb/[planId]` supporting EVM wallet connection, **Get Test cUSDC**, client-side encrypted deposit, decryptable remaining balance, 60s renewal polling, and instant cancel.
   - **Verify:** `pnpm build && pnpm test`.

### Phase 3 — Optional Stretch: Nym Mixnet Privacy
6. Add opt-in SOCKS5 proxy transport (`NYM_PROXY_URL`) to `@tidepay/crank-bnb` and capture routing proof logs if Phases 1 & 2 are complete ahead of schedule.

### Phase 4 — Deployment & Submission (Before Jan 15, 2027)
7. Deploy `TidePayConfidential` + `ConfidentialUSDC` to BSC Testnet (`chainId: 97`), record live tx hashes, update `README.md` with prior-work disclosure (`938de9b`), deploy Vercel/Railway updates, publish X post + demo video, and submit on HackQuest.
