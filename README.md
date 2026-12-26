# SlipBell

A foreground tab that watches the net change in a public USDC or USDT balance. The app is free and runs in the browser. It has no wallet connection, sign-in or tracking script.

**[Try the three-step demo](https://cholab.kr/slipbell/en/#demo)** · [Open the app](https://cholab.kr/slipbell/en/) · [한국어 체험](https://cholab.kr/slipbell/#demo) · [한국어 안내](README.ko.md)

The demo starts at 12 USDC. A new 5 USDC first changes the latest balance to 17 while the finalized balance is still 12. When both reach 17, the example reaches its target. No remote balance calls or payments occur in the demo.

## Watch a balance

1. Pick native USDC on Base, native USDC on Ethereum or USDT on Ethereum mainnet.
2. Enter only a public receiving address. If you like, set an expected increase to six decimal places.
3. Press **Start watching**. Keep the tab visible. The watch stops after an hour. Stop and clear removes the address and observed changes from the UI.

The baseline waits for the latest and finalized values to agree. Each subsequent change is compared with a second source. The tool also compares at intervals and checks the reported network and head height. Unavailable or conflicting responses put the result on hold. Decimal calculations use integer micro-units.

| Network | Read endpoints | Refresh while visible |
| --- | --- | --- |
| Base | PublicNode and the Base public endpoint | about 15 seconds |
| Ethereum | PublicNode and NodeFlare | about 30 seconds |

## Limits and privacy

A net balance can reflect multiple credits, withdrawals or offsetting transfers. A target reached cannot prove an invoice, identify a payer or establish delivery. Updates between polls can be missed. Finality is reported by public providers, which may lag, disagree or rate limit. Treat this as a personal display. Verify specific transactions independently before acting. For a single public Base USDC transaction, [BaseSlip](https://cholab.kr/baseslip/en/) can compare its transfer logs.

The browser sends a public address and the selected public token contract to the listed RPC providers. They can see the connecting IP. The address and target never enter the page URL. There is no storage of watches, account, analytics script, background service or API key. The browser asks for no notification permission. Please never enter a recovery phrase, secret key or signature.

The small reader uses `eth_chainId`, `eth_blockNumber` and ERC-20 `balanceOf` through `eth_call`. You can review the [asset allowlist](reader.js), [Circle's contract list](https://developers.circle.com/stablecoins/usdc-contract-addresses) and [Tether's supported protocols](https://tether.to/en/supported-protocols/).

## Local use

From a clean copy of this repository, run a local static server with Python 3.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [the local demo](http://127.0.0.1:8000/en/#demo). No install or build step is required. The automated tests run on Node 20+ with no third-party dependencies or network calls.

```sh
node --test test/*.test.mjs
```

## Offline data tools

For a separate, offline task such as comparing two balance exports and listing changed rows, you can [request a custom tool](https://cholab.kr/make/en/) · [한국어 신청](https://cholab.kr/make/). Use fictitious examples, with no real wallet or account information. The first three eligible builds across BaseSlip are free, one per person. See the page for availability. No wallet, rating or payment required for a free build.

## Project

SlipBell is part of the BaseSlip open-source project, developed with AI assistance. [Feedback and feature ideas](https://github.com/choterry77777-ux/slipbell/issues) are welcome. Use synthetic examples in public issues. Keep private logs and wallet details out of reports.

[Optional project support](https://cholab.kr/baseslip/en/#support) is separate from using the app. We never ask for private keys or wallet signatures.

[MIT License](LICENSE)
