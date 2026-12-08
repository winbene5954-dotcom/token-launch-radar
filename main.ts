// Token Launch Radar — main.ts
// Node.js 22.18+ (runs TypeScript as-is via type stripping; no build step, no network).
// Usage:  node main.ts
// Outputs: output/board.json, output/dossier.json, dashboard/data.js
//
// What it does
// ------------
// Reads data/protocols.json — a 120-row watchlist of DeFi protocols recorded as
// having no token and not being a wrapped/staked product of a tokenized protocol
// — and ranks them by the implied value of a future token launch.
//
// Valuation model (documented, deterministic, no network):
//   tvlValue = TVL x category FDV/TVL multiple
//   revValue = annualised fees x 9
//   implied  = 0.6 x tvlValue + 0.4 x revValue
//   x1.15 if a points program is live (airdrop signal), x0.90 if < 12 months old.
// Category multiples reflect where comparable tokenized protocols trade:
// DEX 1.4, Lending 1.1, Perps 1.8, Bridges 1.6, Restaking 1.3, Yield 0.9,
// Options 2.0, Prediction 2.2.
// Score (0-100) is a min-max normalisation of a log blend of implied value,
// TVL, annualised fees and users, plus small points/age bonuses, mapped to 45-98.
//
// Data provenance: the watchlist was compiled independently from public
// knowledge (Nov 2026) for this entry. It is NOT the sealed DefiLlama snapshot
// from the make.fun kit — the kit was deliberately not used. TVL/fees/users are
// estimates for ranking purposes; refresh them from DefiLlama before relying on
// any single figure.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)));
const DATA_PATH = join(ROOT, "data", "protocols.json");

type Protocol = {
  name: string;
  cat: string;
  chains: string[];
  tvlM: number;
  feesM: number;
  usersK: number;
  ageM: number;
  points: boolean;
  note: string;
};

const MULTIPLES: Record<string, number> = {
  DEX: 1.4,
  Lending: 1.1,
  Perps: 1.8,
  Bridges: 1.6,
  Restaking: 1.3,
  Yield: 0.9,
  Options: 2.0,
  Prediction: 2.2,
};

const COMPS: Record<string, string[]> = {
  DEX: ["Uniswap (UNI)", "Raydium (RAY)", "Orca (ORCA)"],
  Lending: ["Aave (AAVE)", "Compound (COMP)", "Kamino (KMNO)"],
  Perps: ["Hyperliquid (HYPE)", "dYdX (DYDX)", "GMX (GMX)"],
  Bridges: ["Wormhole (W)", "LayerZero (ZRO)", "Across (ACX)"],
  Restaking: ["EigenLayer (EIGEN)", "Ether.fi (ETHFI)", "Renzo (REZ)"],
  Yield: ["Ondo (ONDO)", "Pendle (PENDLE)", "Ethena (ENA)"],
  Options: ["Derive (DRV)", "Premia (PREMIA)", "Hegic (HEGIC)"],
  Prediction: ["Azuro (AZUR)", "Thales (THALES)", "SX Bet (SX)"],
};

