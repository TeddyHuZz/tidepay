import { Contract, ZeroAddress, type ContractRunner, type TransactionResponse } from "ethers";
import { CONFIDENTIAL_USDC_ABI, TIDEPAY_CONFIDENTIAL_ABI } from "./abi";

export {
  BSC_TESTNET_CHAIN_ID,
  BSC_TESTNET_EXPLORER_URL,
  BSC_TESTNET_RPC_URL,
  CONFIDENTIAL_USDC_ABI,
  TIDEPAY_CONFIDENTIAL_ABI,
  ZAMA_BSC_TESTNET_ADDRESSES,
} from "./abi";

export interface BnbMerchantPlan {
  planId: string;
  name: string;
  merchant: string;
  token: string;
  amount: bigint;
  intervalSeconds: bigint;
  crankBounty: bigint;
  protocolFeeBps: number;
  active: boolean;
  createdAt: bigint;
}

export interface BnbSubscriptionRecord {
  subscriber: string;
  nextEpochTimestamp: bigint;
  lastEpochTimestamp: bigint;
  cycleCount: bigint;
  active: boolean;
  encTotalPaidHandle: string;
}

export interface DueBnbSubscription {
  planId: string;
  subscriber: string;
  nextEpochTimestamp: bigint;
}

export interface CreateBnbPlanArgs {
  planId: string;
  name: string;
  token: string;
  amount: bigint;
  intervalSeconds: bigint;
  crankBounty: bigint;
}

export class TidePayBnbClient {
  public readonly contractAddress: string;
  public readonly contract: Contract;
  private readonly runner: ContractRunner;

  constructor(contractAddress: string, runner: ContractRunner) {
    this.contractAddress = contractAddress;
    this.runner = runner;
    this.contract = new Contract(contractAddress, TIDEPAY_CONFIDENTIAL_ABI, runner);
  }

  public tokenContract(tokenAddress: string): Contract {
    return new Contract(tokenAddress, CONFIDENTIAL_USDC_ABI, this.runner);
  }

  public async getPlan(planId: string): Promise<BnbMerchantPlan | null> {
    const raw = await this.contract.getPlan(planId);
    if (!raw || raw.merchant === ZeroAddress) return null;
    return {
      planId: String(raw.planId),
      name: String(raw.name),
      merchant: String(raw.merchant),
      token: String(raw.token),
      amount: BigInt(raw.amount),
      intervalSeconds: BigInt(raw.intervalSeconds),
      crankBounty: BigInt(raw.crankBounty),
      protocolFeeBps: Number(raw.protocolFeeBps),
      active: Boolean(raw.active),
      createdAt: BigInt(raw.createdAt),
    };
  }

  public async getSubscription(planId: string, subscriber: string): Promise<BnbSubscriptionRecord | null> {
    const raw = await this.contract.getSubscription(planId, subscriber);
    if (!raw || raw.subscriber === ZeroAddress) return null;
    return {
      subscriber: String(raw.subscriber),
      nextEpochTimestamp: BigInt(raw.nextEpochTimestamp),
      lastEpochTimestamp: BigInt(raw.lastEpochTimestamp),
      cycleCount: BigInt(raw.cycleCount),
      active: Boolean(raw.active),
      encTotalPaidHandle: String(raw.encTotalPaid),
    };
  }

  public async getAllPlanIds(): Promise<string[]> {
    const ids = (await this.contract.getAllPlanIds()) as string[];
    return [...ids];
  }

  public async getMerchantPlanIds(merchant: string): Promise<string[]> {
    const ids = (await this.contract.getMerchantPlanIds(merchant)) as string[];
    return [...ids];
  }

  public async getPlanSubscribers(planId: string): Promise<string[]> {
    const subs = (await this.contract.getPlanSubscribers(planId)) as string[];
    return [...subs];
  }

  public async getEncryptedMerchantRevenue(merchant: string, tokenAddress: string): Promise<string> {
    return String(await this.contract.getEncryptedMerchantRevenue(merchant, tokenAddress));
  }

  public async getEncryptedPlanRevenue(planId: string): Promise<string> {
    return String(await this.contract.getEncryptedPlanRevenue(planId));
  }

  public async isOperatorApproved(tokenAddress: string, holder: string): Promise<boolean> {
    return Boolean(await this.tokenContract(tokenAddress).isOperator(holder, this.contractAddress));
  }

  public async getEncryptedTokenBalance(tokenAddress: string, account: string): Promise<string> {
    return String(await this.tokenContract(tokenAddress).confidentialBalanceOf(account));
  }

  public async discoverDueSubscriptions(nowSeconds: bigint): Promise<DueBnbSubscription[]> {
    const planIds = await this.getAllPlanIds();
    const due: DueBnbSubscription[] = [];
    for (const planId of planIds) {
      const plan = await this.getPlan(planId);
      if (!plan || !plan.active) continue;
      const subscribers = await this.getPlanSubscribers(planId);
      for (const subscriber of subscribers) {
        const sub = await this.getSubscription(planId, subscriber);
        if (!sub || !sub.active || sub.nextEpochTimestamp > nowSeconds) continue;
        const approved = await this.isOperatorApproved(plan.token, subscriber);
        if (!approved) continue;
        due.push({
          planId,
          subscriber,
          nextEpochTimestamp: sub.nextEpochTimestamp,
        });
      }
    }
    return due;
  }

  public async createPlan(args: CreateBnbPlanArgs): Promise<{ txSignature: string; planId: string }> {
    const tx = (await this.contract.createPlan(
      args.planId,
      args.name,
      args.token,
      args.amount,
      args.intervalSeconds,
      args.crankBounty,
    )) as TransactionResponse;
    await tx.wait();
    return { txSignature: tx.hash, planId: args.planId };
  }

  public async setPlanActive(planId: string, active: boolean): Promise<{ txSignature: string }> {
    const tx = (await this.contract.setPlanActive(planId, active)) as TransactionResponse;
    await tx.wait();
    return { txSignature: tx.hash };
  }

  public async approveOperator(
    tokenAddress: string,
    durationSeconds = 365n * 24n * 60n * 60n,
  ): Promise<{ txSignature: string; until: bigint }> {
    const until = BigInt(Math.floor(Date.now() / 1000)) + durationSeconds;
    const tx = (await this.tokenContract(tokenAddress).setOperator(
      this.contractAddress,
      until,
    )) as TransactionResponse;
    await tx.wait();
    return { txSignature: tx.hash, until };
  }

  public async mintTestnetCusdc(
    tokenAddress: string,
    to: string,
    amount: bigint,
  ): Promise<{ txSignature: string }> {
    const tx = (await this.tokenContract(tokenAddress).mintTestnet(to, amount)) as TransactionResponse;
    await tx.wait();
    return { txSignature: tx.hash };
  }

  public async subscribe(planId: string): Promise<{ txSignature: string; planId: string }> {
    const tx = (await this.contract.subscribe(planId)) as TransactionResponse;
    await tx.wait();
    return { txSignature: tx.hash, planId };
  }

  public async processEpoch(
    planId: string,
    subscriber: string,
  ): Promise<{ txSignature: string; planId: string; subscriber: string }> {
    const tx = (await this.contract.processEpoch(planId, subscriber)) as TransactionResponse;
    await tx.wait();
    return { txSignature: tx.hash, planId, subscriber };
  }

  public async cancelSubscription(planId: string): Promise<{ txSignature: string; planId: string }> {
    const tx = (await this.contract.cancelSubscription(planId)) as TransactionResponse;
    await tx.wait();
    return { txSignature: tx.hash, planId };
  }
}
