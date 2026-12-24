import { afterEach, describe, expect, it, vi } from "vitest";
import { NEAR_USDC_ASSET, getStatus, getTokens, parseQuoteInput, requestQuote } from "./near-intents";

const valid = {
  originAsset: "nep141:sol-5ce3bf3a31af18be40ba30f721101b4341690186.omft.near",
  amount: "10000000",
  refundTo: "13QkxhNMrTPxoCkRdYdJ65tFuwXPhL5gLS2Z5Nr6gjRK",
  recipient: "alice.near",
};

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.ONECLICK_JWT;
});

describe("parseQuoteInput", () => {
  it("accepts a valid body with default public confidentiality", () => {
    expect(parseQuoteInput(valid)).toMatchObject({
      ok: true,
      value: {
        amount: "10000000",
        dry: false,
        confidentiality: "public",
        depositType: "ORIGIN_CHAIN",
        destinationAsset: NEAR_USDC_ASSET,
      },
    });
  });

  it("accepts confidential basic/advanced tiers and BNB EVM destination", () => {
    const res = parseQuoteInput({
      ...valid,
      originAsset: "nep141:bsc-0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d.omft.near",
      destinationAsset: "nep141:bsc-0x55d398326f99059ff775485246999027b3197955.omft.near",
      recipient: "0x1234567890abcdef1234567890abcdef12345678",
      confidentiality: "basic",
      depositType: "CONFIDENTIAL_INTENTS",
    });
    expect(res).toMatchObject({
      ok: true,
      value: {
        confidentiality: "basic",
        depositType: "CONFIDENTIAL_INTENTS",
      },
    });
  });

  it.each([
    ["bad asset", { originAsset: "sol:usdc" }],
    ["bad destinationAsset", { destinationAsset: "bsc:usdc" }],
    ["zero amount", { amount: "0" }],
    ["decimal amount", { amount: "1.5" }],
    ["number amount", { amount: 5 }],
    ["missing refundTo", { refundTo: " " }],
    ["bad recipient", { recipient: "Not A Account!" }],
    ["testnet recipient (1Click is mainnet only)", { recipient: "alice.testnet" }],
    ["bad confidentiality", { confidentiality: "ultra" }],
    ["bad depositType", { depositType: "PRIVATE" }],
  ])("rejects %s", (_n, patch) => {
    expect(parseQuoteInput({ ...valid, ...patch }).ok).toBe(false);
  });
});

describe("1Click calls", () => {
  it("sends a quote targeting NEAR USDC with a 10 minute deadline", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ depositAddress: "abc" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await requestQuote({ ...valid }, Date.UTC(2026, 10, 3));
    expect(res).toEqual({ status: 200, data: { depositAddress: "abc" } });

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("https://1click.chaindefuser.com/v0/quote");
    const sent = JSON.parse(init.body);
    expect(sent).toMatchObject({
      destinationAsset: NEAR_USDC_ASSET,
      recipient: "alice.near",
      recipientType: "DESTINATION_CHAIN",
      dry: false,
    });
    expect(sent.confidentiality).toBeUndefined();
    expect(sent.deadline).toBe("2026-11-03T00:10:00.000Z");
  });

  it("includes confidentiality and auth headers when JWT is set", async () => {
    process.env.ONECLICK_JWT = "jwt-token-123";
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ depositAddress: "priv" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await requestQuote({ ...valid, confidentiality: "basic" }, Date.UTC(2026, 10, 3));
    expect(res).toEqual({ status: 200, data: { depositAddress: "priv" } });

    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers).toMatchObject({
      Authorization: "Bearer jwt-token-123",
      "X-API-Key": "jwt-token-123",
    });
    expect(JSON.parse(init.body)).toMatchObject({ confidentiality: "basic" });
  });

  it("returns actionable JWT hint when confidential quote fails with 401 and no JWT is configured", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: "Unauthorized" }), { status: 401 })));

    const res = await requestQuote({ ...valid, confidentiality: "advanced" });
    expect(res.status).toBe(401);
    expect(res.data).toMatchObject({
      error: "Confidential Intents requires a 1Click partner JWT",
      hint: expect.stringContaining("partners.near-intents.org"),
    });
  });

  it("filters tokens by blockchain via getTokens", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify([
            { assetId: "nep141:bsc-usdc.omft.near", blockchain: "bsc", symbol: "USDC", decimals: 18 },
            { assetId: "nep141:sol-usdc.omft.near", blockchain: "sol", symbol: "USDC", decimals: 6 },
          ]),
          { status: 200 },
        ),
      ),
    );

    const res = await getTokens("bsc");
    expect(res.status).toBe(200);
    expect(res.data).toMatchObject({
      tokens: [{ assetId: "nep141:bsc-usdc.omft.near", blockchain: "bsc", symbol: "USDC", decimals: 18 }],
      confidentialJwtConfigured: false,
    });
  });

  it("passes upstream error status through", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: "bad" }), { status: 400 })));
    expect(await getStatus("addr")).toEqual({ status: 400, data: { message: "bad" } });
  });
});