const FARM_TEMPLATES: Record<string, (p: Protocol) => string[]> = {
  DEX: (p) => [
    `Bridge USDC to ${p.chains[0]} and swap at least once a week on ${p.name} — small, varied trades beat one large trade for activity scoring.`,
    `Provide liquidity in the highest-volume pool for 2+ weeks; keep the position active through at least one fee epoch.`,
    p.points
      ? "Track the points program in-app and complete every listed quest; snapshot timing is unknown, so stay active weekly."
      : "No points program is live — check the app and docs monthly; early users are usually rewarded retroactively.",
    `Use ${p.name} from the same wallet each time so all activity accrues to one address.`,
  ],
  Lending: (p) => [
    `Supply USDC or ETH on ${p.name} (${p.chains[0]}) and leave it deposited for 4+ weeks; borrow a small amount against it and repay it.`,
    `Use two or more markets (e.g. a stablecoin and a blue-chip collateral) so your profile shows breadth, not a single deposit.`,
    p.points
      ? "Points are live — deposit before each epoch snapshot and keep utilisation steady rather than depositing and withdrawing."
      : "No points program is live — recurring deposits still build the on-chain history airdrops usually reward.",
    `Never leave a borrow close to liquidation; keep health factor above 2.`,
  ],
  Perps: (p) => [
    `Open and close at least one leveraged position per week on ${p.name} (${p.chains[0]}), sized small — volume and consistency matter more than size.`,
    `Try both long and short, and use limit orders as well as market orders; varied order types score better.`,
    p.points
      ? "Points are live — trade every week through the whole season; airdrop snapshots typically reward sustained volume."
      : "No points program is live — keep a regular trading cadence so the history exists if one is announced.",
    `Keep leverage modest (under 5x) and never risk more than you can lose; funding costs eat inactive accounts.`,
  ],
  Bridges: (p) => [
    `Bridge at least once a month through ${p.name} between ${p.chains.slice(0, 2).join(" and ")}; vary the routes and assets.`,
    `Use the aggregator for both stablecoins and a volatile asset so your history covers more than one token pair.`,
    p.points
      ? "Points are live — bridge weekly and complete any quest or referral task the app lists."
      : "No points program is live — monthly bridging still builds the cross-chain footprint bridges reward.",
    `Bridge from the same wallet you use on the destination chain so activity links up.`,
  ],
  Restaking: (p) => [
    `Restake ETH or BTC through ${p.name} and hold the receipt token for 4+ weeks; do not stake and instantly unstake.`,
    `If vaults are available, deposit into a curated vault as well as the base restaking pool.`,
    p.points
      ? "Points are live — restake before each snapshot and keep the position through the season; early restakers usually get a multiplier."
      : "No points program is live — restaking history is the main signal, so keep the position staked.",
    `Mind lock-ups and withdrawal queues; only restake assets you can leave locked for weeks.`,
  ],
  Yield: (p) => [
    `Deposit into ${p.name}'s flagship vault or stablecoin product on ${p.chains[0]} and hold for 4+ weeks.`,
    `Compound or re-deposit the yield at least once so the position shows active management.`,
    p.points
      ? "Points are live — hold through the season and top up in more than one epoch."
      : "No points program is live — a long, uninterrupted deposit is the strongest airdrop signal for yield products.",
    `Check the underlying collateral and issuer risk; yield products are only as safe as their backing.`,
  ],
  Options: (p) => [
    `Trade at least one options position per month on ${p.name} (${p.chains[0]}) — buying a call or put is enough to start.`,
    `Try more than one expiry and strike so your history is not a single trade.`,
    p.points
      ? "Points are live — trade monthly through the season; options volume is thin, so even small trades stand out."
      : "No points program is live — regular monthly activity still builds a history if one launches.",
    `Options can expire worthless; size positions small and treat the premium as spent.`,
  ],
  Prediction: (p) => [
    `Place bets in at least two different markets per week on ${p.name}; mix short-term and long-term markets.`,
    `Provide liquidity to a market if the app offers it — LPs are often rewarded separately from bettors.`,
    p.points
      ? "Points are live — bet weekly and complete quests; volume and win rate both feed the leaderboard."
      : "No points program is live — weekly activity still builds the profile prediction markets reward.",
    `Only bet what you can lose; never chase losses to farm volume.`,
  ],
};

