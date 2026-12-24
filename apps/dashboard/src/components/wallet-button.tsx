"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { ChevronDown, ExternalLink, LogOut, Plus, Wallet, X } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { useProject } from "@/components/project-context";
import { Button } from "@/components/ui/button";
import { useTidePayWalletControls, type ChainWalletOption } from "@/components/wallet/privy-provider";
import { WithdrawModal } from "@/components/wallet/withdraw-modal";
import { useNearMerchant } from "@/hooks/use-near-merchant";
import { bnbExplorerUrl } from "@/lib/bnb/config";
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
  const { publicKey, connected, connecting } = useWallet();
  const { setVisible } = useWalletModal();
  const controls = useTidePayWalletControls();
  const { activeProject } = useProject();
  const near = useNearMerchant();
  const [modalOpen, setModalOpen] = useState(false);
  const [withdrawChain, setWithdrawChain] = useState<WithdrawChain | null>(null);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen]);

  if (!isClient) {
    return (
      <Button variant="outline" size={size} disabled>
        Connect wallet
      </Button>
    );
  }

  const hasAnySession = controls.authenticated || (connected && Boolean(publicKey));
  if (!hasAnySession) {
    return (
      <Button size={size} disabled={connecting} onClick={() => setVisible(true)}>
        {connecting ? "Connecting…" : "Connect wallet"}
      </Button>
    );
  }

  const isSm = size === "sm";
  const settingUp = near.status === "deriving" || near.status === "funding" || near.status === "registering";
  const solanaLabel = activeProject.environment === "live" ? "Solana Mainnet" : "Solana Devnet";
  const connectedCount =
    (publicKey ? 1 : 0) + (controls.activeEvmAddress ? 1 : 0) + (near.accountId ? 1 : 0);

  const pillLabel =
    controls.userEmail ??
    (publicKey ? shortAddress(publicKey.toBase58()) : null) ??
    (controls.activeEvmAddress ? shortAddress(controls.activeEvmAddress) : "Accounts");

  const openWithdraw = (chain: WithdrawChain) => {
    setModalOpen(false);
    setWithdrawChain(chain);
  };

  return (
    <>
      <div className="flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className={cn(
            "inline-flex cursor-pointer items-center rounded-md border border-input font-medium outline-none transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            isSm
              ? "h-8 px-2.5 text-xs gap-1.5"
              : "h-9 sm:h-11 px-3 sm:px-3.5 text-xs sm:text-[13px] gap-2",
          )}
        >
          <span className="size-1.5 sm:size-2 rounded-full bg-primary shrink-0" aria-hidden="true" />
          <span className="max-w-36 truncate">{pillLabel}</span>
          <span className="hidden sm:inline rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
            {connectedCount}/3 chains
          </span>
          <ChevronDown className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
        </button>

        <Button
          variant="ghost"
          size="icon"
          aria-label="Sign out"
          title="Sign out"
          className={cn(isSm ? "size-8 [&_svg]:size-3.5" : "size-8 sm:size-11")}
          onClick={() => void controls.signOutAll()}
        >
          <LogOut />
        </Button>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-2xl flex flex-col gap-4 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Wallet className="size-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-foreground">Multi-Chain Accounts</h2>
                  <p className="text-[11px] text-muted-foreground">
                    {controls.userEmail || "Manage payout & signing wallets per network"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            <ChainAccountCard
              title={solanaLabel}
              badge={controls.activeSolanaLabel}
              address={publicKey?.toBase58() ?? null}
              options={controls.solanaWallets}
              onSelect={controls.selectSolanaWallet}
              onConnect={() => {
                setModalOpen(false);
                controls.connectSolanaWallet();
              }}
              onWithdraw={publicKey ? () => openWithdraw("solana") : undefined}
              emptyText="No Solana wallet connected."
              connectLabel="Connect Solana"
            />

            <ChainAccountCard
              title="BNB Testnet (Zama FHE)"
              badge={controls.activeEvmLabel}
              address={controls.activeEvmAddress}
              options={controls.evmWallets}
              onSelect={controls.selectEvmWallet}
              onConnect={() => {
                setModalOpen(false);
                controls.connectEvmWallet();
              }}
              explorerHref={controls.activeEvmAddress ? bnbExplorerUrl("address", controls.activeEvmAddress) : undefined}
              emptyText="No EVM wallet connected."
              connectLabel="Connect EVM"
            />

            <div className="rounded-xl border border-border bg-muted/20 p-3.5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 font-semibold text-foreground">
                    <span>NEAR Testnet</span>
                    {near.accountId && (
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                        Derived
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                    {near.accountId ? shortAddress(near.accountId, 8) : "Created from active Solana wallet on first use."}
                  </div>
                </div>

                {near.accountId ? (
                  <div className="flex items-center gap-1 shrink-0">
                    <Button size="sm" variant="ghost" className="h-7 px-2 text-[11px]" onClick={() => openWithdraw("near")}>
                      Withdraw
                    </Button>
                    <CopyButton value={near.accountId} label="Copy NEAR account id" />
                    <a
                      href={nearExplorerUrl("address", near.accountId)}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="View NEAR account"
                      className="p-1.5 text-muted-foreground hover:text-foreground"
                    >
                      <ExternalLink className="size-3.5" />
                    </a>
                  </div>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px] shrink-0"
                    disabled={settingUp || !NEAR_CONTRACT_ID || !publicKey}
                    onClick={() => void near.prepare()}
                  >
                    {settingUp ? "Setting up…" : "Set up"}
                  </Button>
                )}
              </div>
              {near.error && <p role="alert" className="text-[11px] text-destructive">{near.error}</p>}
            </div>

            <div className="flex items-center justify-between pt-1 border-t border-border">
              <span className="text-[11px] text-muted-foreground">
                Subscribers connect their own wallet on checkout pages.
              </span>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  void controls.signOutAll();
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-destructive hover:underline cursor-pointer shrink-0"
              >
                <LogOut className="size-3" /> Sign out
              </button>
            </div>
          </div>
        </div>
      )}

      {withdrawChain && <WithdrawModal initialChain={withdrawChain} onClose={() => setWithdrawChain(null)} />}
    </>
  );
}

