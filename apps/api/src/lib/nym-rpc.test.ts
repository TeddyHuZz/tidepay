import { afterEach, describe, expect, it, vi } from "vitest";
import { NymRequiredError, forwardBscRpc, parseRpcRequest } from "./nym-rpc";

afterEach(() => vi.unstubAllGlobals());

describe("nym-rpc", () => {
  it("validates JSON-RPC 2.0 allowlisted methods", () => {
    expect(parseRpcRequest({ jsonrpc: "2.0", id: 1, method: "eth_blockNumber", params: [] })).toEqual({
      ok: true,
      value: { jsonrpc: "2.0", id: 1, method: "eth_blockNumber", params: [] },
    });
    expect(parseRpcRequest({ jsonrpc: "2.0", id: 1, method: "debug_traceTransaction" }).ok).toBe(false);
    expect(parseRpcRequest({ method: "eth_blockNumber" }).ok).toBe(false);
  });

  it("fails closed when REQUIRE_NYM=1 and no proxy is configured", async () => {
    vi.stubEnv("REQUIRE_NYM", "1");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      forwardBscRpc({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }, "https://example.org", undefined),
    ).rejects.toBeInstanceOf(NymRequiredError);
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });

  it("forwards directly when NYM_PROXY_URL is unset and reports transport=direct", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: "0x61" }), { status: 200 })),
    );
    const res = await forwardBscRpc(
      { jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] },
      "https://data-seed-prebsc-1-s1.bnbchain.org:8545",
      undefined,
    );
    expect(res).toEqual({
      status: 200,
      data: { jsonrpc: "2.0", id: 1, result: "0x61" },
      transport: "direct",
    });
  });
});
