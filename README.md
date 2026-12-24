<div align="center">

<img src="./assets/tidepay-logo.png" alt="TidePay Logo" width="160" style="border-radius: 24px;" />

# TidePay

**The Non-Custodial Multi-Chain Recurring Subscription & Billing Engine for Solana, NEAR & BNB Chain**

[![Solana Devnet](https://img.shields.io/badge/Solana-Devnet-14F195?style=flat-square&logo=solana&logoColor=black)](https://explorer.solana.com/address/DfAycPzXuSu4EzqfAprZ11S8oQZ6nucuRniFNrNaK5CQ?cluster=devnet)
[![NEAR Testnet](https://img.shields.io/badge/NEAR-Testnet-00EC97?style=flat-square&logo=near&logoColor=black)](https://testnet.nearblocks.io/address/tidepay-mw1rpoyp.tidepay-e2e-mw1rpm6j.testnet)
[![BSC Testnet](https://img.shields.io/badge/BSC_Testnet-Zama_FHE-F0B90B?style=flat-square&logo=binance&logoColor=black)](https://testnet.bscscan.com/address/0xa0AcD1f79a4339D1Ff96bc0C9F133a98A973322e)
[![Anchor 0.30+](https://img.shields.io/badge/Anchor-0.30+-blue?style=flat-square)](https://www.anchor-lang.com/)
[![Next.js 16](https://img.shields.io/badge/Next.js-16%20App%20Router-black?style=flat-square&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)](https://opensource.org/licenses/MIT)

[🌐 Live Landing](https://tidepay.vercel.app) • [📊 Merchant Console](https://app-tidepay.vercel.app) • [⚡ Actions & Intents API](https://api-tidepay.vercel.app) • [🚀 Deployment Guide](./DEPLOY.md) • [📑 Architecture & PRD](./docs/ARCHITECTURE_AND_PRD.md)

</div>

---

## BNB Chain Privacy Hackathon 2026 Submission

**Tracks Targeted:**
1. **Zama — Confidential Onchain Finance** (BSC Testnet, Chain ID `97`)
2. **NEAR Intents — Confidential Intents** (*Confidential Payments* category)
3. **Nym — Network Privacy** (Opt-in SOCKS5 mixnet transport for keeper & BSC RPC proxy)

**What was built:**
Public on-chain subscriptions expose payer balances, how much each payer has paid, merchant revenue (MRR), and whether a payment failed. TidePay adds three complementary privacy layers on `feat/bnb-privacy`. Plan prices and subscriber addresses stay public. See [what is encrypted and who can decrypt it](./docs/BNB_PRIVACY_SUBMISSION.md):
1. **Zama FHE + ERC-7984 Confidential Billing (`packages/contracts-bnb`, `packages/sdk-bnb`, `packages/protocol-bnb/crank`, `/checkout/bnb/[planId]`):** Non-custodial ERC-7984 delegated pulls (`setOperator` + `confidentialTransferFrom`) on BSC Testnet where subscriber balances, per-cycle transfers, total paid, and merchant revenue stay FHE-encrypted (`euint64`) on-chain while settlements remain time-locked (`block.timestamp >= nextEpochTimestamp`) and selectively decryptable via EIP-712 (`@zama-fhe/relayer-sdk/web`).
2. **NEAR Confidential Intents (`apps/api/src/lib/near-intents.ts`, `/api/near/intents/tokens`):** Cross-chain funding of the NEAR rail from BNB Chain, Solana, Ethereum, or Base. With `confidentiality: "basic" | "advanced"` the swap settles on NEAR's private shard; the origin deposit and NEAR payout remain public. Live quotes: [`docs/evidence/near-confidential-quote.md`](./docs/evidence/near-confidential-quote.md).
3. **Nym Mixnet Network Privacy (`packages/protocol-bnb/crank/src/nym-transport.ts`, `POST /api/bnb/rpc`):** Opt-in `NYM_PROXY_URL` (`socks5h://127.0.0.1:1080`) routing BSC Testnet keeper polling and `processEpoch` txs through `nym-socks5-client` to hide the keeper's origin IP. `REQUIRE_NYM=1` fails closed instead of falling back to clearnet. `pnpm --filter @tidepay/crank-bnb routing-report` produces a routing report (flows, source IP, bypass check, latency). Browser checkout traffic is not routed.

**Prior-work disclosure:** TidePay existed prior to this hackathon as a Solana + NEAR subscription platform at commit [`938de9b`](https://github.com/TeddyHuZz/tidepay/commit/938de9b) (`wenfei` / `master`). Everything for Zama FHE (BSC Testnet), NEAR Confidential Intents, Nym mixnet transport, and Privy multi-chain wallet management was built on branch `feat/bnb-privacy`. [Diff against baseline](https://github.com/TeddyHuZz/tidepay/compare/938de9b...feat/bnb-privacy).

### Live BSC Testnet Deployment & Verified E2E Run (`chainId: 97`)
| Component / Step | Identifier / Transaction |
| :--- | :--- |
| **`TidePayConfidential`** | [`0xa0AcD1f79a4339D1Ff96bc0C9F133a98A973322e`](https://testnet.bscscan.com/address/0xa0AcD1f79a4339D1Ff96bc0C9F133a98A973322e) |
| **`ConfidentialUSDC` (ERC-7984)** | [`0x0a57bd2EfA5214ad20D85E57E7233Edc4298C043`](https://testnet.bscscan.com/address/0x0a57bd2EfA5214ad20D85E57E7233Edc4298C043) |
| 1. `createPlan` (60s cycle) | [`0xf6e1d842...ba2646be`](https://testnet.bscscan.com/tx/0xf6e1d842fedc11efe11291e9283f06721a8ae176e7ed13f57bbd4644ba2646be) |
| 2. `mintTestnetCusdc` | [`0x687ab3ae...fd2988fb1`](https://testnet.bscscan.com/tx/0x687ab3ae39c5dde7538aa03cb435c560e55e81b94d67ab7bb7d3c43fd2988fb1) |
| 3. `approveOperator` (ERC-7984) | [`0x2e8e4eef...71182b7`](https://testnet.bscscan.com/tx/0x2e8e4eefcdfbbec9af267579f35cfadca4da1094b0a238ebf014a631871182b7) |
| 4. `subscribe` (Epoch 1) | [`0xda1b854e...84ae5ce`](https://testnet.bscscan.com/tx/0xda1b854ec9747167dd986145c18ec6de2776c605628adca3db1311c3584ae5ce) |
| 5. Keeper `processEpoch` (Epoch 2, +61s) | [`0x64213cae...186f56ff`](https://testnet.bscscan.com/tx/0x64213cae37af280d141b5430735f4c8a58110d844546bfdc26becf65186f56ff) |
| 6. `cancelSubscription` | [`0x307671d1...bf205c1`](https://testnet.bscscan.com/tx/0x307671d1a019c2fd320d725faba4a3dee7923a99bd101203766db86a8bf205c1) |

### Try it (BNB Privacy Hackathon)
1. **FHEVM Contract Tests:** `pnpm --filter @tidepay/contracts-bnb test` → `4 passing` (encrypted Epoch 0 + Epoch 2 keeper pull, ACL decryption boundaries, branchless insufficient-balance handling).
2. **SDK, Crank, API & Dashboard Suites:** `pnpm --filter @tidepay/sdk-bnb test && pnpm --filter @tidepay/crank-bnb test && pnpm --filter api exec vitest run && pnpm --filter dashboard exec vitest run` → all pass.
3. **Live BSC Testnet 60s E2E:** Set `BSC_TESTNET_PRIVATE_KEY`, `TIDEPAY_BNB_CONTRACT_ADDRESS`, and `BNB_CRANK_PRIVATE_KEY` in `.env.local` and run `./scripts/test-bnb-flow.sh`.
4. **Nym Routing Report:** with `nym-socks5-client` running, `NYM_PROXY_URL=socks5h://127.0.0.1:1080 pnpm --filter @tidepay/crank-bnb routing-report` writes `docs/evidence/nym-routing-report.md`.
5. **Nym Mixnet RPC Proxy:** Run `nym-socks5-client run`, set `NYM_PROXY_URL=socks5h://127.0.0.1:1080`, and check `GET http://localhost:3001/api/bnb/rpc` → `{"transport":"nym-mixnet","nymMixnetConfigured":true}`.

---

## ⚡ The Problem & The TidePay Paradigm

Traditional Web3 subscription implementations force users to lock upfront capital in opaque custodial escrow vaults or manually sign monthly approval popups.

* **Custodial Escrows:** Freeze user liquidity with no clean deterministic exit, forfeit yield, and create smart contract honeypots.
* **Monthly Signatures:** Asking users for recurring manual wallet popups causes steep drop-off and churn.

### The TidePay Solution: Multi-Chain Non-Custodial Subscriptions

TidePay unifies recurring billing across **Solana**, **NEAR**, and **BNB Smart Chain (Zama FHE)** using native on-chain time-locks (`clock.unix_timestamp >= next_epoch_timestamp` on Solana; `block_timestamp >= next_epoch_timestamp_ns` on NEAR; `block.timestamp >= nextEpochTimestamp` on BSC) and a shared permissionless keeper crank:

1. **Solana — Delegated Pull Billing:** Subscribers authorize an SPL / Token-2022 delegation (`approve`) to the Program Authority PDA (`b"tidepay_auth"`). Funds remain in the subscriber's personal wallet until each billing epoch is due, then `transfer_checked` pulls the exact cycle amount.
2. **NEAR — Prepaid NEP-141 & Confidential 1Click Intents:** Subscribers deposit epoch 0 plus prepaid cycles in a NEP-141 token (`ft_transfer_call`) or fund their NEAR account privately cross-chain via NEAR Confidential Intents (`confidentiality: "basic" | "advanced"`). Unused prepaid balances remain immediately refundable on cancellation.
3. **BNB Chain (Zama FHE) — Confidential ERC-7984 Delegated Pull:** Subscribers approve `TidePayConfidential` as an ERC-7984 operator (`setOperator`) for `ConfidentialUSDC` (`cUSDC`). All balances, per-cycle transfers, total paid, and merchant revenue stay FHE-encrypted (`euint64`) on-chain and are selectively decryptable via EIP-712 (`@zama-fhe/relayer-sdk`).
4. **Nym Mixnet Privacy (Opt-In):** `@tidepay/crank-bnb` and `POST /api/bnb/rpc` route BSC Testnet RPC traffic through `nym-socks5-client` (`NYM_PROXY_URL`) to shield origin IPs and timing metadata.
5. **Checks-Effects-Interactions:** On all three chains, state mutations (`cycle_count`, `next_epoch_timestamp`) occur **before** external token transfer calls.
6. **Checkout Distribution:** Share Solana plans as interactive **Solana Actions / Blinks** on X and [dial.to](https://dial.to), or send subscribers directly to hosted `/checkout/[planId]`, `/checkout/near/[planId]`, and `/checkout/bnb/[planId]` pages.
7. **Unified Keeper Crank Network:** `@tidepay/crank` settles Solana due PDAs, NEAR active subscriptions (`@tidepay/crank-near`), and BSC Testnet FHE subscriptions (`@tidepay/crank-bnb`) for protocol-defined keeper bounties.
8. **Clean On-Chain Exit:** Cancelling on Solana closes `SubscriptionRecord` and refunds ~0.0015 SOL rent lamports; cancelling on NEAR refunds remaining `deposited_balance`; cancelling on BNB halts future ERC-7984 operator pulls cleanly.

---

## 📊 Paradigm Comparison

| Feature | Traditional Web2 (Stripe) | Custodial Web3 Escrow | TidePay (Solana) | TidePay (NEAR) | TidePay (BNB · Zama FHE) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Billing Model** | Card Pull (Custodial) | Locked Escrow Vault | **Delegated SPL Pull (`approve`)** | **Prepaid NEP-141 Allowance** | **Confidential ERC-7984 Pull (`setOperator`)** |
| **On-Chain Privacy** | Private (Centralized) | Public | Public | **Confidential Intents (TEE Shard)** | **FHE Encrypted (`euint64`) + Nym Mixnet** |
| **Distribution** | Hosted Link | dApp Modal | **Solana Blinks & Checkout** | **Hosted Checkout & 1Click Intents** | **Hosted Confidential Checkout** |
| **Settlement** | Off-chain Batch | Admin Cron | **Permissionless Keeper** | **Permissionless Keeper** | **Permissionless Keeper (`processEpoch`)** |
| **Yield / Capital** | Merchant/Bank | Trapped in Protocol | **Stays in Subscriber Wallet** | **Stays Refundable Anytime** | **Stays Encrypted in Subscriber Wallet** |
| **Cancellation** | Support / Portal | Complex / Timelocked | **Closes PDA + Refunds SOL Rent** | **Instant Unused USDC Refund** | **Instant On-Chain Operator Stop** |

---

## 🛰️ Live On-Chain Deployments

### Solana Devnet
| Component | Identifier / Address | Details |
| :--- | :--- | :--- |
| **Program ID** | [`DfAycPzXuSu4EzqfAprZ11S8oQZ6nucuRniFNrNaK5CQ`](https://explorer.solana.com/address/DfAycPzXuSu4EzqfAprZ11S8oQZ6nucuRniFNrNaK5CQ?cluster=devnet) | Anchor 0.30+ program on Solana Devnet |
| **Program Authority PDA** | Derived from `[b"tidepay_auth"]` | Non-custodial pull delegate for CPI `transfer_checked` |
| **Devnet USDC Mint** | [`4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`](https://explorer.solana.com/address/4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU?cluster=devnet) | Circle Devnet USDC (6 decimals) |
| **Actions & Intents API** | `https://api-tidepay.vercel.app` | Solana Actions/Blinks + NEAR Sponsor & 1Click proxy |

### NEAR Testnet
| Component | Identifier / Address | Details |
| :--- | :--- | :--- |
| **Dashboard Contract** | [`tidepay-mw1rpoyp.tidepay-e2e-mw1rpm6j.testnet`](https://testnet.nearblocks.io/address/tidepay-mw1rpoyp.tidepay-e2e-mw1rpm6j.testnet) | Deployed WASM contract used by `apps/dashboard` |
| **E2E Recorded Contract** | [`tidepay-mw1pwi6c.tidepay-e2e-mw1pwb5j.testnet`](https://testnet.nearblocks.io/address/tidepay-mw1pwi6c.tidepay-e2e-mw1pwb5j.testnet) | Verified end-to-end keeper settlement ([tx](https://testnet.nearblocks.io/txns/9uSdehPKCX6qFB3YzDzU2fkvVRTQuRrDaQjZrswy813M)) |
| **Testnet USDC (NEP-141)** | `usdc.fakes.testnet` | 6-decimal faucet token with **Get test USDC** in checkout |
| **Testnet RPC** | `https://test.rpc.fastnear.com` | FastNEAR Testnet JSON-RPC endpoint |

### BNB Smart Chain Testnet (Chain ID 97 · Zama FHE)
| Component | Identifier / Address | Details |
| :--- | :--- | :--- |
| **`TidePayConfidential`** | [`0xa0AcD1f79a4339D1Ff96bc0C9F133a98A973322e`](https://testnet.bscscan.com/address/0xa0AcD1f79a4339D1Ff96bc0C9F133a98A973322e) | Non-custodial ERC-7984 subscription engine with FHE encrypted balances & revenue |
| **`ConfidentialUSDC` (`cUSDC`)** | [`0x0a57bd2EfA5214ad20D85E57E7233Edc4298C043`](https://testnet.bscscan.com/address/0x0a57bd2EfA5214ad20D85E57E7233Edc4298C043) | ERC-7984 confidential stablecoin with testnet faucet (`mintTestnet`) |
| **Zama Coprocessor / ACL / KMS** | `0x24f6...e08` / `0x9Ada...c36` / `0x1F7C...dcB` | Official Zama FHEVM protocol contracts on BSC Testnet |
| **Mixnet RPC Proxy** | `POST /api/bnb/rpc` | Opt-in Nym SOCKS5 mixnet proxy (`NYM_PROXY_URL`) for BSC Testnet RPC |

---

## 🏗️ Architecture & Settlement Lifecycle

### Solana: Non-Custodial Delegated Pull
```mermaid
sequenceDiagram
    autonumber
    actor Customer as Subscriber Wallet
    participant Blink as Dial.to / Blink / Checkout
    actor Merchant as Merchant ATA
    participant Anchor as TidePay Anchor Program
    actor Keeper as Unified Keeper Crank

    Note over Customer,Anchor: 1. Onboarding & Epoch 0
    Customer->>Blink: Clicks "1-Click Subscribe"
    Blink->>Customer: Requests signature (Approve Delegation + Subscribe)
    Customer->>Anchor: Calls subscribe()
    Anchor->>Merchant: Pulls Epoch 0 via transfer_checked
    Anchor-->>Customer: Initializes SubscriptionRecord PDA (next_epoch = now + interval)

    Note over Anchor,Keeper: 2. Autonomous Epoch Settlements
    loop Every Billing Epoch (clock >= next_epoch)
        Keeper->>Anchor: process_epoch()
        Anchor->>Anchor: Verify clock.unix_timestamp >= next_epoch_timestamp
        Anchor->>Anchor: Advance next_epoch & increment cycle_count
        Anchor->>Merchant: Payout (Plan Amount - Crank Bounty - Protocol Fee)
        Anchor->>Keeper: Payout Crank Bounty
    end

    Note over Customer,Anchor: 3. Instant Exit & Rent Refund
    Customer->>Anchor: cancel_subscription()
    Anchor->>Customer: Close SubscriptionRecord PDA & refund ~0.0015 SOL rent
```

### NEAR: Prepaid NEP-141 + 1Click Cross-Chain Funding
```mermaid
sequenceDiagram
    autonumber
    actor Customer as Subscriber (NEAR / 1Click)
    participant Intents as NEAR Intents 1Click API
    participant NearContract as TidePay NEAR Contract
    actor Merchant as Merchant NEAR Account
    actor Keeper as Unified Keeper Crank

    opt Cross-Chain Funding
        Customer->>Intents: POST /api/near/intents/quote & swap SOL/ETH/Base -> NEAR USDC
        Intents-->>Customer: Delivers NEP-141 USDC to NEAR account
    end

    Customer->>NearContract: ft_transfer_call(action: "subscribe", depositAmount)
    NearContract->>Merchant: Settles Epoch 0 immediately
    NearContract-->>Customer: Stores prepaid balance & next_epoch_timestamp_ns

    loop Every Billing Epoch (block_timestamp >= next_epoch_timestamp_ns)
        Keeper->>NearContract: process_epoch(plan_id, subscriber_id)
        NearContract->>Merchant: Payout (amount - fee - bounty)
        NearContract->>Keeper: Payout crank_bounty
    end

    Customer->>NearContract: cancel_subscription(plan_id)
    NearContract->>Customer: Refunds remaining deposited_balance in USDC
```

### BNB Chain: Zama FHE + ERC-7984 Confidential Pull + Nym Mixnet
```mermaid
sequenceDiagram
    autonumber
    actor Customer as Subscriber EVM Wallet
    participant Checkout as /checkout/bnb/[planId]
    participant FHEContract as TidePayConfidential (BSC Testnet)
    participant cUSDC as ConfidentialUSDC (ERC-7984)
    actor Merchant as Merchant EVM Wallet
    participant Nym as Nym Mixnet (nym-socks5-client)
    actor Keeper as @tidepay/crank-bnb

    Note over Customer,cUSDC: 1. Non-Custodial Confidential Onboarding
    Customer->>cUSDC: mintTestnet() / wrap cUSDC (encrypted euint64 balance)
    Customer->>cUSDC: setOperator(TidePayConfidential, until)
    Customer->>FHEContract: subscribe(planId)
    FHEContract->>cUSDC: confidentialTransferFrom(Customer -> Merchant & Treasury)
    FHEContract-->>Customer: Updates encrypted encTotalPaid & nextEpochTimestamp

    Note over Keeper,FHEContract: 2. Private Network + Encrypted Epoch Renewal
    loop Every Billing Epoch (block.timestamp >= nextEpochTimestamp)
        Keeper->>Nym: processEpoch(planId, subscriber) via SOCKS5
        Nym->>FHEContract: Relays tx without exposing keeper origin IP
        FHEContract->>FHEContract: Advance nextEpochTimestamp & cycleCount (CEI)
        FHEContract->>cUSDC: Encrypted split (Merchant + Treasury + Keeper Bounty)
    end

    Note over Customer,Merchant: 3. Selective Disclosure (EIP-712) & Cancel
    Customer->>Checkout: Signs EIP-712 -> decrypts own cUSDC balance & total paid
    Merchant->>Checkout: Signs EIP-712 -> decrypts own encrypted plan revenue
    Customer->>FHEContract: cancelSubscription(planId)
```

---

## 🧪 End-to-End Quickstart (60-Second Cycles)

Test the complete recurring billing lifecycle on either chain in under two minutes using the **60s Demo** interval:

1. **Open the Console:** Visit [app-tidepay.vercel.app](https://app-tidepay.vercel.app) and sign in with Privy (email, Google, or Solana wallet). On your first NEAR plan, the dashboard derives an embedded NEAR account and auto-funds testnet gas via `/api/near/sponsor`.
2. **Create a 60s Plan:** Go to `/plans/new`, pick **Solana Devnet** or **NEAR Testnet**, and choose the **60s Demo** interval.
3. **Subscribe:**
   - **Solana:** Open **Share Blink** on [dial.to](https://dial.to) or `/checkout/[planId]` and approve the delegated pull.
   - **NEAR:** Open `/checkout/near/[planId]`, click **Get test USDC** if needed, connect a NEAR wallet, and prepay 1+ cycles (or fund via NEAR Intents 1Click).
4. **Watch Autonomous Renewal:** After 60 seconds, `@tidepay/crank` settles the due epoch on-chain and triggers configured HMAC-SHA256 webhooks.
5. **Cancel & Verify Refund:** Cancel on `/checkout/[planId]` to reclaim Solana PDA rent (~0.0015 SOL), or on `/checkout/near/[planId]` to immediately reclaim unused prepaid USDC.

---

## 📦 Monorepo Structure

```
tidepay/
├── apps/
│   ├── dashboard/          # Next.js 16 App Router console, docs, & Solana/NEAR/BNB checkouts
│   ├── api/                # Next.js 16 Solana Actions/Blinks, NEAR Confidential Intents, & Nym BNB RPC proxy
│   └── web/                # Marketing landing page & brand assets
├── packages/
│   ├── protocol/           # Solana Anchor 0.30+ Rust program + unified keeper crank (@tidepay/crank)
│   ├── contracts-near/     # NEAR Rust NEP-141 subscription contract + unit tests
│   ├── protocol-near/crank # NEAR keeper discovery & e2e runner (@tidepay/crank-near)
│   ├── contracts-bnb/      # Hardhat + Zama FHEVM + ERC-7984 Solidity contracts (BSC Testnet)
│   ├── protocol-bnb/crank  # BSC Testnet keeper worker + Nym SOCKS5 mixnet transport (@tidepay/crank-bnb)
│   ├── types/              # Shared Anchor IDL, TypeScript interfaces, & PDA constants
│   ├── sdk/                # Solana TypeScript client library (@tidepay/sdk)
│   ├── sdk-near/           # NEAR TypeScript client library (@tidepay/sdk-near)
│   └── sdk-bnb/            # BNB Chain TypeScript client library (@tidepay/sdk-bnb)
├── scripts/
│   ├── deploy-bnb-contract.sh   # Compile & deploy Zama FHE contracts to BSC Testnet
│   ├── test-bnb-flow.sh         # Live BSC Testnet 60s E2E verification script
│   ├── start-crank-nym.sh       # Co-located nym-socks5-client + unified crank entrypoint
│   ├── deploy-near-contract.sh  # Build & deploy NEAR WASM contract
│   └── test-near-flow.sh        # Live NEAR Testnet end-to-end verification script
├── Dockerfile.crank             # Railway Docker image bundling nym-socks5-client + @tidepay/crank
├── docs/
│   ├── ARCHITECTURE_AND_PRD.md  # Detailed technical architecture & PRD
│   └── BNB_PRIVACY_HACKATHON_PLAN.md # BNB Chain Privacy Hackathon execution plan
└── DEPLOY.md                    # Vercel (web/api/dashboard) & Railway (unified crank) deployment guide
```

> **Decoupled Architecture:** Applications in `apps/*` interact strictly through `@tidepay/sdk`, `@tidepay/sdk-near`, `@tidepay/sdk-bnb`, and `@tidepay/types`—never importing directly from `packages/protocol`, `packages/contracts-near`, or `packages/contracts-bnb`.

---

## 💻 Developer SDK Quickstart

### Solana (`@tidepay/sdk`)
```bash
pnpm add @tidepay/sdk @solana/web3.js @coral-xyz/anchor @solana/spl-token
```

```typescript
import { Connection, PublicKey } from "@solana/web3.js";
import { TidePayClient } from "@tidepay/sdk";

const connection = new Connection("https://api.devnet.solana.com", "confirmed");
const client = new TidePayClient(connection);

export async function isSolanaSubscribed(planPda: PublicKey, userWallet: PublicKey): Promise<boolean> {
  const [subscriptionPda] = client.findSubscriptionRecordPda(planPda, userWallet);
  const record = await client.getSubscriptionRecord(subscriptionPda);

  const now = BigInt(Math.floor(Date.now() / 1000));
  return Boolean(record?.isActive && now <= record.nextEpochTimestamp + 120n);
}
```

### NEAR (`@tidepay/sdk-near`)
```bash
pnpm add @tidepay/sdk-near near-api-js
```

```typescript
import { Account } from "near-api-js";
import { TidePayNearClient } from "@tidepay/sdk-near";

export async function isNearSubscribed(
  account: Account,
  contractId: string,
  planId: string,
  subscriberId: string,
): Promise<boolean> {
  const nearClient = new TidePayNearClient(account, contractId);
  const record = await nearClient.getSubscription(planId, subscriberId);

  const nowNs = BigInt(Date.now()) * 1_000_000n;
  const graceNs = 120n * 1_000_000_000n;
  return Boolean(
    record?.is_active && nowNs <= BigInt(record.next_epoch_timestamp_ns) + graceNs,
  );
}
```

---

## 🚀 Running Locally & Deploying

```bash
# 1. Install workspace dependencies
pnpm install

# 2. Start all apps & cranks via Turborepo
pnpm dev

# Dashboard: http://localhost:3000
# Actions & Intents API: http://localhost:3001
# Landing Page: http://localhost:3002
```

For production deployment of `apps/web`, `apps/api`, and `apps/dashboard` on Vercel plus the unified Solana + NEAR keeper crank on Railway, see [DEPLOY.md](./DEPLOY.md).

### Running Test Suites

```bash
# NEAR Rust contract unit tests
cargo test --manifest-path packages/contracts-near/Cargo.toml

# Solana Rust protocol tests
cargo test --manifest-path packages/protocol/Cargo.toml

# TypeScript SDK, crank, API, and Dashboard test suites
pnpm --filter @tidepay/sdk-near test
pnpm --filter @tidepay/crank-near test
pnpm --filter api exec vitest run
pnpm --filter dashboard exec vitest run
```

---

## 📄 License

This repository is licensed under the [MIT License](LICENSE).
