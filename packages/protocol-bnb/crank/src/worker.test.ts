import { describe, expect, it, vi } from "vitest";
import type { TidePayBnbClient } from "@tidepay/sdk-bnb";
import { BnbCrankWorker } from "./worker";

describe("BnbCrankWorker", () => {
  it("settles due subscriptions and prevents concurrent duplicate submissions", async () => {
    let resolveTx!: (value: { txSignature: string; planId: string; subscriber: string }) => void;
    const processEpoch = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveTx = resolve;
        }),
    );
    const discoverDueSubscriptions = vi.fn().mockResolvedValue([
      { planId: "pro-60s", subscriber: "0x4444444444444444444444444444444444444444", nextEpochTimestamp: 100n },
    ]);

    const worker = new BnbCrankWorker(
      { discoverDueSubscriptions, processEpoch } as unknown as TidePayBnbClient,
      15_000,
      2,
    );

    const p1 = worker.pollOnce(200n);
    const p2 = worker.pollOnce(200n);
    await new Promise((r) => setTimeout(r, 10));
    resolveTx({
      txSignature: "0xabc",
      planId: "pro-60s",
      subscriber: "0x4444444444444444444444444444444444444444",
    });

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1 + r2).toBe(1);
    expect(processEpoch).toHaveBeenCalledTimes(1);
  });

  it("retries failed settlement before succeeding", async () => {
    const processEpoch = vi
      .fn()
      .mockRejectedValueOnce(new Error("429 rate limited"))
      .mockResolvedValueOnce({
        txSignature: "0xdef",
        planId: "pro-60s",
        subscriber: "0x4444444444444444444444444444444444444444",
      });
    const discoverDueSubscriptions = vi.fn().mockResolvedValue([
      { planId: "pro-60s", subscriber: "0x4444444444444444444444444444444444444444", nextEpochTimestamp: 100n },
    ]);

    const worker = new BnbCrankWorker(
      { discoverDueSubscriptions, processEpoch } as unknown as TidePayBnbClient,
      15_000,
      3,
    );

    const settled = await worker.pollOnce(200n);
    expect(settled).toBe(1);
    expect(processEpoch).toHaveBeenCalledTimes(2);
  });
});
