"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Loader2, ShieldCheck } from "lucide-react";
import {
  ORIGIN_CHAINS,
  decimalToSmallestUnits,
  fetchIntentTokens,
  requestConfidentialQuote,
  type ConfidentialityTier,
  type ConfidentialQuoteResult,
  type IntentToken,
} from "@/lib/near/intents-client";
import { cn } from "@/lib/utils";

interface ConfidentialIntentsPanelProps {
  recipient: string | null;
  requiredUsdc: string;
}

const TIERS: { id: ConfidentialityTier; label: string; desc: string }[] = [
  { id: "basic", label: "Confidential (Basic)", desc: "The swap settles on the NEAR private shard instead of NEAR mainnet." },
  { id: "advanced", label: "Confidential (Advanced)", desc: "Same private-shard settlement, advanced tier." },
  { id: "public", label: "Standard (Public)", desc: "Standard 1Click swap that settles on NEAR mainnet." },
];

export function ConfidentialIntentsPanel({ recipient, requiredUsdc }: ConfidentialIntentsPanelProps) {
  const [open, setOpen] = useState(false);
  const [chain, setChain] = useState<string>("bsc");
  const [tokens, setTokens] = useState<IntentToken[]>([]);
  const [selectedAsset, setSelectedAsset] = useState<string>("");
  const [jwtReady, setJwtReady] = useState<boolean>(false);
  const [loadingTokens, setLoadingTokens] = useState(false);
  const [tier, setTier] = useState<ConfidentialityTier>("basic");
  const [amountInput, setAmountInput] = useState(requiredUsdc);
  // 1Click settles on NEAR mainnet, so a .testnet checkout account cannot receive the swap output.
  const [mainnetRecipient, setMainnetRecipient] = useState(recipient && !recipient.endsWith(".testnet") ? recipient : "");
  const effectiveRecipient = mainnetRecipient.trim();
  const [refundTo, setRefundTo] = useState("");
  const [dryRun, setDryRun] = useState(true);
  const [quoting, setQuoting] = useState(false);
  const [result, setResult] = useState<ConfidentialQuoteResult | null>(null);

  useEffect(() => {
    setAmountInput(requiredUsdc);
  }, [requiredUsdc]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoadingTokens(true);
    setResult(null);
    fetchIntentTokens(chain)
      .then((res) => {
        if (cancelled) return;
        setTokens(res.tokens);
        setJwtReady(res.confidentialJwtConfigured);
        setSelectedAsset(res.tokens[0]?.assetId ?? "");
      })
      .catch(() => {
        if (!cancelled) {
          setTokens([]);
          setSelectedAsset("");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingTokens(false);
      });
    return () => {
      cancelled = true;
    };
  }, [chain, open]);

  const currentToken = tokens.find((t) => t.assetId === selectedAsset) ?? tokens[0];

  const handleQuote = async () => {
    if (!effectiveRecipient || !currentToken) return;
    const smallest = decimalToSmallestUnits(amountInput, currentToken.decimals);
    if (!smallest) {
      setResult({ ok: false, status: 400, error: "Enter a valid positive amount" });
      return;
    }
    if (!refundTo.trim()) {
      setResult({ ok: false, status: 400, error: "Enter your origin-chain refund address" });
      return;
    }
    setQuoting(true);
    setResult(null);
    try {
      const res = await requestConfidentialQuote({
        originAsset: currentToken.assetId,
        amount: smallest,
        refundTo: refundTo.trim(),
        recipient: effectiveRecipient,
        confidentiality: tier,
        dry: dryRun,
      });
      setResult(res);
    } catch {
      setResult({ ok: false, status: 502, error: "Could not reach TidePay Intents API" });
    } finally {
      setQuoting(false);
    }
  };

  return (
    <div className="rounded-xl border border-border bg-muted/20 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-muted/40 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-4 text-emerald-500" />
          <div>
            <div className="text-xs font-semibold text-foreground">
              Private Cross-Chain Funding (NEAR Confidential Intents)
            </div>
            <div className="text-[11px] text-muted-foreground">
              Fund from BNB Chain, Solana, Ethereum, or Base via TEE private shard
            </div>
          </div>
        </div>
        {open ? <ChevronUp className="size-4 text-muted-foreground" /> : <ChevronDown className="size-4 text-muted-foreground" />}
      </button>

      {open && (
        <div className="px-4 pb-4 pt-2 border-t border-border flex flex-col gap-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-muted-foreground">Origin Chain</span>
              <select
                value={chain}
                onChange={(e) => setChain(e.target.value)}
                className="rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-foreground"
              >
                {ORIGIN_CHAINS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-muted-foreground">Origin Asset</span>
              <select
                value={selectedAsset}
                onChange={(e) => setSelectedAsset(e.target.value)}
                disabled={loadingTokens || tokens.length === 0}
                className="rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-foreground disabled:opacity-50"
              >
                {loadingTokens ? (
                  <option value="">Loading tokens…</option>
                ) : tokens.length === 0 ? (
                  <option value="">No tokens available</option>
                ) : (
                  tokens.map((t) => (
                    <option key={t.assetId} value={t.assetId}>
                      {t.symbol} ({t.blockchain.toUpperCase()})
                    </option>
                  ))
                )}
              </select>
            </label>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-medium text-muted-foreground">Privacy Mode</span>
            <div className="grid grid-cols-3 gap-1.5">
              {TIERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTier(item.id)}
                  className={cn(
                    "px-2 py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer",
                    tier === item.id
                      ? "border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : "border-border bg-background text-muted-foreground hover:text-foreground",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {TIERS.find((t) => t.id === tier)?.desc}
              {tier !== "public" && !jwtReady && " · Requires ONECLICK_JWT on API server for live confidential execution."}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-muted-foreground">
                Amount ({currentToken?.symbol ?? "USDC"})
              </span>
              <input
                type="text"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-foreground font-mono"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-muted-foreground">Origin Refund Address</span>
              <input
                type="text"
                placeholder={chain === "sol" ? "Solana address" : "0x..."}
                value={refundTo}
                onChange={(e) => setRefundTo(e.target.value)}
                className="rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-foreground font-mono"
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={dryRun}
                onChange={(e) => setDryRun(e.target.checked)}
                className="rounded border-border"
              />
              Dry-run quote (preview without generating deposit address)
            </label>

            <button
              type="button"
              disabled={quoting || !effectiveRecipient || !currentToken}
              onClick={() => void handleQuote()}
              className="px-3.5 py-2 rounded-lg bg-foreground text-background font-semibold text-xs hover:opacity-90 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {quoting && <Loader2 className="size-3.5 animate-spin" />}
              {dryRun ? "Preview Private Quote" : "Get Deposit Address"}
            </button>
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-muted-foreground">Recipient (NEAR mainnet account)</span>
            <input
              type="text"
              placeholder="you.near"
              value={mainnetRecipient}
              onChange={(e) => setMainnetRecipient(e.target.value)}
              className="rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-foreground font-mono"
            />
          </label>

          <p className="text-[11px] text-muted-foreground">
            Privacy scope: with a confidential mode the swap itself settles on the NEAR private shard. The deposit on the
            origin chain and the payout on NEAR are still public transactions, so an observer may be able to pair them.
            Quotes are priced on NEAR mainnet; the testnet subscription is funded separately.
          </p>

          {result && (
            <div
              className={cn(
                "rounded-lg border px-3 py-2.5 text-[11px] flex flex-col gap-1",
                result.ok
                  ? "border-emerald-500/40 bg-emerald-500/10 text-foreground"
                  : "border-destructive/40 bg-destructive/10 text-destructive",
              )}
            >
              {result.ok ? (
                <>
                  <div className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {dryRun ? "Quote Ready" : "Confidential Deposit Address Ready"} ({tier})
                  </div>
                  {result.amountOutFormatted && (
                    <div>
                      Estimated NEAR USDC received: <strong className="font-mono">{result.amountOutFormatted} USDC</strong>
                    </div>
                  )}
                  {result.depositAddress && (
                    <div className="break-all font-mono">Deposit to: {result.depositAddress}</div>
                  )}
                  {result.timeEstimate !== undefined && (
                    <div className="text-muted-foreground">Estimated settlement: ~{result.timeEstimate}s</div>
                  )}
                </>
              ) : (
                <>
                  <div className="font-semibold">{result.error}</div>
                  {result.hint && <div className="text-muted-foreground">{result.hint}</div>}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
