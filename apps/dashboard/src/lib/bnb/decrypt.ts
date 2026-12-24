import type { Signer } from "ethers";
import { BSC_TESTNET_CHAIN_ID, ZAMA_BSC_TESTNET_ADDRESSES } from "@tidepay/sdk-bnb";
import { BNB_RPC_URL } from "@/lib/bnb/config";

const ZAMA_RELAYER_CDN = "https://cdn.zama.org/relayer-sdk-js/0.4.1/relayer-sdk-js.umd.cjs";

interface ZamaRelayerSdkGlobal {
  initSDK: () => Promise<boolean>;
  createInstance: (config: Record<string, unknown>) => Promise<{
    generateKeypair: () => { publicKey: string; privateKey: string };
    createEIP712: (
      publicKey: string,
      contractAddresses: string[],
      startTimestamp: number,
      durationDays: number,
    ) => {
      domain: Record<string, unknown>;
      types: Record<string, Array<{ name: string; type: string }>>;
      message: Record<string, unknown>;
    };
    userDecrypt: (
      handles: Array<{ handle: string; contractAddress: string }>,
      privateKey: string,
      publicKey: string,
      signature: string,
      contractAddresses: string[],
      userAddress: string,
      startTimestamp: number,
      durationDays: number,
    ) => Promise<Record<string, bigint | string>>;
  }>;
}

let sdkLoadPromise: Promise<ZamaRelayerSdkGlobal> | null = null;

function loadRelayerSdk(): Promise<ZamaRelayerSdkGlobal> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Zama decryption runs only in the browser"));
  }
  const existing = (window as unknown as { relayerSDK?: ZamaRelayerSdkGlobal }).relayerSDK;
  if (existing) return Promise.resolve(existing);

  if (!sdkLoadPromise) {
    sdkLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = ZAMA_RELAYER_CDN;
      script.async = true;
      script.onload = () => {
        const sdk = (window as unknown as { relayerSDK?: ZamaRelayerSdkGlobal }).relayerSDK;
        if (sdk) resolve(sdk);
        else reject(new Error("Zama relayerSDK global did not initialize"));
      };
      script.onerror = () => reject(new Error("Failed to load Zama Relayer SDK"));
      document.head.appendChild(script);
    });
  }
  return sdkLoadPromise;
}

export async function decryptBnbUint64(
  handle: string,
  contractAddress: string,
  signer: Signer,
): Promise<bigint> {
  if (!handle || /^0x0+$/.test(handle)) return 0n;

  const sdk = await loadRelayerSdk();
  await sdk.initSDK();

  const instance = await sdk.createInstance({
    aclContractAddress: ZAMA_BSC_TESTNET_ADDRESSES.acl,
    kmsContractAddress: ZAMA_BSC_TESTNET_ADDRESSES.kmsVerifier,
    inputVerifierContractAddress: ZAMA_BSC_TESTNET_ADDRESSES.inputVerifier,
    verifyingContractAddressDecryption: ZAMA_BSC_TESTNET_ADDRESSES.decryptionGateway,
    verifyingContractAddressInputVerification: "0x483b9dE06E4E4C7D35CCf5837A1668487406D955",
    chainId: BSC_TESTNET_CHAIN_ID,
    gatewayChainId: 10901,
    relayerUrl: "https://relayer.testnet.zama.org",
    network: BNB_RPC_URL,
  });

  const keypair = instance.generateKeypair();
  const startTimestamp = Math.floor(Date.now() / 1000);
  const durationDays = 1;
  const contractAddresses = [contractAddress];
  const eip712 = instance.createEIP712(
    keypair.publicKey,
    contractAddresses,
    startTimestamp,
    durationDays,
  );

  const userAddress = await signer.getAddress();
  const { EIP712Domain: _domain, ...typesWithoutDomain } = eip712.types;
  const signature = await signer.signTypedData(
    eip712.domain as never,
    typesWithoutDomain,
    eip712.message,
  );

  const results = await instance.userDecrypt(
    [{ handle, contractAddress }],
    keypair.privateKey,
    keypair.publicKey,
    signature,
    contractAddresses,
    userAddress,
    startTimestamp,
    durationDays,
  );

  const raw = results[handle];
  return typeof raw === "bigint" ? raw : BigInt(String(raw ?? 0));
}