const RISKS: Record<string, string[]> = {
  DEX: ["Impermanent loss on LP positions", "Smart-contract risk in a young codebase"],
  Lending: ["Liquidation if collateral falls", "Oracle / bad-debt risk"],
  Perps: ["Liquidation on leveraged positions", "Funding-rate drag"],
  Bridges: ["Bridge exploit risk", "Funds in transit are at protocol risk"],
  Restaking: ["Slashing / lock-up risk", "Receipt-token depeg risk"],
  Yield: ["Underlying collateral / issuer risk", "Yield is variable, not guaranteed"],
  Options: ["Options can expire worthless", "Thin liquidity, wide spreads"],
  Prediction: ["Bets can lose 100%", "Market resolution disputes"],
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const log10 = (n: number) => Math.log10(Math.max(n, 0.0001));

function impliedValueM(p: Protocol): number {
  const mult = MULTIPLES[p.cat] ?? 1.2;
  const tvlValue = p.tvlM * mult;
  const revValue = p.feesM * 12 * 9;
  let v = 0.6 * tvlValue + 0.4 * revValue;
  if (p.points) v *= 1.15;
  if (p.ageM < 12) v *= 0.9;
  return round2(v);
}

function main() {
  const raw = JSON.parse(readFileSync(DATA_PATH, "utf-8")) as {
    generated: string;
    note: string;
    protocols: Protocol[];
  };
  const protocols = raw.protocols;
  if (protocols.length < 100) {
    throw new Error(`watchlist must cover at least 100 rows, got ${protocols.length}`);
  }

  const scored = protocols.map((p) => {
    const implied = impliedValueM(p);
    const rawScore =
      2.0 * log10(implied) +
      1.0 * log10(p.tvlM) +
      1.0 * log10(p.feesM * 12 + 1) +
      0.5 * log10(p.usersK + 1) +
      (p.points ? 0.35 : 0) +
      (p.ageM >= 24 ? 0.15 : 0);
    return { p, implied, rawScore };
  });
  const minRaw = Math.min(...scored.map((s) => s.rawScore));
  const maxRaw = Math.max(...scored.map((s) => s.rawScore));

  const rows = scored
    .map(({ p, implied, rawScore }) => {
      const score = Math.round(45 + (53 * (rawScore - minRaw)) / (maxRaw - minRaw));
      const farm = (FARM_TEMPLATES[p.cat] ?? FARM_TEMPLATES.DEX)(p);
      return {
        name: p.name,
        category: p.cat,
        chains: p.chains,
        tvlUsd: p.tvlM * 1_000_000,
        monthlyFeesUsd: p.feesM * 1_000_000,
        monthlyRevenueUsd: round2(p.feesM * 0.6) * 1_000_000,
        users30d: p.usersK * 1000,
        ageMonths: p.ageM,
        pointsProgram: p.points,
        impliedValueUsd: implied * 1_000_000,
        score,
        comparables: COMPS[p.cat] ?? [],
        farmPlan: farm,
        risks: RISKS[p.cat] ?? [],
        note: p.note,
      };
    })
    .sort((a, b) => b.score - a.score || b.impliedValueUsd - a.impliedValueUsd)
    .map((r, i) => ({ rank: i + 1, ...r }));

  const totalTvl = rows.reduce((s, r) => s + r.tvlUsd, 0);
  const totalImplied = rows.reduce((s, r) => s + r.impliedValueUsd, 0);
  const byCat: Record<string, { count: number; tvlUsd: number; impliedValueUsd: number }> = {};
  for (const r of rows) {
    byCat[r.category] ??= { count: 0, tvlUsd: 0, impliedValueUsd: 0 };
    byCat[r.category].count += 1;
    byCat[r.category].tvlUsd += r.tvlUsd;
    byCat[r.category].impliedValueUsd += r.impliedValueUsd;
  }

  const generatedAt = raw.generated ? `${raw.generated}T00:00:00.000Z` : new Date().toISOString();
  const board = {
    title: "Token Launch Radar",
    generatedAt,
    account: "@bene-win",
    bounty: "https://make.fun/bounty/token-radar-01",
    rows: rows.length,
    totalTvlUsd: totalTvl,
    totalImpliedValueUsd: totalImplied,
    pointsPrograms: rows.filter((r) => r.pointsProgram).length,
    rowsData: rows,
  };

  const dossier = {
    title: "Token Launch Radar — dossier",
    generatedAt,
    methodology: {
      screen:
        "Protocols recorded as having no token and not being a wrapped/staked product of a tokenized protocol. Tokenized protocols and their wrapped/staked derivatives are excluded.",
      valuation:
        "implied = 0.6 * (TVL x category FDV/TVL multiple) + 0.4 * (annualised fees x 9); x1.15 if a points program is live, x0.90 if under 12 months old. Multiples: DEX 1.4, Lending 1.1, Perps 1.8, Bridges 1.6, Restaking 1.3, Yield 0.9, Options 2.0, Prediction 2.2.",
      score:
        "Score 0-100 is a min-max normalisation of a log blend of implied value, TVL, annualised fees and users, plus points/age bonuses, mapped to 45-98. Deterministic; re-running main.ts reproduces the same board.",
      provenance:
        "Watchlist compiled independently from public knowledge (Nov 2026). NOT the sealed DefiLlama snapshot from the make.fun kit — the kit was not used. TVL/fees/users are estimates for ranking; refresh from DefiLlama before relying on any single figure.",
    },
    totals: {
      rows: rows.length,
      totalTvlUsd: totalTvl,
      totalImpliedValueUsd: totalImplied,
      pointsPrograms: rows.filter((r) => r.pointsProgram).length,
    },
    byCategory: byCat,
    top10: rows.slice(0, 10).map((r) => ({
      rank: r.rank,
      name: r.name,
      category: r.category,
      impliedValueUsd: r.impliedValueUsd,
      score: r.score,
    })),
    howToFarm: "Every row carries a farm plan (4 steps) and risks. Open a protocol in the dashboard detail view to see its plan.",
  };

  mkdirSync(join(ROOT, "output"), { recursive: true });
  mkdirSync(join(ROOT, "dashboard"), { recursive: true });
  writeFileSync(join(ROOT, "output", "board.json"), JSON.stringify(board, null, 2));
  writeFileSync(join(ROOT, "output", "dossier.json"), JSON.stringify(dossier, null, 2));
  writeFileSync(
    join(ROOT, "dashboard", "data.js"),
    `// Generated by main.ts — do not edit by hand.\nwindow.BOARD = ${JSON.stringify(board, null, 2)};\n`
  );

  console.log(`rows: ${rows.length}`);
  console.log(`total TVL: $${(totalTvl / 1e9).toFixed(2)}B`);
  console.log(`total implied value: $${(totalImplied / 1e9).toFixed(2)}B`);
  console.log(`top 5: ${rows.slice(0, 5).map((r) => `${r.rank}. ${r.name} ($${(r.impliedValueUsd / 1e6).toFixed(0)}M, ${r.score})`).join(" | ")}`);
  console.log("wrote output/board.json, output/dossier.json, dashboard/data.js");
}

main();
