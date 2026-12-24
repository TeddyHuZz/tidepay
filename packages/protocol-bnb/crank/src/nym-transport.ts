import http from "node:http";
import https from "node:https";
import { FetchRequest, JsonRpcProvider } from "ethers";
import { SocksProxyAgent } from "socks-proxy-agent";

const ALLOWED_SCHEMES = new Set(["socks5:", "socks5h:", "socks4:", "socks4a:"]);

export function parseNymProxyUrl(raw?: string): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Invalid NYM_PROXY_URL: ${trimmed}`);
  }
  if (!ALLOWED_SCHEMES.has(parsed.protocol)) {
    throw new Error(`NYM_PROXY_URL must use a SOCKS protocol (e.g. socks5h://127.0.0.1:1080), got ${parsed.protocol}`);
  }
  return trimmed;
}

export async function fetchOverSocks(
  targetUrl: string,
  agent: http.Agent,
  init: { method: string; headers: Record<string, string>; body?: Uint8Array },
): Promise<{ statusCode: number; statusMessage: string; headers: Record<string, string>; body: Uint8Array }> {
  const url = new URL(targetUrl);
  const transport = url.protocol === "https:" ? https : http;
  // We don't decompress, so never ask for a compressed body (ethers sends accept-encoding: gzip).
  const headers = Object.fromEntries(Object.entries(init.headers).filter(([k]) => k.toLowerCase() !== "accept-encoding"));

  return new Promise((resolve, reject) => {
    const req = transport.request(
      url,
      {
        method: init.method,
        headers,
        agent,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () => {
          const headers: Record<string, string> = {};
          for (const [k, v] of Object.entries(res.headers)) {
            if (typeof v === "string") headers[k] = v;
            else if (Array.isArray(v)) headers[k] = v.join(", ");
          }
          resolve({
            statusCode: res.statusCode ?? 502,
            statusMessage: res.statusMessage ?? "",
            headers,
            body: new Uint8Array(Buffer.concat(chunks)),
          });
        });
      },
    );
    req.on("error", reject);
    if (init.body) req.write(Buffer.from(init.body));
    req.end();
  });
}

export function createMixnetFetchRequest(
  rpcUrl: string,
  nymProxyUrl?: string,
  onRouted?: (count: number) => void,
): { fetchRequest: FetchRequest; mixnetEnabled: boolean } {
  const proxy = parseNymProxyUrl(nymProxyUrl);
  const fetchRequest = new FetchRequest(rpcUrl);
  if (!proxy) {
    return { fetchRequest, mixnetEnabled: false };
  }

  const agent = new SocksProxyAgent(proxy);
  let routedCount = 0;

  fetchRequest.getUrlFunc = async (req) => {
    const res = await fetchOverSocks(req.url, agent, {
      method: req.method,
      headers: req.headers,
      body: req.body ?? undefined,
    });
    routedCount += 1;
    onRouted?.(routedCount);
    return {
      statusCode: res.statusCode,
      statusMessage: res.statusMessage,
      headers: res.headers,
      body: res.body,
    };
  };

  return { fetchRequest, mixnetEnabled: true };
}

export function createBnbProvider(rpcUrl: string, nymProxyUrl?: string): {
  provider: JsonRpcProvider;
  mixnetEnabled: boolean;
} {
  const { fetchRequest, mixnetEnabled } = createMixnetFetchRequest(rpcUrl, nymProxyUrl, (count) => {
    if (count === 1 || count % 25 === 0) {
      console.log(`[BNB-CRANK] Nym mixnet routed RPC calls: ${count}`);
    }
  });
  return {
    provider: new JsonRpcProvider(fetchRequest),
    mixnetEnabled,
  };
}
