import { NextRequest } from "next/server";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { getTokens } from "@/lib/near-intents";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};
const IP_LIMIT = 30;
const WINDOW_MS = 60_000;

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { ...CORS, ...extra } });

export const OPTIONS = () => new Response(null, { status: 200, headers: CORS });

export async function GET(request: NextRequest) {
  const limit = checkRateLimit(`near-tokens:${clientIp(request)}`, IP_LIMIT, WINDOW_MS);
  if (!limit.ok) {
    return json({ error: "Too many requests" }, 429, { "Retry-After": String(limit.retryAfterSeconds) });
  }

  const blockchain = request.nextUrl.searchParams.get("blockchain") ?? undefined;
  try {
    const { status, data } = await getTokens(blockchain);
    return json(data, status, status === 200 ? { "Cache-Control": "public, max-age=120" } : {});
  } catch {
    return json({ error: "1Click API unreachable" }, 502);
  }
}
