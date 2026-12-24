import { BrowserProvider, JsonRpcProvider, type Eip1193Provider, type Signer } from "ethers";
import {
  BSC_TESTNET_CHAIN_ID,
  BSC_TESTNET_EXPLORER_URL,
  BSC_TESTNET_RPC_URL,
  TidePayBnbClient,
  ZAMA_BSC_TESTNET_ADDRESSES,
} from "@tidepay/sdk-bnb";

export const BNB_CONTRACT_ADDRESS = process.env.NEXT_PUBLIC_TIDEPAY_BNB_CONTRACT?.trim() ?? "";
export const BNB_CUSDC_ADDRESS =
  process.env.NEXT_PUBLIC_TIDEPAY_BNB_CUSDC?.trim() || ZAMA_BSC_TESTNET_ADDRESSES.officialCusdcMock;
export const BNB_RPC_URL = process.env.NEXT_PUBLIC_BSC_TESTNET_RPC_URL?.trim() || BSC_TESTNET_RPC_URL;
export const BNB_PROTOCOL_FEE_BPS = 50;

const BSC_TESTNET_CHAIN_HEX = `0x${BSC_TESTNET_CHAIN_ID.toString(16)}`;

export function bnbExplorerUrl(kind: "tx" | "address", value: string): string {
  return `${BSC_TESTNET_EXPLORER_URL}/${kind}/${value}`;
}

export function bnbCheckoutUrl(planId: string): string {
  const base = (process.env.NEXT_PUBLIC_DASHBOARD_URL ?? "").replace(/\/$/, "");
  const path = `/checkout/bnb/${encodeURIComponent(planId)}`;
  return base ? `${base}${path}` : path;
}

export function formatCipherHandle(handle: string | null | undefined): string {
  if (!handle || /^0x0+$/.test(handle)) return "0x0000…0000 (uninitialized)";
  return `${handle.slice(0, 10)}…${handle.slice(-6)}`;
}

export function tryCreateBnbReader(): TidePayBnbClient | null {
  if (!BNB_CONTRACT_ADDRESS) return null;
  const provider = new JsonRpcProvider(BNB_RPC_URL, BSC_TESTNET_CHAIN_ID);
  return new TidePayBnbClient(BNB_CONTRACT_ADDRESS, provider);
}

export async function connectEvmWallet(): Promise<{ address: string; signer: Signer }> {
  const eth = (globalThis as unknown as { ethereum?: Eip1193Provider & { request: (args: { method: string; params?: unknown[] }) => Promise<unknown> } }).ethereum;
  if (!eth) {
    throw new Error("No EVM wallet detected. Install MetaMask or a BNB-compatible wallet.");
  }

  await eth.request({ method: "eth_requestAccounts" });
  try {
    await eth.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: BSC_TESTNET_CHAIN_HEX }],
    });
  } catch (err) {
    const code = (err as { code?: number })?.code;
    if (code === 4902) {
      await eth.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: BSC_TESTNET_CHAIN_HEX,
            chainName: "BNB Smart Chain Testnet",
            nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
            rpcUrls: [BNB_RPC_URL],
            blockExplorerUrls: [BSC_TESTNET_EXPLORER_URL],
          },
        ],
      });
    } else {
      throw err;
    }
  }

  const provider = new BrowserProvider(eth);
  const signer = await provider.getSigner();
  const address = await signer.getAddress();
  return { address, signer };
}

export async function connectBnbSigner(): Promise<{ address: string; signer: Signer; client: TidePayBnbClient }> {
  if (!BNB_CONTRACT_ADDRESS) {
    throw new Error("NEXT_PUBLIC_TIDEPAY_BNB_CONTRACT is not configured");
  }
  const { address, signer } = await connectEvmWallet();
  const client = new TidePayBnbClient(BNB_CONTRACT_ADDRESS, signer);
  return { address, signer, client };
}
