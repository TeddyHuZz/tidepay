import { afterEach, describe, expect, it, vi } from "vitest";
import { decimalToSmallestUnits, fetchIntentTokens, requestConfidentialQuote } from "./intents-client";

afterEach(() => vi.unstubAllGlobals());

describe("decimalToSmallestUnits", () => {
  it("converts decimal strings to integer smallest units", () => {
    expect(decimalToSmallestUnits("10.5", 6)).toBe("10500000");
    expect(decimalToSmallestUnits("1", 18)).toBe("1000000000000000000");
    expect(decimalToSmallestUnits("0", 6)).toBeNull();
    expect(decimalToSmallestUnits("abc", 6)).toBeNull();
  });
});

describe("intents-client", () => {
  it("fetches and filters BSC tokens", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            tokens: [
              { assetId: "nep141:bsc-usdc.omft.near", blockchain: "bsc", symbol: "USDC", decimals: 18 },
              { assetId: "nep141:bsc-random.omft.near", blockchain: "bsc", symbol: "RND", decimals: 18 },
            ],
            confidentialJwtConfigured: true,
          }),
          { status: 200 },
        ),
      ),
    );
    const res = await fetchIntentTokens("bsc");
    expect(res.confidentialJwtConfigured).toBe(true);
    expect(res.tokens).toHaveLength(1);
    expect(res.tokens[0].symbol).toBe("USDC");
  });

  it("posts confidential quote and surfaces JWT hint on 401", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: "Confidential Intents requires a 1Click partner JWT",
            hint: "Request a JWT at https://partners.near-intents.org",
          }),
          { status: 401 },
        ),
      ),
    );
    const res = await requestConfidentialQuote({
      originAsset: "nep141:bsc-usdc.omft.near",
      amount: "10000000000000000000",
      refundTo: "0x1234567890abcdef1234567890abcdef12345678",
      recipient: "alice.testnet",
      confidentiality: "basic",
      dry: true,
    });
    expect(res.ok).toBe(false);
    expect(res.status).toBe(401);
    expect(res.hint).toContain("partners.near-intents.org");
  });
});
