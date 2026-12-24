import { NextRequest } from "next/server";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { NymRequiredError, forwardBscRpc, parseRpcRequest } from "@/lib/nym-rpc";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};
const IP_LIMIT = 60;
const WINDOW_MS = 60_000;

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { ...CORS, ...extra } });

export const OPTIONS = () => new Response(null, { status: 200, headers: CORS });

export function GET() {
  const nymProxyUrl = process.env.NYM_PROXY_URL?.trim();
  return json({
    network: "bsc-testnet",
    chainId: 97,
    transport: nymProxyUrl ? "nym-mixnet" : "direct",
    nymMixnetConfigured: Boolean(nymProxyUrl),
  });
}

export async function POST(request: NextRequest) {
  const limit = checkRateLimit(`bnb-rpc:${clientIp(request)}`, IP_LIMIT, WINDOW_MS);
  if (!limit.ok) {
    return json({ error: "Too many requests" }, 429, { "Retry-After": String(limit.retryAfterSeconds) });
  }

  const body = await request.json().catch(() => null);
  const parsed = parseRpcRequest(body);
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  try {
    const res = await forwardBscRpc(parsed.value);
    return json(res.data, res.status, { "X-TidePay-Transport": res.transport });
  } catch (err) {
    if (err instanceof NymRequiredError) return json({ error: err.message }, 503);
    return json({ error: "BSC RPC / Nym mixnet unreachable" }, 502);
  }
}
