# NEAR Confidential Intents: live dry-run quotes

Captured 2026-12-24 13:29 UTC against `https://1click.chaindefuser.com/v0/quote` with a partner JWT (not included).
Route: 10 USDC on BNB Chain (`nep141:bnb-0x8ac7...omdep.near`) -> NEAR USDC, recipient `alice.near`, `dry: true`.
Refund address is a placeholder. The API echoes the accepted `confidentiality` value in `quoteRequest`.

## public

- amountIn: 10.0 (BSC USDC)
- amountOut: 9.997651 NEAR USDC
- timeEstimate: 35s
- echoed `confidentiality`: `public`

## basic

- amountIn: 10.0 (BSC USDC)
- amountOut: 9.997651 NEAR USDC
- timeEstimate: 35s
- echoed `confidentiality`: `basic`

## advanced

- amountIn: 10.0 (BSC USDC)
- amountOut: 9.997651 NEAR USDC
- timeEstimate: 35s
- echoed `confidentiality`: `advanced`

## Scope

Per the 1Click docs, foreign-to-foreign `confidentiality` moves swap settlement to the NEAR private shard. The origin-chain deposit and the NEAR payout remain public transactions. 1Click settles on NEAR mainnet, so `.testnet` recipients are rejected by TidePay's API with a clear error.
