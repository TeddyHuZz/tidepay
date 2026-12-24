import { describe, expect, it } from "vitest";
import { createBnbProvider, createMixnetFetchRequest, parseNymProxyUrl } from "./nym-transport";

describe("nym-transport", () => {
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
