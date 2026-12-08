# Gidiup

**Paper is not cash.**

Paste a Solana wallet. See what you could really sell it for.

**Live:** https://gidiup.vercel.app

![Gidiup on a phone: paper value next to cash-out value](docs/phone-result.jpg)

## The problem

A wallet screen shows one big number. But selling moves the price, and some tokens are copies that nobody will buy.

One public sample wallet (checked 2 Dec 2026) shows **$188M on paper**. You could sell about **$2.3M**. $185M of it sits in one token that CoinGecko has no ID for, and the holding is bigger than that token's whole pool. Gidiup counts it as $0.

## What it does

- **Paper next to cash.** The number your screen shows, and an estimate of what you could actually get.
- **A verdict for each token.** Fine, Check or Risky, with the reason in one plain sentence.
- **Honest about what it cannot verify.** No price, no pool or no ID means $0, and we say so. That does not prove a token is fake.
- **Naira view.** The cash-out figure also shows in Nigerian Naira.
- **Alerts when you come back.** Check the same wallet later and the page tells you if cash-out moved 10% or more, or if a token got riskier. It remembers in your browser only. No account.
- **Exit map.** Every big holding is a circle with its logo. The green part is what you could sell. Tap one to see why.
- **Why it is risky.** Can someone freeze it? Can more be created? Do 10 wallets hold most of it?
- **Check before you buy.** Paste a token and an amount. See what that bag would sell for.
- **A report card for each token.** Warnings at a glance: who can freeze or print it, who holds it, how old its pools are, and buys against sells in the last 24 hours. A pool under 14 days old, or sells over 1.5 times buys (20 trades or more), counts as a warning. Those cutoffs are ours.
- **Ask your wallet.** A chat button answers questions about the result in plain words. It uses an AI model (`openai/gpt-oss-20b` on Groq), which can be wrong. It turns down buy, sell or hold questions. **Try selling it** opens an exit slider: drag how much you sell and see the screen number, the cash you would get and the gap, worked out in your browser from the same pool estimate. Your question and token list are sent to Groq.
- **Phantom shortcut.** If Phantom is installed, one tap fills in your address. Nothing is signed.
- **A glass you can move.** Drag it over the sample number to see paper turn into cash.
- **Read-only.** Nothing to sign, ever. Connecting Phantom is optional.

![The exit slider: screen value, cash you would get and the gap](docs/exit-slider.png)

![The exit map with token logos](docs/exit-map.png)

![Token report card: warnings, pool age and 24 hour buys against sells](docs/token-check.png)

## How the estimate works

Selling a lot of a small token pushes its price down while you sell. For each token we size that drop from the pool:

```
proceeds = (P/2) x S / (P/2 + S)
price drop = S / (P/2 + S)
```

`P` is the pool's value in USD and `S` is the value of your holding. It is a constant-product estimate, so real trades differ.

Labels are ours, not CoinGecko's: **Fine** under a 2% drop, **Check** from 2% to 10% (or a 30% move in 24h), **Risky** over 10%.

## Data

**Data by [CoinGecko API](https://www.coingecko.com/en/api).** Wallet balances, prices and pool depth come from CoinGecko's on-chain endpoints, called from the server so the key never reaches the browser.

When CoinGecko is busy or unreachable, Gidiup falls back to free sources and says so on the result:

- balances from a public Solana RPC
- prices and pool depth from [DexScreener](https://dexscreener.com)
- the Naira rate from open.er-api.com

CoinGecko tells us which tokens are verified. The fallback has no such list, so it uses a rule we made up: a token counts when its best pool holds at least $50,000 and is at least 14 days old. The same wallet can show different numbers depending on which source answered.

## How CoinGecko API is used

CoinGecko is the main source. The server calls these endpoints:

| Endpoint | What Gidiup does with it |
|---|---|
| `/onchain/wallets/{address}/balances?networks=solana` | reads the holdings, their value, price moves, pool depth and whether CoinGecko knows each token |
| `/onchain/networks/solana/tokens/multi/{addresses}` | token logos for the exit map |
| `/onchain/networks/solana/tokens/{address}/info` | freeze and mint authority, honeypot flag and top 10 holder share |
| `/onchain/networks/solana/tokens/{address}` | pool depth for the check before you buy |
| `/onchain/networks/solana/tokens/{address}/pools` | pool age and 24 hour buys and sells |
| `/simple/price?ids=tether&vs_currencies=ngn` | turns the cash-out figure into Naira |

Without this data there is no estimate and no verdict.

## How Solana is used

You paste a Solana wallet address. Gidiup reads that wallet's on-chain holdings and the depth of each token's Solana pool. When CoinGecko is unreachable it reads balances straight from a public Solana RPC. Token checks read each Solana mint: freeze authority, mint authority and holder spread. Phantom can share your public address. Gidiup never asks for a signature.

## Limits

- It is an estimate, not financial advice. "Fine" means no warning signs in this data. It never means safe.
- The cutoffs (2%, 10%, 30%, $50K, 14 days) are rules of thumb, not facts.
- With CoinGecko it reads up to 300 holdings. The fallback prices up to 150.
- The per-IP rate limit and the cache live in server memory, so they reset when the function restarts.
- Token logos come from CoinGecko and are not all vetted. A copy token can wear a famous logo.
- Safety facts and the check before you buy need CoinGecko. They have no fallback.
- Alerts only appear when you open the page and check again. There is no email or push yet.

## Run it

Needs Node 20 or newer. No install step, no dependencies.

```
npm test                         # 45 tests, no network
set COINGECKO_API_KEY=your-key   # optional, the fallback works without it
set GROQ_API_KEY=your-key        # optional, only the chat needs it
npm run dev                      # http://127.0.0.1:5173
```

`web/` is a static site plus three serverless functions (`web/api/check.mjs`, `web/api/token.mjs` and `web/api/chat.mjs`). To deploy on Vercel, publish the `web` folder and set `COINGECKO_API_KEY` as an environment variable, plus `GROQ_API_KEY` for the chat. Never commit a key.

## Layout

```
web/api/check.mjs     wallet address in, cash-out estimate out
web/api/token.mjs     token address in, safety facts and sell estimate out
web/lib/token.mjs     plain words for the safety facts
web/viz.js            the exit map
web/lib/cashout.mjs   scoring, pure functions
web/lib/freedata.mjs  free fallback data (RPC and DexScreener)
web/app.js            page logic, including the since-last-check alerts
web/hero.js           the glass
core/                 tests
```

## Built for

The CoinGecko x Superteam **Long Tail** hackathon, December 2026.

## Licence

MIT. See [LICENSE](LICENSE).
