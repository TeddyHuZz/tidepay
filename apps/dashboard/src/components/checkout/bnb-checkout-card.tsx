"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Clock, Eye, Loader2, Lock, MoveRight, ShieldCheck } from "lucide-react";
import type { Signer } from "ethers";
import type { BnbSubscriptionRecord, TidePayBnbClient } from "@tidepay/sdk-bnb";
import { CheckoutShell } from "@/components/checkout/checkout-shell";
import { Button } from "@/components/ui/button";
import {
  BNB_CONTRACT_ADDRESS,
  bnbExplorerUrl,
  connectBnbSigner,
  formatCipherHandle,
  tryCreateBnbReader,
} from "@/lib/bnb/config";
import { decryptBnbUint64 } from "@/lib/bnb/decrypt";
import { formatUsdc } from "@/lib/chain/derive";
import { formatCountdown, shortAddress } from "@/lib/format";
import { intervalUnit } from "@/lib/types";

interface BnbCheckoutCardProps {
  planId: string;
  merchant: string;
  tokenAddress: string;
  name: string;
  priceUsdc: string;
  intervalSeconds: number;
  active: boolean;
}

type ActionState =
  | { status: "idle" }
  | { status: "pending"; kind: "mint" | "approve" | "subscribe" | "cancel" }
  | { status: "done"; kind: "mint" | "approve" | "subscribe" | "cancel"; hash: string }
  | { status: "error"; message: string };

interface BnbChainView {
  subscription: BnbSubscriptionRecord | null;
  approved: boolean;
  encBalanceHandle: string;
  encPlanRevenueHandle: string;
}

const FAUCET_MINT_AMOUNT = 100_000_000n;

