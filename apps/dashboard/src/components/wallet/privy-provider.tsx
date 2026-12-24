"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { PrivyProvider, usePrivy, useConnectWallet } from "@privy-io/react-auth";
import {
  toSolanaWalletConnectors,
  useWallets as usePrivySolanaWallets,
  useSignTransaction,
} from "@privy-io/react-auth/solana";
import {
  WalletContext,
  type WalletContextState,
} from "@solana/wallet-adapter-react";
import { WalletModalContext } from "@solana/wallet-adapter-react-ui";
import {
  PublicKey,
  Transaction,
  VersionedTransaction,
  type Connection,
  type SendOptions,
} from "@solana/web3.js";

const PRIVY_APP_ID =
  process.env.NEXT_PUBLIC_PRIVY_APP_ID || "cmv19y55j00y60fkznnp0edbw";
const ACTIVE_WALLET_STORAGE_KEY = "tidepay_active_solana_wallet";

const solanaConnectors = toSolanaWalletConnectors({
  shouldAutoConnect: false,
});

export interface SolanaWalletOption {
  address: string;
  label: string;
  isEmbedded: boolean;
}

interface TidePayWalletControls {
  wallets: SolanaWalletOption[];
  activeAddress: string | null;
  activeLabel: string | null;
  userEmail: string | null;
  selectWallet: (address: string) => void;
  connectAnotherWallet: () => void;
}

const WalletControlsContext = createContext<TidePayWalletControls>({
  wallets: [],
  activeAddress: null,
  activeLabel: null,
  userEmail: null,
  selectWallet: () => {},
  connectAnotherWallet: () => {},
});

export function useTidePayWalletControls() {
  return useContext(WalletControlsContext);
}

function formatWalletLabel(wallet: unknown): { label: string; isEmbedded: boolean } {
  const w = wallet as { walletClientType?: string; standardWallet?: { name?: string } };
  const clientType = w.walletClientType;
  if (clientType === "privy") return { label: "Privy Embedded", isEmbedded: true };
  const rawName = w.standardWallet?.name || clientType || "Solana Wallet";
  const label = rawName.charAt(0).toUpperCase() + rawName.slice(1);
  return { label, isEmbedded: false };
}

