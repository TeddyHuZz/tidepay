export type ConfidentialityTier = "public" | "basic" | "advanced";

export interface IntentToken {
  assetId: string;
  decimals: number;
  blockchain: string;
  symbol: string;
  price?: number;
}

export interface ConfidentialQuoteRequest {
  originAsset: string;
  amount: string;
  refundTo: string;
  recipient: string;
  confidentiality: ConfidentialityTier;
  dry: boolean;
}

export interface ConfidentialQuoteResult {
  ok: boolean;
  status: number;
  depositAddress?: string;
  amountOutFormatted?: string;
  amountInFormatted?: string;
  timeEstimate?: number;
  error?: string;
  hint?: string;
}

export const ORIGIN_CHAINS = [
  { id: "bsc", label: "BNB Chain (BSC)" },
  { id: "sol", label: "Solana" },
  { id: "eth", label: "Ethereum" },
  { id: "base", label: "Base" },
] as const;

export function getApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001").replace(/\/$/, "");
}

export function decimalToSmallestUnits(amountStr: string, decimals: number): string | null {
  const cleaned = amountStr.replace(/,/g, "").trim();
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const [whole, frac = ""] = cleaned.split(".");
  const padded = (frac + "0".repeat(decimals)).slice(0, decimals);
  const raw = BigInt(whole) * BigInt(10) ** BigInt(decimals) + BigInt(padded || "0");
  return raw > 0n ? raw.toString() : null;
}

export async function fetchIntentTokens(blockchain: string): Promise<{
  tokens: IntentToken[];
  confidentialJwtConfigured: boolean;
}> {
  const res = await fetch(`${getApiBaseUrl()}/api/near/intents/tokens?blockchain=${encodeURIComponent(blockchain)}`);
  if (!res.ok) {
    throw new Error(`Token lookup failed (${res.status})`);
  }
  const data = (await res.json()) as { tokens?: IntentToken[]; confidentialJwtConfigured?: boolean };
  const tokens = (data.tokens ?? []).filter((t) =>
    ["USDC", "USDT", "BNB", "WBNB", "ETH", "SOL"].includes(t.symbol.toUpperCase()),
  );
  return {
    tokens: tokens.length > 0 ? tokens : (data.tokens ?? []).slice(0, 8),
    confidentialJwtConfigured: Boolean(data.confidentialJwtConfigured),
  };
}

export async function requestConfidentialQuote(req: ConfidentialQuoteRequest): Promise<ConfidentialQuoteResult> {
  const res = await fetch(`${getApiBaseUrl()}/api/near/intents/quote`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const quote = (data.quote ?? data) as Record<string, unknown>;
  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      error: typeof data.error === "string" ? data.error : typeof data.message === "string" ? data.message : `Quote failed (${res.status})`,
      hint: typeof data.hint === "string" ? data.hint : undefined,
    };
  }
  return {
    ok: true,
    status: res.status,
    depositAddress: typeof quote.depositAddress === "string" ? quote.depositAddress : undefined,
    amountOutFormatted: typeof quote.amountOutFormatted === "string" ? quote.amountOutFormatted : undefined,
    amountInFormatted: typeof quote.amountInFormatted === "string" ? quote.amountInFormatted : undefined,
    timeEstimate: typeof quote.timeEstimate === "number" ? quote.timeEstimate : undefined,
  };
}
