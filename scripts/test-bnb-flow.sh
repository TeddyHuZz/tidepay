#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

pnpm --filter @tidepay/crank-bnb exec tsx -e '
import fs from "node:fs";
import path from "node:path";
import { JsonRpcProvider, Wallet } from "ethers";
import { TidePayBnbClient, ZAMA_BSC_TESTNET_ADDRESSES } from "@tidepay/sdk-bnb";
import { BnbCrankWorker } from "./src/worker.ts";

(async () => {
  const envPath = path.resolve(process.cwd(), "../../../.env.local");
  const env: Record<string, string> = { ...process.env } as Record<string, string>;
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (m && !env[m[1]]) env[m[1]] = m[2].replace(/^[\x27"]|[\x27"]$/g, "");
    }
  }

  const rpcUrl = env.BSC_TESTNET_RPC_URL || "https://data-seed-prebsc-1-s1.bnbchain.org:8545";
  const contractAddress = env.TIDEPAY_BNB_CONTRACT_ADDRESS || env.NEXT_PUBLIC_TIDEPAY_BNB_CONTRACT;
  const tokenAddress = env.NEXT_PUBLIC_TIDEPAY_BNB_CUSDC || ZAMA_BSC_TESTNET_ADDRESSES.officialCusdcMock;
  const userKey = env.BSC_TESTNET_PRIVATE_KEY;
  const crankKey = env.BNB_CRANK_PRIVATE_KEY || userKey;

  if (!contractAddress || !userKey || !crankKey) {
    throw new Error("Missing TIDEPAY_BNB_CONTRACT_ADDRESS, BSC_TESTNET_PRIVATE_KEY, or BNB_CRANK_PRIVATE_KEY");
  }

  const provider = new JsonRpcProvider(rpcUrl);
  const userWallet = new Wallet(userKey, provider);
  const crankWallet = new Wallet(crankKey, provider);
  const userClient = new TidePayBnbClient(contractAddress, userWallet);
  const crankClient = new TidePayBnbClient(contractAddress, crankWallet);

  const planId = `e2e-bnb-${Math.floor(Date.now() / 1000)}`;
  const explorer = (tx: string) => `https://testnet.bscscan.com/tx/${tx}`;

  console.log(`Contract: ${contractAddress}`);
  console.log(`Token (cUSDC): ${tokenAddress}`);
  console.log(`User/Merchant: ${userWallet.address}`);
  console.log(`Keeper: ${crankWallet.address}`);
  console.log(`Plan ID: ${planId}`);

  const createRes = await userClient.createPlan({
    planId,
    name: "E2E 60s Confidential Plan",
    token: tokenAddress,
    amount: 5_000_000n,
    intervalSeconds: 60n,
    crankBounty: 50_000n,
  });
  console.log(`1. createPlan tx: ${explorer(createRes.txSignature)}`);

  const mintRes = await userClient.mintTestnetCusdc(tokenAddress, userWallet.address, 50_000_000n);
  console.log(`2. mintTestnetCusdc tx: ${explorer(mintRes.txSignature)}`);

  const approveRes = await userClient.approveOperator(tokenAddress);
  console.log(`3. approveOperator tx: ${explorer(approveRes.txSignature)}`);

  const subRes = await userClient.subscribe(planId);
  console.log(`4. subscribe (Epoch 1) tx: ${explorer(subRes.txSignature)}`);

  const sub1 = await userClient.getSubscription(planId, userWallet.address);
  if (!sub1 || !sub1.active || sub1.cycleCount !== 1n) {
    throw new Error(`Unexpected subscription state after subscribe: ${JSON.stringify(sub1)}`);
  }

  const nowSec = BigInt(Math.floor(Date.now() / 1000));
  const waitSec = Number(sub1.nextEpochTimestamp > nowSec ? sub1.nextEpochTimestamp - nowSec + 5n : 5n);
  console.log(`5. Waiting ${waitSec}s for nextEpochTimestamp (${sub1.nextEpochTimestamp})...`);
  await new Promise((r) => setTimeout(r, waitSec * 1000));

  const worker = new BnbCrankWorker(crankClient, 15_000, 3);
  const settled = await worker.pollOnce();
  if (settled < 1) {
    throw new Error("Keeper crank did not settle any due subscription");
  }

  const sub2 = await userClient.getSubscription(planId, userWallet.address);
  if (!sub2 || sub2.cycleCount !== 2n) {
    throw new Error(`Expected cycleCount=2 after keeper settlement, got ${sub2?.cycleCount}`);
  }
  console.log(`6. Keeper settled Epoch 2! cycleCount=${sub2.cycleCount}, encTotalPaidHandle=${sub2.encTotalPaidHandle}`);

  const cancelRes = await userClient.cancelSubscription(planId);
  console.log(`7. cancelSubscription tx: ${explorer(cancelRes.txSignature)}`);

  const sub3 = await userClient.getSubscription(planId, userWallet.address);
  if (!sub3 || sub3.active) {
    throw new Error("Subscription still active after cancel");
  }
  console.log("SUCCESS: Live BSC Testnet E2E confidential subscription flow verified!");
})().catch((err) => {
  console.error("FAILED:", err);
  process.exit(1);
});
'
