import { Wallet } from "ethers";
import { BSC_TESTNET_RPC_URL, TidePayBnbClient, type DueBnbSubscription } from "@tidepay/sdk-bnb";
import { createBnbProvider } from "./nym-transport";

export interface BnbCrankConfig {
  rpcUrl: string;
  privateKey: string;
  contractAddress: string;
  pollIntervalMs?: number;
  maxRetries?: number;
}

export interface BnbCrankHandle {
  stop: () => void;
}

export class BnbCrankWorker {
  private readonly client: TidePayBnbClient;
  private readonly pollIntervalMs: number;
  private readonly maxRetries: number;
  private readonly inFlightLocks = new Set<string>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(client: TidePayBnbClient, pollIntervalMs = 15_000, maxRetries = 3) {
    this.client = client;
    this.pollIntervalMs = pollIntervalMs;
    this.maxRetries = maxRetries;
  }

  public start(): BnbCrankHandle {
    if (this.running) return { stop: () => this.stop() };
    this.running = true;
    void this.pollOnce();
    this.timer = setInterval(() => {
      void this.pollOnce();
    }, this.pollIntervalMs);
    return { stop: () => this.stop() };
  }

  public stop(): void {
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public async pollOnce(nowSeconds = BigInt(Math.floor(Date.now() / 1000))): Promise<number> {
    const due = await this.client.discoverDueSubscriptions(nowSeconds);
    let settled = 0;
    await Promise.all(
      due.map(async (item) => {
        const key = `${item.planId}:${item.subscriber.toLowerCase()}`;
        if (this.inFlightLocks.has(key)) return;
        this.inFlightLocks.add(key);
        try {
          await this.settleWithRetry(item);
          settled += 1;
        } catch (err) {
          console.error(`[BNB-CRANK] Failed to settle ${key}:`, err);
        } finally {
          this.inFlightLocks.delete(key);
        }
      }),
    );
    return settled;
  }

  private async settleWithRetry(item: DueBnbSubscription): Promise<string> {
    let delayMs = 1_000;
    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        const { txSignature } = await this.client.processEpoch(item.planId, item.subscriber);
        console.log(`[BNB-CRANK] Settled ${item.planId} for ${item.subscriber}: ${txSignature}`);
        return txSignature;
      } catch (err) {
        if (attempt === this.maxRetries) throw err;
        await new Promise((r) => setTimeout(r, delayMs));
        delayMs *= 2;
      }
    }
    throw new Error("Exhausted retries");
  }
}

export function startBnbCrankFromEnv(): BnbCrankHandle | null {
  const privateKey = process.env.BNB_CRANK_PRIVATE_KEY?.trim();
  const contractAddress = process.env.TIDEPAY_BNB_CONTRACT_ADDRESS?.trim();
  if (!privateKey || !contractAddress) return null;

  const rpcUrl = process.env.BSC_TESTNET_RPC_URL?.trim() || BSC_TESTNET_RPC_URL;
  const nymProxyUrl = process.env.NYM_PROXY_URL?.trim();
  const pollIntervalMs = parseInt(process.env.BNB_POLL_INTERVAL_MS || "15000", 10);

  if (process.env.REQUIRE_NYM === "1" && !nymProxyUrl) {
    throw new Error("REQUIRE_NYM=1 but NYM_PROXY_URL is not set; refusing to poll BSC over clearnet");
  }

  const { provider, mixnetEnabled } = createBnbProvider(rpcUrl, nymProxyUrl);
  const wallet = new Wallet(privateKey, provider);
  const client = new TidePayBnbClient(contractAddress, wallet);
  const worker = new BnbCrankWorker(client, pollIntervalMs);

  console.log(
    `[BNB-CRANK] Started for ${contractAddress} on ${rpcUrl} (keeper ${wallet.address}, transport=${mixnetEnabled ? "nym-mixnet" : "direct"})`,
  );
  return worker.start();
}