function ChainAccountCard({
  title,
  badge,
  address,
  options,
  onSelect,
  onConnect,
  onWithdraw,
  explorerHref,
  emptyText,
  connectLabel,
}: {
  title: string;
  badge: string | null;
  address: string | null;
  options: ChainWalletOption[];
  onSelect: (addr: string) => void;
  onConnect: () => void;
  onWithdraw?: () => void;
  explorerHref?: string;
  emptyText: string;
  connectLabel: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-muted/20 p-3.5 flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 font-semibold text-foreground">
            <span>{title}</span>
            {badge && (
              <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                {badge}
              </span>
            )}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
            {address ? shortAddress(address, 8) : emptyText}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onWithdraw && (
            <Button size="sm" variant="ghost" className="h-7 px-2 text-[11px]" onClick={onWithdraw}>
              Withdraw
            </Button>
          )}
          {address && <CopyButton value={address} label={`Copy ${title} address`} />}
          {explorerHref && (
            <a
              href={explorerHref}
              target="_blank"
              rel="noreferrer"
              aria-label={`View ${title} account`}
              className="p-1.5 text-muted-foreground hover:text-foreground"
            >
              <ExternalLink className="size-3.5" />
            </a>
          )}
          <Button size="sm" variant="outline" className="h-7 px-2 text-[11px] gap-1" onClick={onConnect}>
            <Plus className="size-3" /> {address ? "Add" : connectLabel}
          </Button>
        </div>
      </div>

      {options.length > 1 && (
        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-border/60">
          {options.map((w) => {
            const active = address?.toLowerCase() === w.address.toLowerCase();
            return (
              <button
                key={w.address}
                type="button"
                onClick={() => onSelect(w.address)}
                className={cn(
                  "rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer",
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
      )}
    </div>
  );
}
