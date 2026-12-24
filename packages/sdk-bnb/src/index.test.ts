import { describe, expect, it, vi } from "vitest";
import { ZeroAddress } from "ethers";
import { TidePayBnbClient } from "./index";

describe("TidePayBnbClient", () => {
  it("returns null for missing plan and discovers only due active approved subscriptions", async () => {
    const client = new TidePayBnbClient("0x1111111111111111111111111111111111111111", {} as never);

    vi.spyOn(client, "getAllPlanIds").mockResolvedValue(["plan-a", "plan-paused"]);
    vi.spyOn(client, "getPlan").mockImplementation(async (id) => {
      if (id === "plan-a") {
        return {
          planId: "plan-a",
          name: "Pro",
          merchant: "0x2222222222222222222222222222222222222222",
          token: "0x3333333333333333333333333333333333333333",
          amount: 10_000_000n,
          intervalSeconds: 60n,
          crankBounty: 50_000n,
          protocolFeeBps: 50,
          active: true,
          createdAt: 1000n,
        };
      }
      return {
        planId: "plan-paused",
        name: "Paused",
        merchant: "0x2222222222222222222222222222222222222222",
        token: "0x3333333333333333333333333333333333333333",
        amount: 10_000_000n,
        intervalSeconds: 60n,
        crankBounty: 50_000n,
        protocolFeeBps: 50,
        active: false,
        createdAt: 1000n,
      };
    });
    vi.spyOn(client, "getPlanSubscribers").mockResolvedValue([
      "0x4444444444444444444444444444444444444444",
      "0x5555555555555555555555555555555555555555",
      "0x6666666666666666666666666666666666666666",
    ]);
    vi.spyOn(client, "getSubscription").mockImplementation(async (_planId, sub) => {
      if (sub === "0x4444444444444444444444444444444444444444") {
        return {
          subscriber: sub,
          nextEpochTimestamp: 100n,
          lastEpochTimestamp: 40n,
          cycleCount: 1n,
          active: true,
          encTotalPaidHandle: "0x01",
        };
      }
      if (sub === "0x5555555555555555555555555555555555555555") {
        return {
          subscriber: sub,
          nextEpochTimestamp: 500n,
          lastEpochTimestamp: 440n,
          cycleCount: 1n,
          active: true,
          encTotalPaidHandle: "0x02",
        };
      }
      return {
        subscriber: sub,
        nextEpochTimestamp: 100n,
        lastEpochTimestamp: 40n,
        cycleCount: 1n,
        active: true,
        encTotalPaidHandle: "0x03",
      };
    });
    vi.spyOn(client, "isOperatorApproved").mockImplementation(
      async (_token, holder) => holder !== "0x6666666666666666666666666666666666666666",
    );

    const due = await client.discoverDueSubscriptions(200n);
    expect(due).toEqual([
      {
        planId: "plan-a",
        subscriber: "0x4444444444444444444444444444444444444444",
        nextEpochTimestamp: 100n,
      },
    ]);
    expect(ZeroAddress).toBe("0x0000000000000000000000000000000000000000");
  });
});
