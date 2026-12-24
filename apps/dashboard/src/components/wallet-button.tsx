"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { ArrowLeftRight, ChevronDown, ExternalLink, LogOut, Plus } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { useProject } from "@/components/project-context";
import { Button } from "@/components/ui/button";
import { useTidePayWalletControls } from "@/components/wallet/privy-provider";
import { WithdrawModal } from "@/components/wallet/withdraw-modal";
import { useNearMerchant } from "@/hooks/use-near-merchant";
import { bnbExplorerUrl, connectEvmWallet } from "@/lib/bnb/config";
import { NEAR_CONTRACT_ID, nearExplorerUrl } from "@/lib/near/config";
import { shortAddress } from "@/lib/format";
import type { WithdrawChain } from "@/lib/withdraw";
import { cn } from "@/lib/utils";

const subscribe = () => () => {};

function useIsClient() {
  return useSyncExternalStore(subscribe, () => true, () => false);
}

export function WalletButton({ size = "default" }: { size?: "default" | "sm" | "lg" }) {
  const isClient = useIsClient();
  const { publicKey, connected, connecting, disconnect } = useWallet();
  const { setVisible } = useWalletModal();
  const controls = useTidePayWalletControls();
  const { activeProject } = useProject();
  const near = useNearMerchant();
  const [open, setOpen] = useState(false);
  const [withdrawChain, setWithdrawChain] = useState<WithdrawChain | null>(null);
  const [bnbAddress, setBnbAddress] = useState<string | null>(null);
  const [bnbConnecting, setBnbConnecting] = useState(false);
  const [bnbError, setBnbError] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!isClient) {
    return (
      <Button variant="outline" size={size} disabled>
        Connect wallet
      </Button>
    );
  }

  const handleConnectBnb = async () => {
    setBnbConnecting(true);
    setBnbError(null);
    try {
      const { address } = await connectEvmWallet();
      setBnbAddress(address);
    } catch (err) {
      setBnbError(err instanceof Error ? err.message : "Failed to connect EVM wallet");
    } finally {
      setBnbConnecting(false);
    }
  };

  if (connected && publicKey) {
    const isSm = size === "sm";
    const settingUp = near.status === "deriving" || near.status === "funding" || near.status === "registering";
    const solanaLabel = activeProject.environment === "live" ? "Solana Mainnet" : "Solana Devnet";
    const openWithdraw = (chain: WithdrawChain) => {
      setOpen(false);
      setWithdrawChain(chain);
    };

    return (
      <div ref={menuRef} className="relative flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className={cn(
            "inline-flex cursor-pointer items-center rounded-md border border-input font-mono font-medium outline-none transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            isSm
              ? "h-8 px-2 text-xs gap-1.5"
              : "h-9 sm:h-11 px-2.5 sm:px-3.5 text-xs sm:text-[13px] gap-2"
          )}
        >
          <span className="size-1.5 sm:size-2 rounded-full bg-primary" aria-hidden="true" />
          {controls.activeLabel && (
            <span className="hidden md:inline font-sans text-[11px] text-muted-foreground">
              {controls.activeLabel}
            </span>
          )}
          <span>{shortAddress(publicKey.toBase58())}</span>
          <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
        </button>

        {open && (
          <div className="absolute right-0 top-full z-50 mt-2 w-88 rounded-xl border border-border bg-popover p-3.5 text-xs shadow-xl">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="font-semibold text-foreground">Accounts</div>
              {controls.userEmail && (
                <span className="truncate text-[11px] text-muted-foreground" title={controls.userEmail}>
                  {controls.userEmail}
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 border-b border-border/50 py-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-medium text-muted-foreground">
                  <span>{solanaLabel}</span>
                  {controls.activeLabel && (
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground">
                      {controls.activeLabel}
                    </span>
                  )}
                </div>
                <div className="font-mono text-[11px]">{shortAddress(publicKey.toBase58())}</div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 px-2 text-[11px]"
                  onClick={() => openWithdraw("solana")}
                >
                  Withdraw
                </Button>
                <CopyButton value={publicKey.toBase58()} label="Copy Solana address" />
              </div>
            </div>

            {controls.wallets.length > 1 && (
              <div className="border-b border-border/50 py-2">
                <div className="mb-1.5 flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                  <ArrowLeftRight className="size-3" />
                  <span>Switch active Solana wallet</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {controls.wallets.map((w) => {
                    const active = w.address === controls.activeAddress;
                    return (
                      <button
                        key={w.address}
                        type="button"
                        onClick={() => controls.selectWallet(w.address)}
                        className={cn(
                          "rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                          active
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border bg-background text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {w.label} · {shortAddress(w.address, 4)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 border-b border-border/50 py-2">
              <div className="min-w-0">
                <div className="font-medium text-muted-foreground">NEAR Testnet</div>
                {near.accountId ? (
                  <div className="font-mono text-[11px]">{shortAddress(near.accountId)}</div>
                ) : (
                  <div className="text-[11px] text-muted-foreground">Derived from active Solana wallet.</div>
                )}
              </div>
              {near.accountId ? (
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 px-2 text-[11px]"
                    onClick={() => openWithdraw("near")}
                  >
                    Withdraw
                  </Button>
                  <CopyButton value={near.accountId} label="Copy NEAR account id" />
                  <a href={nearExplorerUrl("address", near.accountId)} target="_blank" rel="noreferrer" aria-label="View NEAR account" className="p-2 text-muted-foreground hover:text-foreground">
                    <ExternalLink className="size-3.5" />
                  </a>
                </div>
              ) : (
                <Button size="sm" variant="outline" className="shrink-0" disabled={settingUp || !NEAR_CONTRACT_ID} onClick={() => void near.prepare()}>
                  {settingUp ? "Setting up…" : "Set up"}
                </Button>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 border-b border-border/50 py-2">
              <div className="min-w-0">
                <div className="font-medium text-muted-foreground">BNB Testnet (Zama FHE)</div>
                {bnbAddress ? (
                  <div className="font-mono text-[11px]">{shortAddress(bnbAddress)}</div>
                ) : (
                  <div className="text-[11px] text-muted-foreground">Connect MetaMask / EVM wallet.</div>
                )}
              </div>
              {bnbAddress ? (
                <div className="flex shrink-0 items-center gap-1">
                  <CopyButton value={bnbAddress} label="Copy BNB address" />
                  <a href={bnbExplorerUrl("address", bnbAddress)} target="_blank" rel="noreferrer" aria-label="View BNB address" className="p-2 text-muted-foreground hover:text-foreground">
                    <ExternalLink className="size-3.5" />
                  </a>
                </div>
              ) : (
                <Button size="sm" variant="outline" className="shrink-0" disabled={bnbConnecting} onClick={() => void handleConnectBnb()}>
                  {bnbConnecting ? "Connecting…" : "Connect EVM"}
                </Button>
              )}
            </div>

            {near.error && <p role="alert" className="mt-1.5 text-[11px] text-destructive">{near.error}</p>}
            {bnbError && <p role="alert" className="mt-1.5 text-[11px] text-destructive">{bnbError}</p>}

            <div className="mt-2.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  controls.connectAnotherWallet();
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
              >
                <Plus className="size-3" /> Connect another wallet
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  void disconnect();
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-destructive hover:underline cursor-pointer"
              >
                <LogOut className="size-3" /> Sign out
              </button>
            </div>
          </div>
        )}
        {withdrawChain && <WithdrawModal initialChain={withdrawChain} onClose={() => setWithdrawChain(null)} />}
        <Button
          variant="ghost"
          size="icon"
          aria-label="Disconnect wallet"
          className={cn(isSm ? "size-8 [&_svg]:size-3.5" : "size-8 sm:size-11")}
          onClick={() => void disconnect()}
        >
          <LogOut />
        </Button>
      </div>
    );
  }

  return (
    <Button size={size} disabled={connecting} onClick={() => setVisible(true)}>
      {connecting ? "Connecting…" : "Connect wallet"}
    </Button>
  );
}