function PrivySolanaBridge({ children }: { children: ReactNode }) {
  const { login, logout, authenticated, ready: privyReady, user } = usePrivy();
  const { connectWallet } = useConnectWallet({
    onSuccess: ({ wallet }) => {
      if (wallet?.address && typeof window !== "undefined") {
        window.localStorage.setItem(ACTIVE_WALLET_STORAGE_KEY, wallet.address);
        setSelectedAddress(wallet.address);
      }
    },
  });
  const { ready: walletsReady, wallets } = usePrivySolanaWallets();
  const { signTransaction: privySignTx } = useSignTransaction();

  const [selectedAddress, setSelectedAddress] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(ACTIVE_WALLET_STORAGE_KEY);
  });

  useEffect(() => {
    if (wallets.length === 0) return;
    if (selectedAddress && wallets.some((w) => w.address === selectedAddress)) return;
    const external = wallets.find((w) => !formatWalletLabel(w).isEmbedded);
    const fallback = (external ?? wallets[0]).address;
    setSelectedAddress(fallback);
  }, [wallets, selectedAddress]);

  const solanaWallet = useMemo(() => {
    if (wallets.length === 0) return null;
    if (selectedAddress) {
      const match = wallets.find((w) => w.address === selectedAddress);
      if (match) return match;
    }
    return wallets[0];
  }, [wallets, selectedAddress]);

  const walletOptions: SolanaWalletOption[] = useMemo(
    () =>
      wallets.map((w) => {
        const info = formatWalletLabel(w);
        return { address: w.address, label: info.label, isEmbedded: info.isEmbedded };
      }),
    [wallets],
  );

  const activeInfo = solanaWallet ? formatWalletLabel(solanaWallet) : null;
  const userEmail = user?.email?.address ?? user?.google?.email ?? null;

  const selectWallet = (address: string) => {
    setSelectedAddress(address);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(ACTIVE_WALLET_STORAGE_KEY, address);
    }
  };

  const connectAnotherWallet = () => {
    if (authenticated) {
      connectWallet({
        walletList: ["phantom", "solflare", "backpack"],
        walletChainType: "solana-only",
      });
    } else {
      login();
    }
  };

  const publicKey = useMemo(() => {
    if (!solanaWallet?.address) return null;
    try {
      return new PublicKey(solanaWallet.address);
    } catch {
      return null;
    }
  }, [solanaWallet?.address]);

  const connected = Boolean(publicKey);
  const connecting = !privyReady || !walletsReady;

  const signTransaction = useMemo(() => {
    if (!solanaWallet) return undefined;
    return async <T extends Transaction | VersionedTransaction>(tx: T): Promise<T> => {
      const serialized = tx.serialize();
      const res = await privySignTx({
        transaction: serialized,
        wallet: solanaWallet,
      });
      if (tx instanceof VersionedTransaction) {
        return VersionedTransaction.deserialize(res.signedTransaction) as T;
      }
      return Transaction.from(res.signedTransaction) as T;
    };
  }, [solanaWallet, privySignTx]);

  const sendTransaction = useMemo(() => {
    return async (
      tx: Transaction | VersionedTransaction,
      connection: Connection,
      options?: SendOptions,
    ): Promise<string> => {
      if (!signTransaction) throw new Error("Wallet not connected");
      const signed = await signTransaction(tx);
      const raw = signed.serialize();
      return await connection.sendRawTransaction(raw, options);
    };
  }, [signTransaction]);

  const disconnect = async () => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(ACTIVE_WALLET_STORAGE_KEY);
    }
    setSelectedAddress(null);
    for (const w of wallets) {
      try {
        await w.disconnect();
      } catch {
        // Ignore disconnect error
      }
    }
    try {
      await logout();
    } catch {
      // Ignore logout error
    }
  };

  const walletContextValue: WalletContextState = {
    autoConnect: false,
    wallets: [],
    wallet: solanaWallet
      ? ({
          adapter: {
            name: activeInfo?.label || "Solana Wallet",
            url: "https://privy.io",
            icon: "",
            publicKey,
            connecting: false,
            connected: true,
            ready: true,
            connect: async () => {},
            disconnect,
            sendTransaction,
          },
          readyState: "Installed",
        } as unknown as WalletContextState["wallet"])
      : null,
    publicKey,
    connecting,
    connected,
    disconnecting: false,
    select: () => {},
    connect: async () => {
      connectAnotherWallet();
    },
    disconnect,
    sendTransaction,
    signTransaction: signTransaction as WalletContextState["signTransaction"],
    signAllTransactions: undefined,
    signMessage: undefined,
    signIn: undefined,
  };

  const walletModalContextValue = {
    visible: false,
    setVisible: (visible: boolean) => {
      if (visible) connectAnotherWallet();
    },
  };

  return (
    <WalletControlsContext.Provider
      value={{
        wallets: walletOptions,
        activeAddress: solanaWallet?.address ?? null,
        activeLabel: activeInfo?.label ?? null,
        userEmail,
        selectWallet,
        connectAnotherWallet,
      }}
    >
      <WalletContext.Provider value={walletContextValue}>
        <WalletModalContext.Provider value={walletModalContextValue}>
          {children}
        </WalletModalContext.Provider>
      </WalletContext.Provider>
    </WalletControlsContext.Provider>
  );
}

export function PrivyAppProvider({ children }: { children: ReactNode }) {
  return (
    <PrivyProvider
      appId={PRIVY_APP_ID}
      config={{
        appearance: {
          theme: "dark",
          accentColor: "#00BFB3",
          walletChainType: "solana-only",
          walletList: ["phantom", "solflare", "backpack"],
          showWalletLoginFirst: false,
        },
        loginMethods: ["email", "google", "wallet"],
        embeddedWallets: {
          solana: { createOnLogin: "users-without-wallets" },
        },
        externalWallets: {
          solana: {
            connectors: solanaConnectors,
          },
        },
      }}
    >
      <PrivySolanaBridge>{children}</PrivySolanaBridge>
    </PrivyProvider>
  );
}
