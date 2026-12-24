import { describe, expect, it } from "vitest";
import { findBypass, median, nodeSupportsSocketChannel, renderReport, type Connection } from "./routing-report-lib";

const conns: Connection[] = [
  { phase: "app", host: "127.0.0.1", port: 1080 },
  { phase: "baseline", host: "data-seed-prebsc-1-s1.bnbchain.org", port: 8545 },
  { phase: "app", host: "bsc-dataseed.bnbchain.org", port: 443 },
];

describe("routing-report-lib", () => {
  it("flags only app-phase connections that skip the SOCKS client", () => {
    expect(findBypass(conns, "127.0.0.1", 1080)).toEqual([conns[2]]);
    expect(findBypass(conns.slice(0, 2), "127.0.0.1", 1080)).toEqual([]);
  });

  it("computes medians", () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([1, 3])).toBe(2);
    expect(median([])).toBeNaN();
  });

  it("gates on Node versions that publish every socket", () => {
    expect(nodeSupportsSocketChannel("22.16.0")).toBe(false);
    expect(nodeSupportsSocketChannel("22.17.0")).toBe(true);
    expect(nodeSupportsSocketChannel("24.2.0")).toBe(true);
    expect(nodeSupportsSocketChannel("26.10.0")).toBe(true);
  });

  it("renders PASS only when IPs differ and nothing bypassed, and never prints the direct IP", () => {
    const base = {
      node: "24.2.0",
      proxy: "socks5h://127.0.0.1:1080",
      rpcHost: "rpc.example",
      echoService: "https://api.ipify.org",
      mixnetIp: "198.51.100.24",
      ipsDiffer: true,
      flows: [{ name: "eth_blockNumber", route: "mixnet" as const, mixMs: [600, 700, 650], directMs: [100, 110, 90] }],
      connections: conns.slice(0, 2),
      bypass: [],
      generatedAt: "2026-12-24T00:00:00Z",
    };
    const pass = renderReport(base);
    expect(pass).toContain("Result: **PASS**");
    expect(pass).toContain("| eth_blockNumber | 650 | 100 |");
    expect(pass).toContain("| Direct | (redacted) |");

    const fail = renderReport({ ...base, bypass: [conns[2]], connections: conns });
    expect(fail).toContain("Result: **FAIL**");
    expect(fail).toContain("bsc-dataseed.bnbchain.org:443");
  });
});
