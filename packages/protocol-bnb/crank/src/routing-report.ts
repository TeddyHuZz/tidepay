import dc from "node:diagnostics_channel";
import * as fs from "node:fs";
import * as path from "node:path";
import * as dotenv from "dotenv";
import { Contract, JsonRpcProvider } from "ethers";
import { SocksProxyAgent } from "socks-proxy-agent";
import { BSC_TESTNET_RPC_URL } from "@tidepay/sdk-bnb";
import { createBnbProvider, fetchOverSocks, parseNymProxyUrl } from "./nym-transport";
import {
  findBypass,
  nodeSupportsSocketChannel,
  renderReport,
  type Connection,
  type Flow,
} from "./routing-report-lib";

dotenv.config({ path: path.resolve(import.meta.dirname, "../../../../.env.local") });
dotenv.config();

const RUNS = Number(process.env.ROUTING_REPORT_RUNS ?? 3);
const ECHOS = ["https://api.ipify.org", "https://checkip.amazonaws.com", "https://icanhazip.com"];
const OUT = process.env.ROUTING_REPORT_OUT ?? path.resolve(import.meta.dirname, "../../../../docs/evidence/nym-routing-report.md");

if (!nodeSupportsSocketChannel(process.versions.node)) {
  console.error(`Node ${process.versions.node} misses sockets on net.client.socket; use 22.17+ or 24.2+.`);
  process.exit(2);
}

const proxyRaw = parseNymProxyUrl(process.env.NYM_PROXY_URL);
if (!proxyRaw) {
  console.error("NYM_PROXY_URL is not set. Start nym-socks5-client and set socks5h://127.0.0.1:1080.");
  process.exit(2);
}
const proxy: string = proxyRaw;
const proxyUrl = new URL(proxy);
const proxyPort = Number(proxyUrl.port || 1080);

const rpcUrl = process.env.BSC_TESTNET_RPC_URL?.trim() || BSC_TESTNET_RPC_URL;
const contract = process.env.TIDEPAY_BNB_CONTRACT_ADDRESS?.trim();

const connections: Connection[] = [];
let phase: Connection["phase"] = "app";
dc.subscribe("net.client.socket", (message: unknown) => {
  const { socket } = message as { socket: import("node:net").Socket };
  const openedIn = phase;
  let host: string | undefined;
  let recorded = false;
  socket.once("lookup", (_e, _a, _f, name) => {
    host = name;
  });
  socket.on("connectionAttempt", (ip: string, port: number) => {
    if (recorded) return;
    recorded = true;
    connections.push({ phase: openedIn, host: host ?? ip, port });
  });
});

const timed = async <T>(fn: () => Promise<T>): Promise<[T, number]> => {
  const t = performance.now();
  const v = await fn();
  return [v, Math.round(performance.now() - t)];
};

const sourceIp = async (fetchFn: () => Promise<string>): Promise<string> => {
  const ip = (await fetchFn()).trim();
  if (!/^(\d{1,3}\.){3}\d{1,3}$|^[0-9a-f]*:[0-9a-f:.]+$/i.test(ip)) throw new Error(`not an IP: ${ip.slice(0, 80)}`);
  return ip;
};

async function main() {
  const { provider: mix, mixnetEnabled } = createBnbProvider(rpcUrl, proxy);
  if (!mixnetEnabled) throw new Error("mixnet transport not enabled");
  const direct = new JsonRpcProvider(rpcUrl, 97, { staticNetwork: true });

  const probes: { name: string; run: (p: JsonRpcProvider) => Promise<unknown> }[] = [
    { name: "eth_chainId", run: (p) => p.send("eth_chainId", []) },
    { name: "eth_blockNumber", run: (p) => p.getBlockNumber() },
  ];
  if (contract) {
    probes.push({
      name: "eth_call TidePayConfidential.getAllPlanIds",
      run: (p) => new Contract(contract, ["function getAllPlanIds() view returns (string[])"], p).getAllPlanIds(),
    });
  }

  const flows: Flow[] = probes.map((p) => ({ name: p.name, route: "mixnet", mixMs: [], directMs: [] }));

  // App phase: every flow goes through the crank's mixnet provider.
  for (let i = 0; i < RUNS; i++) {
    for (const [idx, p] of probes.entries()) {
      const [, ms] = await timed(() => p.run(mix));
      flows[idx].mixMs.push(ms);
    }
  }
  const agent = new SocksProxyAgent(proxy);
  // Use the first echo service that answers on both paths (Nym docs): some are blocked from one side.
  let echo = "";
  let mixnetIp = "";
  let directIp = "";
  for (const candidate of ECHOS) {
    try {
      phase = "app";
      mixnetIp = await sourceIp(async () => {
        const res = await fetchOverSocks(candidate, agent, { method: "GET", headers: {} });
        return Buffer.from(res.body).toString("utf8");
      });
      phase = "baseline";
      directIp = await sourceIp(async () => (await fetch(candidate, { signal: AbortSignal.timeout(15_000) })).text());
      echo = candidate;
      break;
    } catch (err) {
      console.error(`echo ${candidate} unusable: ${err instanceof Error ? err.message : err}`);
    }
  }
  phase = "app";
  if (!echo) throw new Error("no echo service answered on both the mixnet and the direct path");

  // Baseline phase: direct requests are expected and excluded from the bypass check.
  phase = "baseline";
  for (let i = 0; i < RUNS; i++) {
    for (const [idx, p] of probes.entries()) {
      const [, ms] = await timed(() => p.run(direct));
      flows[idx].directMs.push(ms);
    }
  }
  phase = "app";

  const bypass = findBypass(connections, proxyUrl.hostname, proxyPort);
  const report = renderReport({
    node: process.versions.node,
    proxy: `${proxyUrl.protocol}//${proxyUrl.hostname}:${proxyPort}`,
    rpcHost: new URL(rpcUrl).hostname,
    echoService: echo,
    mixnetIp,
    ipsDiffer: mixnetIp !== directIp,
    flows,
    connections,
    bypass,
    generatedAt: new Date().toISOString(),
  });

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, report);
  console.log(report);
  console.log(`Wrote ${OUT}`);
  process.exit(bypass.length === 0 && mixnetIp !== directIp ? 0 : 1);
}

main().catch((err) => {
  console.error("routing-report failed:", err instanceof Error ? err.message : err);
  if (err instanceof Error && err.cause) console.error("cause:", err.cause);
  process.exit(1);
});
