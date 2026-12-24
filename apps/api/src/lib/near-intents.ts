const ONECLICK_BASE_URL = process.env.ONECLICK_API_URL ?? "https://1click.chaindefuser.com";
const QUOTE_DEADLINE_MS = 10 * 60_000;
const DEFAULT_SLIPPAGE_BPS = 100;

export const NEAR_USDC_ASSET = "nep141:17208628f84f5d6ad33f0da3bbbeb27ffcb398eac501a31bd6ad2011e36133a1";

export type ConfidentialityTier = "public" | "basic" | "advanced";
export type DepositType = "ORIGIN_CHAIN" | "CONFIDENTIAL_INTENTS";

const CONFIDENTIALITY_TIERS = new Set<ConfidentialityTier>(["public", "basic", "advanced"]);
const DEPOSIT_TYPES = new Set<DepositType>(["ORIGIN_CHAIN", "CONFIDENTIAL_INTENTS"]);

const NEAR_ACCOUNT_RE = /^(?=.{2,64}$)([a-z\d]+[-_])*[a-z\d]+(\.([a-z\d]+[-_])*[a-z\d]+)*$/;
const EVM_ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const ASSET_RE = /^nep141:[a-zA-Z0-9._-]+$/;
const AMOUNT_RE = /^[1-9]\d{0,38}$/;
const BLOCKCHAIN_RE = /^[a-z0-9_-]{2,20}$/;

export interface QuoteInput {
  originAsset: string;
  destinationAsset?: string;
  amount: string;
  refundTo: string;
  recipient: string;
  confidentiality?: ConfidentialityTier;
  depositType?: DepositType;
  dry?: boolean;
}

export interface OneClickToken {
  assetId: string;
  decimals: number;
  blockchain: string;
  symbol: string;
  price?: number;
  contractAddress?: string;
}

export type Validated<T> = { ok: true; value: T } | { ok: false; error: string };

export function parseQuoteInput(body: unknown): Validated<QuoteInput> {
  const b = (body ?? {}) as Record<string, unknown>;
  const { originAsset, destinationAsset, amount, refundTo, recipient, confidentiality, depositType } = b;
  if (typeof originAsset !== "string" || !ASSET_RE.test(originAsset)) {
    return { ok: false, error: "originAsset must be a 1Click asset id (nep141:...)" };
  }
  const destAsset = destinationAsset === undefined ? NEAR_USDC_ASSET : destinationAsset;
  if (typeof destAsset !== "string" || !ASSET_RE.test(destAsset)) {
    return { ok: false, error: "destinationAsset must be a 1Click asset id (nep141:...)" };
  }
  if (typeof amount !== "string" || !AMOUNT_RE.test(amount)) {
    return { ok: false, error: "amount must be a positive integer string in smallest units" };
  }
  if (typeof refundTo !== "string" || !refundTo.trim()) {
    return { ok: false, error: "refundTo (origin-chain address) is required" };
  }
  const isNearDest = destAsset === NEAR_USDC_ASSET;
  if (isNearDest && typeof recipient === "string" && recipient.endsWith(".testnet")) {
    // 1Click settles on NEAR mainnet; testnet recipients come back as an opaque "Internal server error".
    return { ok: false, error: "1Click delivers to NEAR mainnet; use a .near account as recipient (testnet accounts are not supported)" };
  }
  const validRecipient =
    typeof recipient === "string" &&
    (isNearDest ? NEAR_ACCOUNT_RE.test(recipient) : NEAR_ACCOUNT_RE.test(recipient) || EVM_ADDRESS_RE.test(recipient));
  if (!validRecipient) {
    return {
      ok: false,
      error: isNearDest
        ? "recipient must be a valid NEAR account id"
        : "recipient must be a valid NEAR account id or 0x EVM address",
    };
  }
  const tier: ConfidentialityTier =
    confidentiality === undefined ? "public" : (confidentiality as ConfidentialityTier);
  if (!CONFIDENTIALITY_TIERS.has(tier)) {
    return { ok: false, error: "confidentiality must be 'public', 'basic', or 'advanced'" };
  }
  const depType: DepositType =
    depositType === undefined ? "ORIGIN_CHAIN" : (depositType as DepositType);
  if (!DEPOSIT_TYPES.has(depType)) {
    return { ok: false, error: "depositType must be 'ORIGIN_CHAIN' or 'CONFIDENTIAL_INTENTS'" };
  }
  return {
    ok: true,
    value: {
      originAsset,
      destinationAsset: destAsset,
      amount,
      refundTo: refundTo.trim(),
      recipient,
      confidentiality: tier,
      depositType: depType,
      dry: b.dry === true,
    },
  };
}

