# Gidiup

**Paper is not cash.** See what your Solana wallet could really sell for.

**Try it:** https://gidiup.vercel.app · Data by [CoinGecko API](https://www.coingecko.com/en/api) · No sign in, nothing to sign

![The exit slider: screen value, cash you would get and the gap](docs/exit-slider.png)

## The problem

A wallet screen shows one big number. But selling moves the price, and some tokens have nobody to buy them. People plan with money that is not there.

One public sample wallet (checked 8 Dec 2026) shows **about $27M on paper**. You could sell about **$12M**. Every counted token has a price and a pool. The gap is what selling that much would do to the price (estimate).

## Try it in 30 seconds

1. Open https://gidiup.vercel.app
2. Press **Try a sample wallet** (a public wallet, `AVPKzX2QZ8E23SWR728yhMTnnqr9UjAZdgemfaE3qHg5`).
3. Open **Exit map** and tap a token.
4. Tap the knight, then **Try selling it**, and drag the slider.

Numbers move with the market, so yours will differ.

## What you get

| You want to know | Gidiup shows |
|---|---|
| What is my wallet really worth? | Paper value next to estimated cash, also in Naira |
| Which tokens are the problem? | **Fine**, **Check** or **Risky** for each, with the reason in one line |
| Where is the money stuck? | The exit map: the green part of each circle is what you could sell |
| What if I sell some? | The exit slider: screen value, cash you would get and the gap |
| Should I look closer before buying? | A token report: freeze and mint power, holder spread, pool age, buys against sells |
| Would the market agree? | A live Jupiter check on your 5 biggest tokens under the total, and a quote on each token card |
| Can I check without leaving a page? | A browser extension: highlight an address, right click, read the answer |
| Can I show this to a friend? | **See my receipt** shows an exit receipt you can preview, download or share, with no wallet address |
| What does this mean? | A chat that answers in plain words and turns down buy, sell or hold questions |
| Did anything change? | A note on your next visit if cash out moved 10% or more, or a token got riskier |

![Gidiup on a phone: paper value next to cash-out value](docs/phone-result.jpg)

![The exit map with token logos](docs/exit-map.png)

![Token report card: warnings, pool age and 24 hour buys against sells](docs/token-check.png)

The chat uses an AI model (`openai/gpt-oss-20b` on Groq), which can be wrong. Your question and token list are sent to Groq. The Phantom shortcut only reads your public address. The Jupiter quote is asked from your browser and sends the token address and the amount, never your wallet.

## Browser extension

It is not in the Chrome Web Store. To try it:

1. Download or clone this repo.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Press **Load unpacked** and pick the `extension` folder.
4. Highlight a Solana token or wallet address on any page, right click and choose **Check with Gidiup**.

It asks the live Gidiup API, holds no key and reads only the text you highlight.

## How the estimate works

Selling a lot of a small token pushes its price down while you sell. For each token we size that drop from the pool:

```
proceeds = (P/2) x S / (P/2 + S)
price drop = S / (P/2 + S)
```

`P` is the pool's value in USD and `S` is the value of your holding. It is a constant-product estimate for selling everything at once on Solana, so real trades differ. Splitting a sale or using an exchange could get more.

Spot check, 8 Dec 2026: for 9 tokens in the sample wallet ($17.9M on screen), Gidiup estimated $7.5M and Jupiter sell quotes added up to $6.8M. Single tokens differed a lot in both directions.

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

If CoinGecko is unavailable, the backup above keeps the wallet check running, with different and less complete numbers. The token report has no backup.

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

## Security

- Read only. Gidiup never asks for a signature, seed phrase or private key.
- API keys stay in server environment variables.
- All outside text is written as text, never as HTML, under a strict Content Security Policy.
- Addresses are checked before they are used in any request.
- The chat takes JSON only, rebuilds the wallet from known fields and gives the model no tools.
- Known gap: rate limits live in server memory, so a determined visitor could use up the free API quota.

Found a problem? Please open an issue without any private details.

## Run it

Needs Node 20 or newer. No install step, no dependencies.

```
git clone https://github.com/xi-kki/gidiup.git
cd gidiup
npm test                         # 78 tests, no network
set COINGECKO_API_KEY=your-key   # add it to match the live numbers
set GROQ_API_KEY=your-key        # optional, only the chat needs it
npm run dev                      # http://127.0.0.1:5173
```

On macOS or Linux use `export` instead of `set`.

**Judges:** without a CoinGecko key the wallet check uses the backup sources, so the sample wallet shows a lower cash number than the live site, and the token report is off. Add a key, or use the live site.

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
web/api/chat.mjs      question in, short plain answer out
web/chat.js           the chat window and the exit slider
web/hero.js           the glass
web/quote.js          the Jupiter quote
web/share.js          the picture to share
extension/            the browser extension
core/                 tests
```

## Built for

The CoinGecko x Superteam **Long Tail** hackathon, December 2026. Built during the hackathon (first commit 7 December 2026).

## Licence

MIT. See [LICENSE](LICENSE).
