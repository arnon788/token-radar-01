// The token radar's model, version radar-2: one snapshot of the protocol universe in, one ranked
// board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) plus the
// strict early candidates below the watchlist floor. A protocol is pre-token when its index entry
// records no token: market cap, CoinGecko id and symbol all null. The wording stays with the
// record, never with the protocol itself. The snapshot's live-token protocols are kept apart and
// shown as the market's own values, never mixed into the ranked board.
//
// Eligibility (the watchlist's own rule, replayed on the ten snapshot fields): rankable means
// pre-token, category outside Bridge / Canonical Bridge / Liquid Staking / Liquid Restaking /
// Restaked BTC / CEX, name not ending in a version marker, name holding no whole word
// wrapped / staked / staking, and name not starting with an exchange name. Board-eligible means
// rankable and either on the watchlist or below the $50M floor. The twenty rankable protocols
// above the floor that are not on the watchlist are left off the board: the snapshot carries no
// parentProtocol field, so their absence from the watchlist cannot be checked here, and the
// dashboard names them instead of guessing.
//
// Implied value follows only from the snapshot's own figures, normalised inside the eligible
// pool itself (never from a hard-coded list of names):
//
//   tvl_norm    = (log10(tvl) - log10(pool min TVL)) / (log10(pool max TVL) - log10(pool min TVL))
//   growth_norm = (clamp(change_7d, -30, +50) + 30) / 80          (change_7d missing: 0)
//   age_norm    = (log1p(age) - log1p(pool min age)) / (log1p(pool max age) - log1p(pool min age))
//                 (age missing: the strict pool's median age, 418 days)
//   score       = 0.50 * tvl_norm + 0.30 * growth_norm + 0.20 * age_norm
//   implied     = floor(100,000,000 + score * 9,900,000,000)
//
// Rows are ranked by score; implied values are forced strictly decreasing down the board, so two
// rows never share a value. No protocol name is ever special-cased: the same function scores
// every row.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/**
 * The model's constants, as the dashboard states them. The log bounds are resolved from the
 * eligible pool of the snapshot being scored (see resolveModel); the shipped MODEL carries the
 * weights, the clamps and the mapping, with bounds of zero until resolved.
 */
export interface ModelConstants {
  tvl_weight: number;
  growth_weight: number;
  age_weight: number;
  growth_floor: number;
  growth_cap: number;
  unknown_age_days: number;
  median_age_days: number;
  implied_base: number;
  implied_range: number;
  tvl_log_min: number;
  tvl_log_max: number;
  age_log_min: number;
  age_log_max: number;
  pool_min_tvl: number;
  pool_max_tvl: number;
  pool_min_age: number;
  pool_max_age: number;
}

