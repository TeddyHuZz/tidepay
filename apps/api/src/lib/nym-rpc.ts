import http from "node:http";
import https from "node:https";
import { SocksProxyAgent } from "socks-proxy-agent";

const DEFAULT_BSC_TESTNET_RPC = "https://data-seed-prebsc-1-s1.bnbchain.org:8545";

const ALLOWED_RPC_METHODS = new Set([
  "eth_chainId",
  "eth_blockNumber",
  "eth_call",
  "eth_getBalance",
  "eth_getCode",
  "eth_getTransactionCount",
  "eth_getTransactionReceipt",
  "eth_getTransactionByHash",
  "eth_estimateGas",
  "eth_gasPrice",
  "eth_sendRawTransaction",
]);

export class NymRequiredError extends Error {
  constructor() {
    super("REQUIRE_NYM=1 but NYM_PROXY_URL is not set; refusing to forward over clearnet");
  }
}

export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id: number | string | null;
  method: string;
  params?: unknown[];
}

export function parseRpcRequest(body: unknown): { ok: true; value: JsonRpcRequest } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  if (b.jsonrpc !== "2.0" || typeof b.method !== "string") {
    return { ok: false, error: "Invalid JSON-RPC 2.0 payload" };
  }
  if (!ALLOWED_RPC_METHODS.has(b.method)) {
    return { ok: false, error: `RPC method '${b.method}' is not allowlisted` };
  }
  const id = b.id === undefined ? 1 : (b.id as number | string | null);
  return {
    ok: true,
    value: {
      jsonrpc: "2.0",
      id,
      method: b.method,
      params: Array.isArray(b.params) ? b.params : [],
    },
  };
}

export async function forwardBscRpc(
  payload: JsonRpcRequest,
  rpcUrl = process.env.BSC_TESTNET_RPC_URL?.trim() || DEFAULT_BSC_TESTNET_RPC,
  nymProxyUrl = process.env.NYM_PROXY_URL?.trim(),
): Promise<{ status: number; data: unknown; transport: "nym-mixnet" | "direct" }> {
  const bodyStr = JSON.stringify(payload);

  if (!nymProxyUrl && process.env.REQUIRE_NYM === "1") {
    throw new NymRequiredError();
  }

  if (!nymProxyUrl) {
    const res = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: bodyStr,
    });
    const data: unknown = await res.json().catch(() => ({}));
    return { status: res.status, data, transport: "direct" };
  }

  const agent = new SocksProxyAgent(nymProxyUrl);
  const url = new URL(rpcUrl);
  const transportMod = url.protocol === "https:" ? https : http;

  return new Promise((resolve, reject) => {
    const req = transportMod.request(
      url,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": String(Buffer.byteLength(bodyStr)),
        },
        agent,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let data: unknown = {};
          try {
            data = JSON.parse(text);
          } catch {
            data = { error: "Invalid upstream JSON" };
          }
          resolve({ status: res.statusCode ?? 502, data, transport: "nym-mixnet" });
        });
      },
    );
    req.on("error", reject);
    req.write(bodyStr);
    req.end();
  });
}
