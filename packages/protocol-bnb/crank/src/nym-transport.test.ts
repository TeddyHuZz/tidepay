import { describe, expect, it } from "vitest";
import http from "node:http";
import { gzipSync } from "node:zlib";
import { createBnbProvider, createMixnetFetchRequest, fetchOverSocks, parseNymProxyUrl } from "./nym-transport";

describe("nym-transport", () => {
  it("never requests a compressed body, since fetchOverSocks does not decompress", async () => {
    const server = http.createServer((req, res) => {
      const body = JSON.stringify({ result: "ok" });
      const gz = String(req.headers["accept-encoding"] ?? "").includes("gzip");
      res.writeHead(200, gz ? { "content-encoding": "gzip" } : {});
      res.end(gz ? gzipSync(body) : body);
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const { port } = server.address() as { port: number };
    const res = await fetchOverSocks(`http://127.0.0.1:${port}/`, new http.Agent(), {
      method: "POST",
      headers: { "accept-encoding": "gzip", "content-type": "application/json" },
      body: new TextEncoder().encode("{}"),
    });
    server.close();
    expect(JSON.parse(Buffer.from(res.body).toString())).toEqual({ result: "ok" });
  });

  it("accepts socks5h/socks5 proxy URLs and rejects invalid protocols", () => {
    expect(parseNymProxyUrl(undefined)).toBeNull();
    expect(parseNymProxyUrl("   ")).toBeNull();
    expect(parseNymProxyUrl("socks5h://127.0.0.1:1080")).toBe("socks5h://127.0.0.1:1080");
    expect(() => parseNymProxyUrl("https://127.0.0.1:1080")).toThrow(/SOCKS/);
    expect(() => parseNymProxyUrl("not-a-url")).toThrow(/Invalid NYM_PROXY_URL/);
  });

  it("enables custom mixnet getUrlFunc only when NYM_PROXY_URL is configured", () => {
    const direct = createMixnetFetchRequest("https://data-seed-prebsc-1-s1.bnbchain.org:8545");
    expect(direct.mixnetEnabled).toBe(false);

    const mixnet = createMixnetFetchRequest(
      "https://data-seed-prebsc-1-s1.bnbchain.org:8545",
      "socks5h://127.0.0.1:1080",
    );
    expect(mixnet.mixnetEnabled).toBe(true);
    expect(typeof mixnet.fetchRequest.getUrlFunc).toBe("function");

    const providerRes = createBnbProvider(
      "https://data-seed-prebsc-1-s1.bnbchain.org:8545",
      "socks5h://127.0.0.1:1080",
    );
    expect(providerRes.mixnetEnabled).toBe(true);
  });
});
