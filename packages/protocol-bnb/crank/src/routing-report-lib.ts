export interface Connection {
  phase: "baseline" | "app";
  host: string;
  port: number;
}

export interface Flow {
  name: string;
  route: "mixnet" | "clearnet";
  reason?: string;
  mixMs: number[];
  directMs: number[];
}

export interface ReportData {
  node: string;
  proxy: string;
  rpcHost: string;
  echoService: string;
  mixnetIp: string;
  ipsDiffer: boolean;
  flows: Flow[];
  connections: Connection[];
  bypass: Connection[];
  generatedAt: string;
}

export function median(xs: number[]): number {
  if (xs.length === 0) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

/** App-phase TCP connections to anything other than the local SOCKS client went around the mixnet. */
export function findBypass(conns: Connection[], proxyHost: string, proxyPort: number): Connection[] {
  return conns.filter((c) => c.phase === "app" && !(c.host === proxyHost && c.port === proxyPort));
}

export function nodeSupportsSocketChannel(version: string): boolean {
  const [major, minor] = version.split(".").map(Number);
  return major === 22 ? minor >= 17 : major === 24 ? minor >= 2 : major >= 25;
}

function tally(conns: Connection[]): string {
  const counts = new Map<string, number>();
  for (const c of conns) {
    const k = `${c.host}:${c.port}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts].map(([k, n]) => `| ${k} | ${n} |`).join("\n") || "| (none) | 0 |";
}

export function renderReport(d: ReportData): string {
  const flowRows = d.flows.map((f) => `| ${f.name} | ${f.route} | ${f.reason ?? ""} |`).join("\n");
  const latRows = d.flows
    .filter((f) => f.mixMs.length > 0)
    .map((f) => `| ${f.name} | ${median(f.mixMs)} | ${median(f.directMs)} |`)
    .join("\n");
  const appConns = d.connections.filter((c) => c.phase === "app");
  const pass = d.bypass.length === 0 && d.ipsDiffer;

  return `# Routing Report: tidepay-crank-bnb

Generated ${d.generatedAt} on Node ${d.node}. Result: **${pass ? "PASS" : "FAIL"}**

The flows below run through the crank's real transport (\`createBnbProvider\`), the same code path the keeper uses.

## 1. Outbound flows

| Flow | Route | Reason for clearnet |
|------|-------|---------------------|
${flowRows}

## 2. Source IP seen by an echo service (${d.echoService})

| Path | IP |
|------|----|
| Mixnet | ${d.mixnetIp} |
| Direct | (redacted) |

Result: ${d.ipsDiffer ? "PASS, the IPs differ" : "FAIL, the IPs are identical"}

## 3. Bypass check

Mechanism: \`net.client.socket\` diagnostics channel (Node >= 22.17 / 24.2). Proxy: \`${d.proxy}\`.
Every TCP connection opened in the app phase must go to the local SOCKS client.

| Host:port (app phase) | Connections |
|-----------------------|-------------|
${tally(appConns)}

Result: ${d.bypass.length === 0 ? "PASS, no connection other than the SOCKS client" : `FAIL, direct connections to ${[...new Set(d.bypass.map((c) => `${c.host}:${c.port}`))].join(", ")}`}

Limits: detects new TCP connections only (a reused keep-alive socket is invisible), no UDP, main thread only, and it detects but does not block. This process only sees its own sockets, so the gateway connection made by \`nym-socks5-client\` is not listed.

## 4. Latency (median ms)

| Flow | Mixnet | Direct |
|------|--------|--------|
${latRows}

## What the mixnet hides

- The BSC RPC provider (${d.rpcHost}) sees the Nym exit's address, not the keeper's.
- Local DNS lookups are resolved at the exit (\`socks5h\`).
- The exit node still sees the destination host and the JSON-RPC payload. Gateway operators see timing and volume.
- Signed transactions are public on BSC once mined. The mixnet hides who submitted them, not that they exist.
`;
}
