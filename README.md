# Token Radar — radar-2

[![Token Radar 01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/)
[![Rank](https://make.fun/badge/token-radar-01/arnon788/token-radar-01/rank.svg)](https://make.fun/)
[![Reward](https://make.fun/badge/token-radar-01/arnon788/token-radar-01/reward.svg)](https://make.fun/)

A token launch radar for the make.fun `token-radar-01` competition: it reads a sealed
DefiLlama protocol snapshot, ranks the protocols that record no token by an implied value
for the token they have not launched yet, and gives every ranked protocol a farm plan.
The dashboard is a static page with no network access.

## The model (radar-2)

A protocol is **rankable** when its record shows no token (market cap, CoinGecko id and
symbol all null), its category is not Bridge, Canonical Bridge, Liquid Staking, Liquid
Restaking, Restaked BTC or CEX, its name does not end in a version marker, holds no whole
word `wrapped` / `staked` / `staking`, and does not start with an exchange name (Binance,
Coinbase, Bybit, Kraken, Bitget, OKX, Bitfinex, Gemini).

The board carries every rankable protocol that is **on the watchlist or below the $50M
floor** — 178 rows on this snapshot (40 watchlist + 138 early). Twenty rankable protocols
sit above the floor but off the watchlist (`arcus-perps`, `avant-avusd`, `azverse-perps`,
`bitfi-basis`, `cian-yield-layer`, `circle-gateway`, `defi-saver-asset-management`,
`extended-perps`, `figure-markets-exchange`, `figure-markets-prime`, `ipor-fusion`,
`loopscale-lending`, `mellow-core`, `nado-spot`, `polymarket-international`,
`sentora-curator`, `solv-strategies`, `stellar-defi-hub`, `theo-network-thusd`, `usdcx`).
The snapshot carries no `parentProtocol` field, so their absence from the watchlist cannot
be checked here — they are named in the dashboard's methodology panel instead of guessed
about. The strict rankable pool holds 198 protocols.

Implied value is computed only from the snapshot's own figures, normalised inside the
eligible pool itself:

```
tvl_norm    = (log10(tvl) - log10(pool min TVL)) / (log10(pool max TVL) - log10(pool min TVL))
growth_norm = (clamp(change_7d, -30, +50) + 30) / 80          (change_7d missing: 0)
age_norm    = (log1p(age) - log1p(pool min age)) / (log1p(pool max age) - log1p(pool min age))
              (age missing: the strict pool's median age, 418 days)
score       = 0.50 * tvl_norm + 0.30 * growth_norm + 0.20 * age_norm
implied     = floor(100,000,000 + score * 9,900,000,000)
```

Rows are ranked by score and implied values are forced strictly decreasing down the board,
so no two rows share a value. Each row also carries its score parts, its rank inside its
category, its implied value as a multiple of TVL, and a one-sentence reason for its rank.
"No token on record" is a statement about the record, not a claim that a protocol has no
token. Implied value is a model estimate, not a price and not a promise that a token will
launch.

Live-token protocols are kept apart: the dashboard's Live token tab shows the top 24 by
market cap (market caps of zero or below are left out as bad records), never ranked with
the board.

Each farm plan has six steps derived from the protocol's own record — its category (the
verb), its first chain (the route, with a small test first on multi-chain protocols), its
TVL (capital in six tiers: $250 / $200 / $150 / $100 / $75 / $50), its age (hold in four
tiers: 60 / 45 / 30 / 21 days) and a risk line from its seven-day move, age and chain
count. Every step states its cost and time.

## Run it locally

Requires Node.js 22.18 or later (standard library only, no install step) and a browser
for the screenshots.

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../kit/token-radar-01-kit/input/snapshot.json
```

That writes `out/board.json` (178 rows), `out/data.js` (the dashboard's dataset),
`out/dashboard/`, `out/screenshots/` and `out/dossier.json` (written last, from the
finished dashboard and screenshots). Run it twice and diff the two outputs: they must be
byte-identical — the program uses no clock, no randomness and no unordered traversal.

## Dashboard

`dashboard/index.html` + `app.css` + `app.js` (40,619 bytes total, under the 64 KB
guideline), with `data.js` beside it. No network: no external links, fonts or frameworks,
and no `http://` or `https://` anywhere in the dashboard files.

- Top 10 spotlight and a board-by-category breakdown above the table.
- Sortable table (rank/implied, name, TVL, 7d, age, implied/TVL, score) with a log-scale
  implied-value bar, so the tail stays readable.
- Filters: search, category, chain, TVL band (below $50M / $50M–$500M / $500M and up),
  Pre-token / Live token tabs, 25 rows per page. Filter state lives in the URL hash, so a
  filtered view and an open detail drawer are shareable links.
- Detail drawer per protocol: listed date, score broken into its three parts, the
  one-sentence reason, its category rank, a live-token peer in the same category (largest
  market cap, for scale), the page's own recomputation of the implied value checked
  against `board.json`, and the six-step farm plan.
- Methodology panel: the full formula with the pool's own bounds, the exclusion rules,
  the twenty protocols left off the board, and the missing-data rules.

## Screenshots

In `screenshots/`, all 1440×900 PNG:

1. `1-board.png` (130,515 bytes) — the board: spotlight, category breakdown and the top
   of the ranked table. This is the cover image.
2. `2-detail.png` (223,433 bytes) — the detail drawer for Galaxy Curation (rank 15,
   +11.23% in 7 days, 177 days with no token on record), scrolled to show the farm plan
   in full.
3. `3-filtered.png` (171,613 bytes) — filtered to Risk Curators on Ethereum: 27 rows,
   page 1 of 2.

## Data source

The sealed snapshot `input/snapshot.json` from the competition kit: 758 DefiLlama
protocols (TVL ≥ $5M) as of **2026-11-14** (fetched 2026-11-14T01:18:33.201Z), with a
40-protocol watchlist and a $50,000,000 floor. Nothing outside that file is used: no
live prices, no airdrop rumours, no hand-written list of protocol names.

## Files

- `main.ts` — entry point: read the snapshot, score, write the board and data, copy the
  dashboard and screenshots, write the dossier last.
- `lib/model.ts` — the radar-2 model, the farm plans, the live set and the gate self-check.
- `vendor/makefun-board.ts` — the kit's dossier library, unchanged.
- `dashboard/` — the static dashboard (`index.html`, `app.css`, `app.js`).
- `screenshots/` — the three screenshots above.
- `LICENSE` — MIT.
