# Token Launch Radar

**Bounty:** [Build the best token launch radar](https://make.fun/bounty/token-radar-01) — $1,325, 10 places paid (1st $1,000). Ends Mon, Dec 14, 2026, 10:00 AM UTC. Account: @bene-win.

A web dashboard ranking 120 DeFi protocols that have no token — and are not a
wrapped or staked product of a tokenized protocol — by what a token launch
would be worth. Each row shows the board, and clicking a row opens a detail
view with a 4-step farm plan, risks, and comparable tokenized protocols.
Filters cover category, chain, points programs, and search.

## Run it

Requires Node.js 22.18+ (tested on Node v24.22.1). No install step, no network.

```bash
node main.ts          # regenerates output/board.json, output/dossier.json, dashboard/data.js
```

Then open `dashboard/index.html` in a browser (or serve the folder:
`python3 -m http.server -d dashboard`). The page renders with no network —
no fonts, scripts, or images are loaded from outside.

## Files

| Path | What it is |
|---|---|
| `main.ts` | The program. Reads `data/protocols.json`, scores and ranks the watchlist, writes the outputs. |
| `data/protocols.json` | The 120-row watchlist (name, category, chains, TVL, fees, users, age, points program, note). |
| `output/board.json` | The full ranked board: 120 rows, each with implied value and farm plan. |
| `output/dossier.json` | Methodology, totals, per-category breakdown, top 10. |
| `dashboard/` | Static dashboard (`index.html`, `styles.css`, `app.js`, generated `data.js`). |
| `screenshots/` | Board, detail view, filtered view. |

## How the ranking works

**Screen:** protocols recorded as having no token, not wrapped/staked
derivatives of a tokenized protocol.

**Implied value:** `0.6 × (TVL × category FDV/TVL multiple) + 0.4 × (annualised fees × 9)`,
×1.15 if a points program is live, ×0.90 if under 12 months old.
Multiples — DEX 1.4, Lending 1.1, Perps 1.8, Bridges 1.6, Restaking 1.3,
Yield 0.9, Options 2.0, Prediction 2.2 — reflect where comparable tokenized
protocols trade.

**Score:** log blend of implied value, TVL, annualised fees and users, plus
points/age bonuses, min-max mapped to 45–98. Deterministic: re-running
`main.ts` reproduces the same board.

## Top 5 (generated 2026-11-27)

| # | Protocol | Category | Implied value | Score |
|---|---|---|---|---|
| 1 | Polymarket | Prediction | $1,054M | 98 |
| 2 | Symbiotic | Restaking | $516M | 90 |
| 3 | Paradex | Perps | $469M | 90 |
| 4 | MarginFi | Lending | $394M | 90 |
| 5 | Lombard | Restaking | $396M | 87 |

Totals: 120 protocols, $6.33B TVL, $9.21B total implied value, 55 live
points programs.

## Data provenance — please read

The watchlist was compiled independently from public knowledge (Nov 2026) for
this entry. It is **not** the sealed DefiLlama snapshot from the make.fun kit
— the kit was deliberately not used. TVL / fees / users are estimates for
ranking purposes; refresh them from DefiLlama before relying on any single
figure. If a protocol listed here has since launched a token, it should be
removed from the board.

## License

MIT — see `LICENSE`.
