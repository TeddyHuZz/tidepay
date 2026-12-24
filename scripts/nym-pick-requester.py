#!/usr/bin/env python3
"""Print the best active Nym exit-gateway network requester (for NYM_NETWORK_REQUESTER).

Mirrors what nym-socks5-client does at startup: join the skimmed exit-gateway list with the
described-nodes list, keep active ExitGateways whose network requester uses the exit policy,
and rank by performance. Usage: scripts/nym-pick-requester.py [N]  (N = how many to print, default 1)
"""
import json
import sys
import urllib.request

API = "https://validator.nymtech.net/api/v1"


def get(path):
    with urllib.request.urlopen(f"{API}/{path}", timeout=60) as r:
        return json.load(r)["data"] if path.endswith("described") else json.load(r)["nodes"]["data"]


skim = get("unstable/nym-nodes/skimmed/exit-gateways/all")
described = {n["node_id"]: n for n in get("nym-nodes/described")}
ranked = []
for n in skim:
    nr = described.get(n["node_id"], {}).get("description", {}).get("network_requester")
    if n.get("role") == "ExitGateway" and nr and nr.get("uses_exit_policy"):
        ranked.append((float(n["performance"]), nr["address"]))
ranked.sort(reverse=True)
if not ranked:
    sys.exit("no active exit gateway with a network requester found")
for _, addr in ranked[: int(sys.argv[1]) if len(sys.argv) > 1 else 1]:
    print(addr)