export function BnbCheckoutCard({
  planId,
  merchant,
  tokenAddress,
  name,
  priceUsdc,
  intervalSeconds,
  active,
}: BnbCheckoutCardProps) {
  const reader = useMemo(() => tryCreateBnbReader(), []);
  const [account, setAccount] = useState<string | null>(null);
  const [signer, setSigner] = useState<Signer | null>(null);
  const [signerClient, setSignerClient] = useState<TidePayBnbClient | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [action, setAction] = useState<ActionState>({ status: "idle" });
  const [view, setView] = useState<BnbChainView | null>(null);
  const [decrypted, setDecrypted] = useState<{ balance?: string; totalPaid?: string; planRevenue?: string }>({});
  const [decryptingKey, setDecryptingKey] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!account || !reader) return;
    let cancelled = false;
    Promise.all([
      reader.getSubscription(planId, account),
      reader.isOperatorApproved(tokenAddress, account),
      reader.getEncryptedTokenBalance(tokenAddress, account),
      reader.getEncryptedPlanRevenue(planId),
    ]).then(
      ([subscription, approved, encBalanceHandle, encPlanRevenueHandle]) => {
        if (!cancelled) {
          setView({ subscription, approved, encBalanceHandle, encPlanRevenueHandle });
        }
      },
      (err: unknown) => {
        if (!cancelled) {
          setAction({
            status: "error",
            message: err instanceof Error ? err.message : "Failed to read BSC Testnet state",
          });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [account, planId, reader, tokenAddress, version]);

  const handleConnect = useCallback(async () => {
    setConnecting(true);
    setAction({ status: "idle" });
    try {
      const { address, signer: nextSigner, client } = await connectBnbSigner();
      setAccount(address);
      setSigner(nextSigner);
      setSignerClient(client);
      setDecrypted({});
      setVersion((v) => v + 1);
    } catch (err) {
      setAction({
        status: "error",
        message: err instanceof Error ? err.message : "Wallet connection failed",
      });
    } finally {
      setConnecting(false);
    }
  }, []);

  const runAction = useCallback(
    async (kind: "mint" | "approve" | "subscribe" | "cancel", fn: (client: TidePayBnbClient) => Promise<{ txSignature: string }>) => {
      if (!signerClient) return;
      setAction({ status: "pending", kind });
      try {
        const { txSignature } = await fn(signerClient);
        setAction({ status: "done", kind, hash: txSignature });
        setVersion((v) => v + 1);
      } catch (err) {
        setAction({
          status: "error",
          message: err instanceof Error ? err.message : `Transaction failed (${kind})`,
        });
      }
    },
    [signerClient],
  );

  const sub = view?.subscription ?? null;
  const isSubscribed = Boolean(sub?.active);
  const nextEpochMs = sub ? Number(sub.nextEpochTimestamp) * 1000 : 0;
  const isDue = isSubscribed && nextEpochMs <= nowMs;
  const countdownText = formatCountdown(nextEpochMs, nowMs);
  const isOwner = Boolean(account && account.toLowerCase() === merchant.toLowerCase());
  const pending = action.status === "pending";
  const unit = intervalUnit(intervalSeconds);

  useEffect(() => {
    if (!isSubscribed || !isDue) return;
    const interval = setInterval(() => setVersion((v) => v + 1), 8_000);
    return () => clearInterval(interval);
  }, [isSubscribed, isDue]);

  const handleDecrypt = useCallback(
    async (field: "balance" | "totalPaid" | "planRevenue", handle: string | undefined, targetContract: string) => {
      if (!signer || !handle) return;
      setDecryptingKey(field);
      try {
        const value = await decryptBnbUint64(handle, targetContract, signer);
        setDecrypted((prev) => ({ ...prev, [field]: `${formatUsdc(value)} cUSDC` }));
      } catch (err) {
        setAction({
          status: "error",
          message: err instanceof Error ? err.message : "EIP-712 decryption failed",
        });
      } finally {
        setDecryptingKey(null);
      }
    },
    [signer],
  );

  const ownerNotice = isOwner ? (
    <div className="rounded-xl border border-warning/40 bg-warning-soft px-4 py-3 text-xs text-warning flex items-center justify-between gap-2">
      <span>
        Connected as plan merchant. Encrypted plan revenue:{" "}
        <strong className="font-mono">
          {decrypted.planRevenue ?? formatCipherHandle(view?.encPlanRevenueHandle)}
        </strong>
      </span>
      {signer && view?.encPlanRevenueHandle && !decrypted.planRevenue && (
        <button
          type="button"
          disabled={decryptingKey === "planRevenue"}
          onClick={() => void handleDecrypt("planRevenue", view.encPlanRevenueHandle, BNB_CONTRACT_ADDRESS)}
          className="inline-flex items-center gap-1 rounded-md border border-warning/40 px-2 py-1 text-[11px] font-semibold hover:bg-warning/10 cursor-pointer shrink-0"
        >
          <Eye className="size-3" />
          {decryptingKey === "planRevenue" ? "Decrypting…" : "Decrypt"}
        </button>
      )}
    </div>
  ) : null;

  return (
    <CheckoutShell
      chainLabel="BNB TESTNET · ZAMA FHE"
      name={name}
      merchant={merchant}
      priceUsdc={priceUsdc}
      intervalSeconds={intervalSeconds}
      tokenLabel="cUSDC (ERC-7984 Encrypted)"
      cycles={1}
      totalDueUsdc={priceUsdc}
      protectionText="Non-custodial ERC-7984 delegated pull on BNB Smart Chain Testnet. Balances, per-cycle transfers, and merchant revenue remain FHE-encrypted on-chain."
      wallet={{
        connected: Boolean(account),
        accountId: account,
        balanceUsdc: view ? "Encrypted" : null,
        onConnect: () => void handleConnect(),
        onChangeWallet: () => void handleConnect(),
        connecting,
      }}
      ownerNotice={ownerNotice}
    >
      <div className="rounded-2xl border border-border bg-card p-6 flex flex-col justify-between gap-5 shadow-xl min-h-117.5">
        <div className="flex flex-col gap-5">
          <div className="flex items-center justify-between border-b border-border pb-4">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-foreground">
                {isSubscribed ? "Confidential Subscription Active" : "Confidential Delegated Pull"}
              </h2>
              <p className="text-xs text-muted-foreground mt-1">
                Powered by Zama FHEVM &amp; OpenZeppelin ERC-7984 on BSC Testnet.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              <Lock className="size-3" /> FHE Encrypted
            </span>
          </div>

          <div className="rounded-xl border border-border bg-muted/20 p-4 flex flex-col gap-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Wallet cUSDC Balance</span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-foreground">
                  {decrypted.balance ?? formatCipherHandle(view?.encBalanceHandle)}
                </span>
                {signer && view?.encBalanceHandle && !/^0x0+$/.test(view.encBalanceHandle) && !decrypted.balance && (
                  <button
                    type="button"
                    disabled={decryptingKey === "balance"}
                    onClick={() => void handleDecrypt("balance", view.encBalanceHandle, tokenAddress)}
                    className="inline-flex items-center gap-1 rounded border border-border bg-background px-1.5 py-0.5 text-[10px] font-semibold hover:bg-muted cursor-pointer"
                  >
                    <Eye className="size-2.5" />
                    {decryptingKey === "balance" ? "Signing…" : "Decrypt"}
                  </button>
                )}
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">ERC-7984 Operator Approved</span>
              <span className="font-semibold text-foreground">{view?.approved ? "Yes (Delegated)" : "Not yet"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Billing Cadence</span>
              <span className="font-semibold text-foreground">
                {priceUsdc} cUSDC / {unit}
              </span>
            </div>
            {isSubscribed && sub && (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Cycles Settled</span>
                  <span className="font-mono font-semibold text-foreground">{sub.cycleCount.toString()}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Encrypted Total Paid</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-foreground">
                      {decrypted.totalPaid ?? formatCipherHandle(sub.encTotalPaidHandle)}
                    </span>
                    {signer && !/^0x0+$/.test(sub.encTotalPaidHandle) && !decrypted.totalPaid && (
                      <button
                        type="button"
                        disabled={decryptingKey === "totalPaid"}
                        onClick={() => void handleDecrypt("totalPaid", sub.encTotalPaidHandle, BNB_CONTRACT_ADDRESS)}
                        className="inline-flex items-center gap-1 rounded border border-border bg-background px-1.5 py-0.5 text-[10px] font-semibold hover:bg-muted cursor-pointer"
                      >
                        <Eye className="size-2.5" />
                        {decryptingKey === "totalPaid" ? "Signing…" : "Decrypt"}
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-border">
                  <span className="inline-flex items-center gap-1 text-muted-foreground">
                    <Clock className="size-3.5" /> Next Autonomous Pull
                  </span>
                  <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    {isDue ? "Due now (awaiting keeper)" : `In ${countdownText}`}
                  </span>
                </div>
              </>
            )}
          </div>

          {!BNB_CONTRACT_ADDRESS ? (
            <Button size="lg" disabled className="w-full py-4 text-sm font-bold">
              Set NEXT_PUBLIC_TIDEPAY_BNB_CONTRACT to enable BNB checkout
            </Button>
          ) : !account ? (
            <button
              type="button"
              onClick={() => void handleConnect()}
              disabled={connecting}
              className="w-full py-3.5 px-6 rounded-xl font-bold text-sm md:text-base transition-all flex items-center justify-center gap-2 cursor-pointer bg-[#34d399] hover:bg-[#2ecc71] text-zinc-950 disabled:opacity-50"
            >
              {connecting ? "Connecting EVM wallet…" : "Connect EVM Wallet (BSC Testnet)"} <MoveRight className="size-4" />
            </button>
          ) : !active ? (
            <Button size="lg" disabled className="w-full py-4 text-sm font-bold">
              This plan is paused
            </Button>
          ) : isSubscribed ? (
            <div className="flex flex-col gap-3">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <ShieldCheck className="size-4 shrink-0" />
                <span>
                  Keeper cranks settle each epoch on-chain via FHE without exposing your cUSDC balance or transfer amounts.
                </span>
              </div>
              <button
                type="button"
                disabled={pending}
                onClick={() => void runAction("cancel", (c) => c.cancelSubscription(planId))}
                className="w-full py-3 px-5 rounded-xl border border-destructive/40 bg-destructive/10 text-destructive font-semibold text-sm hover:bg-destructive/20 transition-colors cursor-pointer disabled:opacity-50"
              >
                {pending && action.kind === "cancel" ? "Cancelling…" : "Cancel Confidential Subscription"}
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                disabled={pending}
                onClick={() => void runAction("mint", (c) => c.mintTestnetCusdc(tokenAddress, account, FAUCET_MINT_AMOUNT))}
                className="w-full py-2.5 px-4 rounded-xl border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground transition-colors cursor-pointer disabled:opacity-50"
              >
                {pending && action.kind === "mint" ? "Minting test cUSDC…" : "Get 100 Test cUSDC (BSC Testnet Faucet)"}
              </button>

              {!view?.approved ? (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => void runAction("approve", (c) => c.approveOperator(tokenAddress))}
                  className="w-full py-3.5 px-6 rounded-xl font-bold text-sm md:text-base transition-all flex items-center justify-center gap-2 cursor-pointer bg-[#34d399] hover:bg-[#2ecc71] text-zinc-950 disabled:opacity-50"
                >
                  {pending && action.kind === "approve" ? (
                    <>
                      <Loader2 className="size-4 animate-spin" /> Approving ERC-7984 Operator…
                    </>
                  ) : (
                    <>
                      Step 1: Approve Non-Custodial Operator <MoveRight className="size-4" />
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => void runAction("subscribe", (c) => c.subscribe(planId))}
                  className="w-full py-3.5 px-6 rounded-xl font-bold text-sm md:text-base transition-all flex items-center justify-center gap-2 cursor-pointer bg-[#34d399] hover:bg-[#2ecc71] text-zinc-950 disabled:opacity-50"
                >
                  {pending && action.kind === "subscribe" ? (
                    <>
                      <Loader2 className="size-4 animate-spin" /> Confirming Confidential Subscribe…
                    </>
                  ) : (
                    <>
                      Step 2: Subscribe Confidentially ({priceUsdc} cUSDC) <MoveRight className="size-4" />
                    </>
                  )}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2 text-xs">
          {account && (
            <div className="text-muted-foreground">
              Connected: <strong className="font-mono text-foreground">{shortAddress(account, 6)}</strong>
            </div>
          )}
          {action.status === "error" && (
            <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-destructive">
              {action.message}
            </p>
          )}
          {action.status === "done" && (
            <p role="status" className="text-muted-foreground">
              Transaction confirmed.{" "}
              <a
                href={bnbExplorerUrl("tx", action.hash)}
                target="_blank"
                rel="noreferrer"
                className="text-primary hover:underline font-medium"
              >
                View on BscScan Testnet ↗
              </a>
            </p>
          )}
        </div>
      </div>
    </CheckoutShell>
  );
}