export const MODEL: ModelConstants = {
  tvl_weight: 0.5,
  growth_weight: 0.3,
  age_weight: 0.2,
  growth_floor: -30,
  growth_cap: 50,
  unknown_age_days: 418,
  median_age_days: 418,
  implied_base: 100_000_000,
  implied_range: 9_900_000_000,
  tvl_log_min: 0,
  tvl_log_max: 0,
  age_log_min: 0,
  age_log_max: 0,
  pool_min_tvl: 0,
  pool_max_tvl: 0,
  pool_min_age: 0,
  pool_max_age: 0,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-2';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** Categories the watchlist definition excludes outright. */
export const EXCLUDED_CATEGORIES: ReadonlySet<string> = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

/** Exchange names a rankable protocol's name must not start with. */
export const EXCHANGE_PREFIXES: readonly string[] = [
  'Binance',
  'Coinbase',
  'Bybit',
  'Kraken',
  'Bitget',
  'OKX',
  'Bitfinex',
  'Gemini',
];

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  score: number;
  tvl_norm: number;
  growth_norm: number;
  age_norm: number;
  category_rank: number;
  implied_per_tvl: number;
  why: string;
  model: {
    score: number;
    tvl_norm: number;
    growth_norm: number;
    age_norm: number;
    growth_pct: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with the farm plan carried along. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  score: number;
  tvl_norm: number;
  growth_norm: number;
  age_norm: number;
  category_rank: number;
  implied_per_tvl: number;
  why: string;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  strict_pool_size: number;
  excluded_above_floor: string[];
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** A whole word wrapped / staked / staking anywhere in the name. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** Whether a protocol records no token at all: all three token fields null. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/**
 * Whether a protocol is one the board may rank: pre-token, outside the excluded categories, not
 * a versioned pool, holding no wrapped / staked / staking word, and not starting with an
 * exchange name. This is the watchlist definition's checkable part, replayed on the snapshot.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  for (const prefix of EXCHANGE_PREFIXES) if (p.name.startsWith(prefix)) return false;
  return true;
}

/**
 * Whether a rankable protocol belongs on the board: on the watchlist, or below the floor. A
 * rankable protocol above the floor but off the watchlist stays off: the snapshot has no
 * parentProtocol field, so its absence from the watchlist cannot be checked here.
 */
export function isBoardEligible(p: SnapshotProtocol, watchlist: ReadonlySet<string>, floorUsd: number): boolean {
  return isRankable(p) && (watchlist.has(p.slug) || p.tvl_usd < floorUsd);
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The median of a sorted number list, rounded to a whole number; `fallback` when empty. */
function medianAge(sorted: number[], fallback: number): number {
  if (sorted.length === 0) return fallback;
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid]!;
  return Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
}

export interface ResolvedPool {
  model: ModelConstants;
  strictPool: SnapshotProtocol[];
  eligiblePool: SnapshotProtocol[];
  excludedAboveFloor: string[];
}

/**
 * The pools and the resolved model for one snapshot: the strict rankable pool, the board-eligible
 * pool, the rankable-but-above-the-floor slugs left off the board, and the model with its log
 * bounds derived from the eligible pool itself. The missing-age fill is the strict pool's median
 * age over protocols whose listed date is known (418 days on this snapshot).
 */
export function resolveModel(snapshot: Snapshot, model: ModelConstants = MODEL): ResolvedPool {
  const watchlist = new Set(snapshot.watchlist);
  const strictPool = snapshot.protocols.filter(isRankable);
  const eligiblePool = strictPool.filter((p) => isBoardEligible(p, watchlist, snapshot.floor_usd));
  const excludedAboveFloor = strictPool
    .filter((p) => !isBoardEligible(p, watchlist, snapshot.floor_usd))
    .map((p) => p.slug)
    .sort();
  const tvls = eligiblePool.map((p) => p.tvl_usd);
  const poolMinTvl = Math.min(...tvls);
  const poolMaxTvl = Math.max(...tvls);
  const knownAges = eligiblePool
    .map((p) => ageDays(snapshot.as_of, p.listed_at))
    .filter((a): a is number => a !== null)
    .sort((a, b) => a - b);
  const poolMinAge = knownAges.length > 0 ? knownAges[0]! : model.unknown_age_days;
  const poolMaxAge = knownAges.length > 0 ? knownAges[knownAges.length - 1]! : model.unknown_age_days;
  const strictKnownAges = strictPool
    .map((p) => ageDays(snapshot.as_of, p.listed_at))
    .filter((a): a is number => a !== null)
    .sort((a, b) => a - b);
  const median = medianAge(strictKnownAges, model.unknown_age_days);
  const resolved: ModelConstants = {
    ...model,
    unknown_age_days: median,
    median_age_days: median,
    tvl_log_min: Math.log10(poolMinTvl),
    tvl_log_max: Math.log10(poolMaxTvl),
    age_log_min: Math.log1p(poolMinAge),
    age_log_max: Math.log1p(poolMaxAge),
    pool_min_tvl: poolMinTvl,
    pool_max_tvl: poolMaxTvl,
    pool_min_age: poolMinAge,
    pool_max_age: poolMaxAge,
  };
  return { model: resolved, strictPool, eligiblePool, excludedAboveFloor };
}

/** Whether a model has pool bounds resolved (log max strictly above log min). */
function boundsResolved(model: ModelConstants): boolean {
  return model.tvl_log_max > model.tvl_log_min && model.age_log_max > model.age_log_min;
}

export interface ScoreParts {
  score: number;
  tvlNorm: number;
  growthNorm: number;
  ageNorm: number;
  growthPct: number;
  age: number | null;
  ageUsed: number;
}

/** The three normalised parts and the score one protocol gets under a resolved model. */
export function scoreParts(protocol: SnapshotProtocol, asOf: string, model: ModelConstants): ScoreParts {
  if (!boundsResolved(model)) {
    throw new Error('radar-2 model bounds are unresolved: score through buildBoard or buildRadar, which derive them from the eligible pool');
  }
  const age = ageDays(asOf, protocol.listed_at);
  const ageUsed = age ?? model.unknown_age_days;
  const tvlNorm = (Math.log10(protocol.tvl_usd) - model.tvl_log_min) / (model.tvl_log_max - model.tvl_log_min);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthNorm = (growthPct - model.growth_floor) / (model.growth_cap - model.growth_floor);
  const ageNorm = (Math.log1p(ageUsed) - model.age_log_min) / (model.age_log_max - model.age_log_min);
  const score = model.tvl_weight * tvlNorm + model.growth_weight * growthNorm + model.age_weight * ageNorm;
  return { score, tvlNorm, growthNorm, ageNorm, growthPct, age, ageUsed };
}

/** The implied value one protocol gets under a resolved `model`. */
export function impliedValue(protocol: SnapshotProtocol, asOf: string, model: ModelConstants): { implied: number; score: number; tvlNorm: number; growthNorm: number; ageNorm: number; growthPct: number; age: number | null } {
  const parts = scoreParts(protocol, asOf, model);
  const implied = Math.floor(model.implied_base + parts.score * model.implied_range);
  return { implied, score: parts.score, tvlNorm: parts.tvlNorm, growthNorm: parts.growthNorm, ageNorm: parts.ageNorm, growthPct: parts.growthPct, age: parts.age };
}

/** A short dollar figure: $2.75B, $130.0M, $51.3M, $5.0M. */
function fmtUsdShort(n: number): string {
  if (Math.abs(n) >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (Math.abs(n) >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  return `$${Math.round(n / 1e3)}K`;
}

/** A signed growth figure: +11.23%, -2.19%. */
function fmtPct(n: number): string {
  return `${n > 0 ? '+' : ''}${n.toFixed(2)}%`;
}

/** The headline sentence's figures: how many watchlist slugs, how many rows, how many live protocols. */
export interface BoardSummary {
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
}

/**
 * One sentence saying why a row ranks where it does: its TVL, its category rank by score, its
 * seven-day growth, its age with no token on record, and its implied value as a multiple of TVL.
 */
function whyFor(p: SnapshotProtocol, parts: ScoreParts, categoryRank: number, implied: number): string {
  const growth = p.change_7d === null
    ? '7d growth not reported, counted as 0%'
    : `7d ${fmtPct(p.change_7d)}${p.change_7d < -30 || p.change_7d > 50 ? ' (clipped into the model range)' : ''}`;
  const ageText = parts.age === null
    ? `age not listed, counted as ${parts.ageUsed} days`
    : `${parts.ageUsed} days with no token on record`;
  const multiple = implied / p.tvl_usd;
  return `TVL ${fmtUsdShort(p.tvl_usd)}, #${categoryRank} in ${p.category ?? 'Other'} by score, ${growth}, ${ageText}, and an implied value ${multiple.toFixed(2)}x its TVL.`;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const { model: resolved, eligiblePool } = resolveModel(snapshot, model);
  const scored = eligiblePool.map((p) => {
    const parts = scoreParts(p, snapshot.as_of, resolved);
    const implied = Math.floor(resolved.implied_base + parts.score * resolved.implied_range);
    return { p, parts, implied };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  // Category rank by score inside each category, strongest first.
  const categoryRank = new Map<string, number>();
  const byCategory = new Map<string, typeof scored>();
  for (const s of scored) {
    const key = s.p.category ?? 'Other';
    const list = byCategory.get(key) ?? [];
    list.push(s);
    byCategory.set(key, list);
  }
  for (const list of byCategory.values()) {
    list.sort((a, b) => b.parts.score - a.parts.score || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
    list.forEach((s, i) => categoryRank.set(s.p.slug, i + 1));
  }
  // Strictly decreasing implied values down the board: a floored tie steps one dollar below the row above.
  let prev: number | null = null;
  return scored.map((s, i) => {
    let implied = s.implied;
    if (prev !== null && implied >= prev) implied = prev - 1;
    prev = implied;
    const rank = categoryRank.get(s.p.slug) ?? 1;
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token',
      age_days: s.parts.age,
      implied_value_usd: implied,
      score: round4(s.parts.score),
      tvl_norm: round4(s.parts.tvlNorm),
      growth_norm: round4(s.parts.growthNorm),
      age_norm: round4(s.parts.ageNorm),
      category_rank: rank,
      implied_per_tvl: round4(implied / s.p.tvl_usd),
      why: whyFor(s.p, s.parts, rank, implied),
      model: {
        score: round4(s.parts.score),
        tvl_norm: round4(s.parts.tvlNorm),
        growth_norm: round4(s.parts.growthNorm),
        age_norm: round4(s.parts.ageNorm),
        growth_pct: round4(s.parts.growthPct),
        age_days: s.parts.age,
      },
      farm_steps: farmSteps(s.p, s.parts.age).map(stepText),
    };
  });
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL, in six tiers. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 200;
  if (p.tvl_usd >= 500_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  if (p.tvl_usd >= 50_000_000) return 75;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  const a = age ?? 418;
  if (a < 180) return 60;
  if (a < 365) return 45;
  if (a < 730) return 30;
  return 21;
}

/** Rough gas for one transaction on a chain, as an estimate, never a live quote. */
function gasFor(chain: string): string {
  if (chain === 'Ethereum') return 'about $8 of gas';
  if (chain === 'Solana' || chain === 'Sui' || chain === 'Aptos' || chain === 'Near') return 'under $1 of gas';
  return 'about $3 of gas';
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('collateral') || c.includes('uncollateralized')) return `Supply $${capital} of USDC to ${name} on ${chain} as collateral, borrow a small amount against it, and keep the loan well below the liquidation line.`;
  if (c.includes('leveraged farm')) return `Deposit $${capital} of USDC into a leveraged farm on ${name} on ${chain} at the lowest leverage the app offers, and keep the position small.`;
  if (c.includes('dex') || c.includes('liquidity manager')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} in the range the app suggests, and keep the position open.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} on ${chain} and open one small hedged position, then close it the same week.`;
  if (c.includes('basis')) return `Deposit $${capital} of USDC into the basis strategy on ${name} on ${chain} and hold the receipt while the strategy runs.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain}, read the vault's strategy and manager first, and keep the shares.`;
  if (c.includes('rwa')) return `Mint $${capital} of the yield-bearing asset on ${name} on ${chain}, read the lock-up and redemption terms first, and hold it.`;
  if (c.includes('cdp') || c.includes('stable') || c.includes('dual-token')) return `Mint $${capital} of the stable asset through ${name} on ${chain} against collateral, and keep the collateral ratio above the minimum the app shows.`;
  if (c.includes('yield')) return `Deposit $${capital} of USDC into the ${name} yield vault on ${chain} and leave it compounding in the vault.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} on ${chain} and keep the receipt until the lock-up ends.`;
  if (c.includes('prediction')) return `Fund $${capital} on ${name} on ${chain} and place one small market position, then leave the rest in the account.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} for a protocol you already use, and keep the policy until it expires.`;
  if (c.includes('governance')) return `Deposit $${capital} of USDC into ${name} on ${chain} and vote once on an open proposal with the position.`;
  if (c.includes('payment') || c.includes('card')) return `Load $${capital} of USDC into ${name} on ${chain} and make one real payment with it, keeping the receipt.`;
  if (c.includes('index')) return `Mint $${capital} of the index token on ${name} on ${chain} and hold it as one basket position.`;
  if (c.includes('chain')) return `Move $${capital} of USDC onto ${chain} through ${name} and make one on-chain transfer or app action with it.`;
  if (c.includes('farm')) return `Deposit $${capital} of USDC into the ${name} farm on ${chain} and keep the deposit staked through the week.`;
  if (c.includes('btc')) return `Deposit $${capital} of wrapped BTC value through ${name} on ${chain} into its BTC yield position and hold the receipt.`;
  if (c.includes('cedefi')) return `Deposit $${capital} of USDC into the ${name} CeDeFi vault on ${chain} and keep the vault shares.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** The category's weekly qualifying action. */
function weeklyFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('collateral') || c.includes('uncollateralized')) return 'Repay a small part of the loan and borrow it back, then check the liquidation line and the borrow rate.';
  if (c.includes('dex') || c.includes('liquidity manager')) return 'Swap a small amount through the pool and check whether the position is still in range.';
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('basis')) return 'Close the small position and open a fresh one, then check funding and the margin left.';
  if (c.includes('curator') || c.includes('allocator') || c.includes('yield')) return 'Check the vault for a new strategy or rebalance, and add a small top-up only if the terms are unchanged.';
  if (c.includes('rwa') || c.includes('cdp') || c.includes('stable') || c.includes('dual-token')) return 'Check the redemption terms and the collateral ratio, and claim any yield the app shows as claimable.';
  if (c.includes('staking') || c.includes('restak')) return 'Check the staking rewards and the lock-up end date, and restake only the rewards the app shows.';
  if (c.includes('governance')) return 'Vote on any open proposal, or delegate the vote if the app offers delegation.';
  if (c.includes('prediction')) return 'Settle the last market position and place one new small position.';
  if (c.includes('payment') || c.includes('card')) return 'Make one more real payment and keep the receipt with the first one.';
  return 'Make one qualifying action each week: a deposit, a swap, a vote or a rebalance on the protocol itself.';
}

/** The risk line for a row, from its own seven-day move, age and chain count. */
function riskFor(p: SnapshotProtocol, age: number | null): string {
  const change = p.change_7d;
  const chains = p.chains.length;
  const ageUsed = age ?? 418;
  if (change !== null && change <= -20) return `Risk: TVL fell ${fmtPct(change)} in the last 7 days, so size the position small and check whether the fall is redemptions or a shrinking strategy before adding more.`;
  if (ageUsed < 90) return `Risk: the protocol has been listed for only ${ageUsed} days, so confirm the contract and the official pages first and start with a test amount.`;
  if (change !== null && change > 20) return `Risk: TVL jumped ${fmtPct(change)} in 7 days, a move the model clips at +50%, so do not chase it: a fast inflow can reverse as fast as it came.`;
  if (chains >= 10) return `Risk: the protocol runs on ${chains} chains, so track each chain's position separately and never send funds to a same-named address on a chain it does not list.`;
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('collateral') || c.includes('uncollateralized')) return 'Risk: a leveraged loan can be liquidated if the collateral falls, so keep the loan well below the liquidation line.';
  if (c.includes('dex') || c.includes('liquidity manager') || c.includes('leveraged farm')) return 'Risk: providing liquidity can lose value against holding the assets outright, so check the pool range before depositing.';
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('basis')) return 'Risk: margin positions can be liquidated on a sharp move, so keep the position small and the margin topped up.';
  if (c.includes('rwa') || c.includes('cdp') || c.includes('stable') || c.includes('dual-token')) return 'Risk: the underlying assets may lock up or redeem slowly, so read the redemption terms before depositing.';
  if (c.includes('staking') || c.includes('restak')) return 'Risk: staked assets may be locked until the lock-up ends, so do not stake funds you may need soon.';
  return 'Risk: the position is a model estimate, not a promise that a token launches, so only farm with funds you can afford to leave in place.';
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived
 * from the protocol's own record (category, chains, TVL, age, seven-day move), never from a
 * hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const multi = p.chains.length > 1;
  const ageUsed = age ?? 418;
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, keep its seed phrase offline, and prepare $${capital} on ${chain}${multi ? `, starting with a small test amount on ${chain} before you move funds to any of its other ${p.chains.length - 1} chains` : ''}.`,
      cost: `${gasFor(chain)} for the first transaction`,
      time: '10 minutes',
    },
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} of capital and ${gasFor(chain)}`,
      time: '15 minutes to set up',
    },
    {
      text: weeklyFor(p),
      cost: `${gasFor(chain)} a week`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot; the protocol has run ${ageUsed} days with no token on record, and its 7d move was ${p.change_7d === null ? 'not reported' : fmtPct(p.change_7d)}.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: riskFor(p, age),
      cost: 'no extra capital, only attention',
      time: '10 minutes to review',
    },
    {
      text: `Write the wallet, the dates, the chain (${chain}) and every transaction in a farm log; before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes, never paying to claim.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX' && p.mcap_usd !== null && p.mcap_usd > 0)
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, farm plan included so the page shows the board's own steps. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    score: row.score,
    tvl_norm: row.tvl_norm,
    growth_norm: row.growth_norm,
    age_norm: row.age_norm,
    category_rank: row.category_rank,
    implied_per_tvl: row.implied_per_tvl,
    why: row.why,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const { model: resolved, strictPool, excludedAboveFloor } = resolveModel(snapshot, model);
  const board = buildBoard(snapshot, resolved);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model: resolved,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    strict_pool_size: strictPool.length,
    excluded_above_floor: excludedAboveFloor,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd >= board[i - 1]!.implied_value_usd) return `row ${i + 1} does not sit strictly below row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
