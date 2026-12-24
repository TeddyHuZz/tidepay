"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  PrivyProvider,
  useConnectWallet,
  usePrivy,
  useWallets as usePrivyEvmWallets,
} from "@privy-io/react-auth";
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
import { BrowserProvider, type Eip1193Provider, type Signer } from "ethers";
import { BSC_TESTNET_CHAIN_ID, BSC_TESTNET_EXPLORER_URL, BSC_TESTNET_RPC_URL } from "@tidepay/sdk-bnb";

const PRIVY_APP_ID =
  process.env.NEXT_PUBLIC_PRIVY_APP_ID || "cmv19y55j00y60fkznnp0edbw";
const ACTIVE_SOLANA_KEY = "tidepay_active_solana_wallet";
const ACTIVE_EVM_KEY = "tidepay_active_evm_wallet";
const BSC_TESTNET_HEX = `0x${BSC_TESTNET_CHAIN_ID.toString(16)}`;

const solanaConnectors = toSolanaWalletConnectors({
  shouldAutoConnect: false,
});

export interface ChainWalletOption {
  address: string;
  label: string;
  isEmbedded: boolean;
}

interface TidePayWalletControls {
  authenticated: boolean;
  userEmail: string | null;
  solanaWallets: ChainWalletOption[];
  activeSolanaAddress: string | null;
  activeSolanaLabel: string | null;
  evmWallets: ChainWalletOption[];
  activeEvmAddress: string | null;
  activeEvmLabel: string | null;
  selectSolanaWallet: (address: string) => void;
  selectEvmWallet: (address: string) => void;
  connectSolanaWallet: () => void;
  connectEvmWallet: () => void;
  getEvmSigner: () => Promise<{ address: string; signer: Signer }>;
  signOutAll: () => Promise<void>;
}

const WalletControlsContext = createContext<TidePayWalletControls>({
  authenticated: false,
  userEmail: null,
  solanaWallets: [],
  activeSolanaAddress: null,
  activeSolanaLabel: null,
  evmWallets: [],
  activeEvmAddress: null,
  activeEvmLabel: null,
  selectSolanaWallet: () => {},
  selectEvmWallet: () => {},
  connectSolanaWallet: () => {},
  connectEvmWallet: () => {},
  getEvmSigner: async () => {
    throw new Error("Wallet provider not initialized");
  },
  signOutAll: async () => {},
});

export function useTidePayWalletControls() {
  return useContext(WalletControlsContext);
}

function formatWalletLabel(wallet: unknown, fallback: string): { label: string; isEmbedded: boolean } {
  const w = wallet as {
    walletClientType?: string;
    standardWallet?: { name?: string };
    meta?: { name?: string };
  };
  const clientType = w.walletClientType;
  if (clientType === "privy") return { label: "Privy Embedded", isEmbedded: true };
  const rawName = w.meta?.name || w.standardWallet?.name || clientType || fallback;
  const label = rawName.charAt(0).toUpperCase() + rawName.slice(1);
  return { label, isEmbedded: false };
}