export function isConfidentialJwtConfigured(): boolean {
  return Boolean(process.env.ONECLICK_JWT?.trim());
}

async function oneClick(path: string, init: RequestInit & { query?: Record<string, string> } = {}) {
  const { query, ...rest } = init;
  const url = new URL(path, ONECLICK_BASE_URL);
  for (const [k, v] of Object.entries(query ?? {})) url.searchParams.set(k, v);
  const jwt = process.env.ONECLICK_JWT?.trim();
  const res = await fetch(url, {
    ...rest,
    headers: {
      "Content-Type": "application/json",
      ...(jwt ? { Authorization: `Bearer ${jwt}`, "X-API-Key": jwt } : {}),
    },
  });
  const data: unknown = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

export async function requestQuote(q: QuoteInput, now = Date.now()) {
  const tier = q.confidentiality ?? "public";
  const payload: Record<string, unknown> = {
    dry: q.dry ?? false,
    swapType: "EXACT_INPUT",
    slippageTolerance: DEFAULT_SLIPPAGE_BPS,
    originAsset: q.originAsset,
    depositType: q.depositType ?? "ORIGIN_CHAIN",
    destinationAsset: q.destinationAsset ?? NEAR_USDC_ASSET,
    amount: q.amount,
    refundTo: q.refundTo,
    refundType: "ORIGIN_CHAIN",
    recipient: q.recipient,
    recipientType: "DESTINATION_CHAIN",
    deadline: new Date(now + QUOTE_DEADLINE_MS).toISOString(),
  };
  if (tier !== "public") {
    payload.confidentiality = tier;
  }

  const res = await oneClick("/v0/quote", {
    method: "POST",
    body: JSON.stringify(payload),
  });

  if (tier !== "public" && (res.status === 401 || res.status === 403) && !isConfidentialJwtConfigured()) {
    return {
      status: res.status,
      data: {
        ...(typeof res.data === "object" && res.data !== null ? res.data : {}),
        error: "Confidential Intents requires a 1Click partner JWT",
        hint: "Request a JWT at https://partners.near-intents.org and set ONECLICK_JWT in apps/api/.env.local",
      },
    };
  }

  return res;
}

export async function getTokens(blockchain?: string) {
  const normalized = blockchain?.trim().toLowerCase();
  if (normalized && !BLOCKCHAIN_RE.test(normalized)) {
    return { status: 400, data: { error: "Invalid blockchain filter" } };
  }
  const res = await oneClick("/v0/tokens", { method: "GET" });
  if (res.status !== 200) return res;
  const list: OneClickToken[] = Array.isArray(res.data)
    ? (res.data as OneClickToken[])
    : Array.isArray((res.data as { tokens?: unknown })?.tokens)
      ? ((res.data as { tokens: OneClickToken[] }).tokens)
      : [];
  const filtered = normalized
    ? list.filter((t) => t.blockchain?.toLowerCase() === normalized)
    : list;
  return {
    status: 200,
    data: {
      tokens: filtered,
      confidentialJwtConfigured: isConfidentialJwtConfigured(),
    },
  };
}

export const submitDeposit = (txHash: string, depositAddress: string) =>
  oneClick("/v0/deposit/submit", { method: "POST", body: JSON.stringify({ txHash, depositAddress }) });

export const getStatus = (depositAddress: string) => oneClick("/v0/status", { query: { depositAddress } });