function PrivyMultiChainBridge({ children }: { children: ReactNode }) {
  const { login, logout, authenticated, ready: privyReady, user } = usePrivy();
  const { ready: solanaReady, wallets: rawSolanaWallets } = usePrivySolanaWallets();
  const { ready: evmReady, wallets: rawEvmWallets } = usePrivyEvmWallets();
  const { signTransaction: privySignTx } = useSignTransaction();

  const [selectedSolana, setSelectedSolana] = useState<string | null>(() =>
    typeof window !== "undefined" ? window.localStorage.getItem(ACTIVE_SOLANA_KEY) : null,
  );
  const [selectedEvm, setSelectedEvm] = useState<string | null>(() =>
    typeof window !== "undefined" ? window.localStorage.getItem(ACTIVE_EVM_KEY) : null,
  );

  const { connectWallet } = useConnectWallet({
    onSuccess: ({ wallet }) => {
      const addr = wallet?.address;
      if (!addr || typeof window === "undefined") return;
      if (addr.startsWith("0x")) {
        window.localStorage.setItem(ACTIVE_EVM_KEY, addr);
        setSelectedEvm(addr);
      } else {
        window.localStorage.setItem(ACTIVE_SOLANA_KEY, addr);
        setSelectedSolana(addr);
      }
    },
  });

  useEffect(() => {
    if (rawSolanaWallets.length === 0) return;
    if (selectedSolana && rawSolanaWallets.some((w) => w.address === selectedSolana)) return;
    const external = rawSolanaWallets.find((w) => !formatWalletLabel(w, "Solana").isEmbedded);
    setSelectedSolana((external ?? rawSolanaWallets[0]).address);
  }, [rawSolanaWallets, selectedSolana]);

  useEffect(() => {
    if (rawEvmWallets.length === 0) return;
    if (selectedEvm && rawEvmWallets.some((w) => w.address.toLowerCase() === selectedEvm.toLowerCase())) return;
    const external = rawEvmWallets.find((w) => !formatWalletLabel(w, "EVM").isEmbedded);
    setSelectedEvm((external ?? rawEvmWallets[0]).address);
  }, [rawEvmWallets, selectedEvm]);

  const activeSolana = useMemo(() => {
    if (rawSolanaWallets.length === 0) return null;
    return rawSolanaWallets.find((w) => w.address === selectedSolana) ?? rawSolanaWallets[0];
  }, [rawSolanaWallets, selectedSolana]);

  const activeEvm = useMemo(() => {
    if (rawEvmWallets.length === 0) return null;
    return (
      rawEvmWallets.find((w) => w.address.toLowerCase() === selectedEvm?.toLowerCase()) ??
      rawEvmWallets[0]
    );
  }, [rawEvmWallets, selectedEvm]);

  const solanaOptions: ChainWalletOption[] = useMemo(
    () =>
      rawSolanaWallets.map((w) => {
        const info = formatWalletLabel(w, "Solana");
        return { address: w.address, label: info.label, isEmbedded: info.isEmbedded };
      }),
    [rawSolanaWallets],
  );

  const evmOptions: ChainWalletOption[] = useMemo(
    () =>
      rawEvmWallets.map((w) => {
        const info = formatWalletLabel(w, "EVM");
        return { address: w.address, label: info.label, isEmbedded: info.isEmbedded };
      }),
    [rawEvmWallets],
  );

  const activeSolanaInfo = activeSolana ? formatWalletLabel(activeSolana, "Solana") : null;
  const activeEvmInfo = activeEvm ? formatWalletLabel(activeEvm, "EVM") : null;
  const userEmail = user?.email?.address ?? user?.google?.email ?? null;

  const selectSolanaWallet = useCallback((address: string) => {
    setSelectedSolana(address);
    if (typeof window !== "undefined") window.localStorage.setItem(ACTIVE_SOLANA_KEY, address);
  }, []);

  const selectEvmWallet = useCallback((address: string) => {
    setSelectedEvm(address);
    if (typeof window !== "undefined") window.localStorage.setItem(ACTIVE_EVM_KEY, address);
  }, []);

  const connectSolanaWallet = useCallback(() => {
    if (authenticated) {
      connectWallet({
        walletList: ["phantom", "solflare", "backpack"],
        walletChainType: "solana-only",
      });
    } else {
      login();
    }
  }, [authenticated, connectWallet, login]);

  const connectEvmWallet = useCallback(() => {
    if (authenticated) {
      connectWallet({
        walletList: ["metamask", "detected_ethereum_wallets", "wallet_connect"],
        walletChainType: "ethereum-only",
      });
    } else {
      login();
    }
  }, [authenticated, connectWallet, login]);

  const getEvmSigner = useCallback(async (): Promise<{ address: string; signer: Signer }> => {
    if (activeEvm) {
      try {
        await activeEvm.switchChain(BSC_TESTNET_CHAIN_ID);
      } catch {
        const ethProvider = (await activeEvm.getEthereumProvider()) as Eip1193Provider & {
          request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
        };
        await ethProvider.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: BSC_TESTNET_HEX,
              chainName: "BNB Smart Chain Testnet",
              nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
              rpcUrls: [BSC_TESTNET_RPC_URL],
              blockExplorerUrls: [BSC_TESTNET_EXPLORER_URL],
            },
          ],
        });
      }
      const ethProvider = await activeEvm.getEthereumProvider();
      const provider = new BrowserProvider(ethProvider as unknown as Eip1193Provider);
      const signer = await provider.getSigner();
      return { address: await signer.getAddress(), signer };
    }

    const eth = (
      globalThis as unknown as {
        ethereum?: Eip1193Provider & {
          request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
        };
      }
    ).ethereum;
    if (!eth) throw new Error("No EVM wallet connected. Connect MetaMask or sign in with Privy.");
    await eth.request({ method: "eth_requestAccounts" });
    await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: BSC_TESTNET_HEX }] });
    const provider = new BrowserProvider(eth);
    const signer = await provider.getSigner();
    return { address: await signer.getAddress(), signer };
  }, [activeEvm]);

  const publicKey = useMemo(() => {
    if (!activeSolana?.address) return null;
    try {
      return new PublicKey(activeSolana.address);
    } catch {
      return null;
    }
  }, [activeSolana?.address]);

  const connected = Boolean(publicKey);
  const connecting = !privyReady || !solanaReady || !evmReady;

  const signTransaction = useMemo(() => {
    if (!activeSolana) return undefined;
    return async <T extends Transaction | VersionedTransaction>(tx: T): Promise<T> => {
      const serialized = tx.serialize();
      const res = await privySignTx({
        transaction: serialized,
        wallet: activeSolana,
      });
      if (tx instanceof VersionedTransaction) {
        return VersionedTransaction.deserialize(res.signedTransaction) as T;
      }
      return Transaction.from(res.signedTransaction) as T;
    };
  }, [activeSolana, privySignTx]);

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

  const signOutAll = useCallback(async () => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(ACTIVE_SOLANA_KEY);
      window.localStorage.removeItem(ACTIVE_EVM_KEY);
    }
    setSelectedSolana(null);
    setSelectedEvm(null);
    for (const w of rawSolanaWallets) {
      try {
        await w.disconnect();
      } catch {
        // Ignore disconnect error
      }
    }
    for (const w of rawEvmWallets) {
      try {
        w.disconnect();
      } catch {
        // Ignore disconnect error
      }
    }
    try {
      await logout();
    } catch {
      // Ignore logout error
    }
  }, [rawSolanaWallets, rawEvmWallets, logout]);

  const walletContextValue: WalletContextState = {
    autoConnect: false,
    wallets: [],
    wallet: activeSolana
      ? ({
          adapter: {
            name: activeSolanaInfo?.label || "Solana Wallet",
            url: "https://privy.io",
            icon: "",
            publicKey,
            connecting: false,
            connected: true,
            ready: true,
            connect: async () => {},
            disconnect: signOutAll,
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
      connectSolanaWallet();
    },
    disconnect: signOutAll,
    sendTransaction,
    signTransaction: signTransaction as WalletContextState["signTransaction"],
    signAllTransactions: undefined,
    signMessage: undefined,
    signIn: undefined,
  };

  const walletModalContextValue = {
    visible: false,
    setVisible: (visible: boolean) => {
      if (visible) connectSolanaWallet();
    },
  };

  return (
    <WalletControlsContext.Provider
      value={{
        authenticated,
        userEmail,
        solanaWallets: solanaOptions,
        activeSolanaAddress: activeSolana?.address ?? null,
        activeSolanaLabel: activeSolanaInfo?.label ?? null,
        evmWallets: evmOptions,
        activeEvmAddress: activeEvm?.address ?? null,
        activeEvmLabel: activeEvmInfo?.label ?? null,
        selectSolanaWallet,
        selectEvmWallet,
        connectSolanaWallet,
        connectEvmWallet,
        getEvmSigner,
        signOutAll,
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
          walletChainType: "ethereum-and-solana",
          walletList: ["phantom", "solflare", "backpack", "metamask", "detected_ethereum_wallets"],
          showWalletLoginFirst: false,
        },
        loginMethods: ["email", "google", "wallet"],
        embeddedWallets: {
          ethereum: { createOnLogin: "users-without-wallets" },
          solana: { createOnLogin: "users-without-wallets" },
        },
        externalWallets: {
          solana: {
            connectors: solanaConnectors,
          },
        },
      }}
    >
      <PrivyMultiChainBridge>{children}</PrivyMultiChainBridge>
    </PrivyProvider>
  );
}
