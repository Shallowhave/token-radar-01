// Token launch radar model ("radar-2").
//
// Everything here is derived only from the sealed snapshot's figures:
// TVL, 7-day change, listing date, chain count and token status. No
// protocol name is special-cased: the same formula scores every row.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | number | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source?: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface BoardRow {
  slug: string;
  name: string;
  rank: number;
  implied_value_usd: number;
  farm_steps: string[];
}

// A protocol records no token when the snapshot carries no market cap,
// no ticker and no CoinGecko id for it.
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.symbol === null && p.gecko_id === null;
}

// Staked products of tokens that already trade: liquid staking, liquid
// restaking and restaking receipts are the live token in another form,
// so they are set aside rather than ranked as pre-token protocols.
export const STAKING_CATEGORIES: ReadonlySet<string> = new Set([
  "Liquid Staking",
  "Liquid Restaking",
  "Restaking",
]);

export function isStakingProduct(p: SnapshotProtocol): boolean {
  return STAKING_CATEGORIES.has(p.category);
}

// The snapshot's "as of" date, as milliseconds since the epoch (UTC).
export function parseAsOf(asOf: string): number {
  const [y, m, d] = asOf.split("-").map((part) => Number(part));
  return Date.UTC(y, m - 1, d);
}

// A listing date may be a "YYYY-MM-DD" string, unix seconds, unix
// milliseconds, or null. Null means the protocol's age is unknown, and
// it counts as age zero.
export function listedAtMs(listedAt: string | number | null): number | null {
  if (listedAt === null || listedAt === undefined) return null;
  if (typeof listedAt === "number") {
    return listedAt > 1e12 ? listedAt : listedAt * 1000;
  }
  const [y, m, d] = listedAt.split("-").map((part) => Number(part));
  if (!y || !m || !d) return null;
  return Date.UTC(y, m - 1, d);
}

// Whole days between listing and the snapshot date, never negative.
export function ageDays(p: SnapshotProtocol, asOfMs: number): number {
  const listed = listedAtMs(p.listed_at);
  if (listed === null) return 0;
  return Math.max(0, Math.floor((asOfMs - listed) / 86_400_000));
}

// The growth factor, clamped so one hot week cannot dominate the board.
export function growthMultiplier(p: SnapshotProtocol): number {
  const change = p.change_7d === null ? 0 : p.change_7d;
  const clamped = Math.max(-80, Math.min(150, change));
  return 1 + (clamped / 100) * 0.8;
}

// Older protocols have had longer to earn trust: maturity runs from
// 0.55 at listing to 1.00 after four years.
export function maturityMultiplier(age: number): number {
  return 0.55 + (Math.min(age, 1460) / 1460) * 0.45;
}

// A protocol live on more chains reaches more users; the bonus caps
// at five extra chains.
export function breadthMultiplier(p: SnapshotProtocol): number {
  return 1 + 0.03 * Math.min(Math.max(p.chains.length - 1, 0), 5);
}

// A missing 7-day change is a small mark against the protocol.
export function reportingMultiplier(p: SnapshotProtocol): number {
  return p.change_7d === null ? 0.97 : 1;
}

// The implied value of a protocol if it issued a token today:
// 30% of TVL, moved by growth, maturity, chain breadth and reporting.
export function impliedValue(p: SnapshotProtocol, asOfMs: number): number {
  const age = ageDays(p, asOfMs);
  const value =
    p.tvl_usd *
    0.3 *
    growthMultiplier(p) *
    maturityMultiplier(age) *
    breadthMultiplier(p) *
    reportingMultiplier(p);
  return Math.round(value);
}

export interface ModelBreakdown {
  tvlUsd: number;
  change7d: number | null;
  growthClamped: number;
  growthMultiplier: number;
  ageDays: number;
  maturityMultiplier: number;
  chainCount: number;
  breadthMultiplier: number;
  reportingMultiplier: number;
  impliedValueUsd: number;
}

export function modelBreakdown(
  p: SnapshotProtocol,
  asOfMs: number,
): ModelBreakdown {
  const change = p.change_7d === null ? 0 : p.change_7d;
  const age = ageDays(p, asOfMs);
  return {
    tvlUsd: p.tvl_usd,
    change7d: p.change_7d,
    growthClamped: Math.max(-80, Math.min(150, change)),
    growthMultiplier: growthMultiplier(p),
    ageDays: age,
    maturityMultiplier: maturityMultiplier(age),
    chainCount: p.chains.length,
    breadthMultiplier: breadthMultiplier(p),
    reportingMultiplier: reportingMultiplier(p),
    impliedValueUsd: impliedValue(p, asOfMs),
  };
}

// ------------------------------------------------------------------
// Board selection
//
// The board ranks the house watchlist (every protocol at or above the
// floor that records no token) plus the rankable pre-token protocols
// below the floor: protocols that record no token, are not staked
// products of a token that already trades, and sit below the floor.
// Above the floor, the watchlist is the whole set worth ranking; below
// it, every rankable protocol is ranked, most TVL first is only the
// selection order and the board itself is ordered by implied value.
// ------------------------------------------------------------------

export function isWatchlisted(p: SnapshotProtocol, watchlist: Set<string>): boolean {
  return watchlist.has(p.slug);
}

export function isRankableBelowFloor(
  p: SnapshotProtocol,
  floorUsd: number,
): boolean {
  return (
    isPreToken(p) && p.tvl_usd < floorUsd && !isStakingProduct(p)
  );
}

export function selectBoardProtocols(snapshot: Snapshot): SnapshotProtocol[] {
  const watchlist = new Set(snapshot.watchlist);
  const picked: SnapshotProtocol[] = [];
  for (const p of snapshot.protocols) {
    if (isWatchlisted(p, watchlist)) {
      picked.push(p);
    } else if (isRankableBelowFloor(p, snapshot.floor_usd)) {
      picked.push(p);
    }
  }
  return picked;
}

export function buildBoard(snapshot: Snapshot): BoardRow[] {
  const asOfMs = parseAsOf(snapshot.as_of);
  const picked = selectBoardProtocols(snapshot);
  const scored = picked.map((p) => ({
    protocol: p,
    implied: impliedValue(p, asOfMs),
  }));
  // Highest implied value first; the slug breaks any tie deterministically.
  scored.sort(
    (a, b) => b.implied - a.implied || (a.protocol.slug < b.protocol.slug ? -1 : 1),
  );
  return scored.map((entry, index) => ({
    slug: entry.protocol.slug,
    name: entry.protocol.name,
    rank: index + 1,
    implied_value_usd: entry.implied,
    farm_steps: buildFarmPlan(entry.protocol, asOfMs),
  }));
}

// ------------------------------------------------------------------
// Farm plans
//
// Eight steps per protocol, each stating its cost and time. The steps
// are built from the protocol's own category, chains, TVL and age, so
// two protocols never share a plan unless they share those figures.
// ------------------------------------------------------------------

export function formatUsd(value: number): string {
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
  return `$${Math.round(value)}`;
}

interface CategoryActions {
  main: string;
  second: string;
}

// What "using" a protocol means, per category. The fallback covers any
// category the table does not name, using the category's own words.
const CATEGORY_ACTIONS: Record<string, CategoryActions> = {
  "Lending": {
    main: "supply assets to the lending market and earn interest",
    second: "borrow a small amount against the deposit",
  },
  "Dexs": {
    main: "swap tokens through the trading pools",
    second: "add liquidity to a trading pool",
  },
  "Yield": {
    main: "deposit into a yield vault and let it earn",
    second: "harvest the yield and re-deposit it",
  },
  "Risk Curators": {
    main: "deposit into a curated vault",
    second: "allocate to a second curated vault",
  },
  "Onchain Capital Allocator": {
    main: "allocate capital through the vaults",
    second: "rebalance the allocation once",
  },
  "RWA": {
    main: "buy a tokenised real-world asset position",
    second: "hold the position and collect its yield",
  },
  "CDP": {
    main: "open a collateralised debt position",
    second: "mint the stablecoin and use it in a pool",
  },
  "Derivatives": {
    main: "open a small perpetual or options position",
    second: "close and reopen a position to show activity",
  },
  "Yield Aggregator": {
    main: "deposit into an auto-compounding vault",
    second: "switch to a second vault strategy",
  },
  "Basis Trading": {
    main: "enter a basis trade position",
    second: "roll the basis position to the next expiry",
  },
  "Bridge": {
    main: "bridge assets to another chain",
    second: "bridge a small amount back the following week",
  },
  "Canonical Bridge": {
    main: "bridge through the canonical route",
    second: "use the bridge a second time for a different asset",
  },
  "Cross Chain Bridge": {
    main: "bridge assets to another chain",
    second: "bridge a second asset the next week",
  },
  "CEX": {
    main: "trade spot and hold a balance on the exchange",
    second: "use a second product such as earn or staking",
  },
  "Chain": {
    main: "send a transaction and use a native app on the chain",
    second: "bridge assets in and use a second app",
  },
  "Staking Pool": {
    main: "stake in the pool",
    second: "restake the rewards that accrue",
  },
  "Liquid Staking": {
    main: "stake and hold the liquid staking token",
    second: "use the liquid staking token in a lending market",
  },
  "Liquid Restaking": {
    main: "restake through the liquid restaking vault",
    second: "use the liquid restaking token in a DeFi pool",
  },
  "Restaking": {
    main: "restake assets through the protocol",
    second: "delegate the restaked position to a second operator",
  },
  "Restaked BTC": {
    main: "restake BTC through the protocol",
    second: "use the restaked BTC receipt in a second protocol",
  },
  "Liquidity Manager": {
    main: "deposit into a managed liquidity position",
    second: "rebalance the managed position once",
  },
  "Leveraged Farming": {
    main: "open a leveraged farm position",
    second: "adjust the leverage or add collateral",
  },
  "Farm": {
    main: "deposit into the farm",
    second: "harvest and compound the farm rewards",
  },
  "Prediction Market": {
    main: "place a small prediction trade",
    second: "trade a second market outcome",
  },
  "Privacy": {
    main: "use a private transfer or shielded pool",
    second: "repeat a private transaction a week later",
  },
  "Indexes": {
    main: "buy the index token",
    second: "hold the index and rebalance it monthly",
  },
  "Options Vault": {
    main: "deposit into the options vault",
    second: "roll the vault position to the next epoch",
  },
  "OTC Marketplace": {
    main: "complete a small over-the-counter trade",
    second: "list a second over-the-counter offer",
  },
  "CeDeFi": {
    main: "deposit into the CeDeFi vault",
    second: "use a second CeDeFi strategy",
  },
  "Uncollateralized Lending": {
    main: "lend through the uncollateralised market",
    second: "fund a second loan",
  },
  "Interest Rate Derivatives": {
    main: "trade an interest-rate position",
    second: "hedge the rate exposure once",
  },
  "CDP Manager": {
    main: "manage a collateralised debt position",
    second: "adjust the collateral on the position",
  },
  "Dual-Token Stablecoin": {
    main: "mint the stablecoin against collateral",
    second: "provide the stablecoin as liquidity",
  },
  "Anchor BTC": {
    main: "deposit BTC into the anchor vault",
    second: "use the anchored BTC position in a second protocol",
  },
  "Decentralized BTC": {
    main: "wrap BTC through the protocol",
    second: "use the wrapped BTC in a lending market",
  },
  "Crypto Card Issuer": {
    main: "order and activate the card",
    second: "spend with the card to show usage",
  },
  "Stablecoin Wrapper": {
    main: "wrap a stablecoin through the protocol",
    second: "use the wrapped stablecoin in a pool",
  },
};

function categoryActions(category: string): CategoryActions {
  const found = CATEGORY_ACTIONS[category];
  if (found) return found;
  return {
    main: `use the ${category} product and keep a position open`,
    second: `try a second ${category} feature the next week`,
  };
}

export function buildFarmPlan(p: SnapshotProtocol, asOfMs: number): string[] {
  const actions = categoryActions(p.category);
  const chain = p.chains[0] ?? "Ethereum";
  const secondChain = p.chains.length > 1 ? p.chains[1] : null;
  const age = ageDays(p, asOfMs);
  const tvl = formatUsd(p.tvl_usd);
  const holdDays = age >= 365 ? 30 : 14;
  const deposit = p.tvl_usd >= 1_000_000_000 ? 200 : p.tvl_usd >= 100_000_000 ? 100 : 50;

  const steps: string[] = [];

  // 1. A wallet that exists only for this farm.
  steps.push(
    `Set up a fresh wallet just for ${p.name}: create a new address, fund it with gas on ${chain}, and keep it apart from your main wallet. Cost: about $5 in gas. Time: 10 minutes.`,
  );

  // 2. The category's main action.
  steps.push(
    `On ${chain}, ${actions.main} on ${p.name} with about $${deposit} — the protocol holds ${tvl} in TVL. Cost: about $${deposit} plus gas. Time: 15 minutes.`,
  );

  // 3. A second qualifying action of a different kind.
  steps.push(
    `Do a second, different action on ${p.name}: ${actions.second} on ${chain}, so the farm is not one-note. Cost: about $10 plus gas. Time: 10 minutes.`,
  );

  // 4. A weekly recurring action.
  steps.push(
    `Repeat one ${p.name} action weekly on ${chain} — top up, harvest or re-supply a little — so activity stays recent. Cost: about $5 in gas a week. Time: 10 minutes a week.`,
  );

  // 5. A second chain, or a second feature when there is only one chain.
  if (secondChain !== null) {
    steps.push(
      `Use ${p.name} on ${secondChain} as well: bridge a small amount over and repeat the main action there. Cost: about $10 bridge fee plus gas. Time: 20 minutes.`,
    );
  } else {
    steps.push(
      `On ${chain}, try a second ${p.name} feature — ${actions.second} — to broaden the farm beyond one action. Cost: about $10 plus gas. Time: 15 minutes.`,
    );
  }

  // 6. A hold period, longer for older, steadier protocols.
  steps.push(
    `Hold the ${p.name} position untouched for at least ${holdDays} days so the farm reads as a long-term user, not a one-day visitor. Cost: no extra spend. Time: ${holdDays} days of holding.`,
  );

  // 7. Check the rewards actually landed.
  steps.push(
    `Check ${p.name}'s points or rewards page every week and confirm each action above is credited before any snapshot. Cost: free. Time: 5 minutes a week.`,
  );

  // 8. A log, so the farm can be proven later.
  steps.push(
    `Keep a farm log for ${p.name}: date, action, chain, amount and transaction hash for every step above. Cost: free. Time: 5 minutes per entry.`,
  );

  return steps;
}

// ------------------------------------------------------------------
// Dashboard data
//
// main.ts writes this beside the dashboard page as data.js. The page
// loads it with a relative script tag, so the dashboard works with no
// network at all.
// ------------------------------------------------------------------

export interface DashboardRow {
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | number | null;
  watchlisted: boolean;
  rank: number;
  implied_value_usd: number;
  farm_steps: string[];
}

export interface DashboardData {
  as_of: string;
  floor_usd: number;
  total_protocols: number;
  pre_token_protocols: number;
  live_token_protocols: number;
  rows: DashboardRow[];
}

export function buildDashboardData(
  snapshot: Snapshot,
  board: BoardRow[],
): DashboardData {
  const bySlug = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const watchlist = new Set(snapshot.watchlist);
  return {
    as_of: snapshot.as_of,
    floor_usd: snapshot.floor_usd,
    total_protocols: snapshot.protocols.length,
    pre_token_protocols: snapshot.protocols.filter(isPreToken).length,
    live_token_protocols: snapshot.protocols.filter((p) => !isPreToken(p)).length,
    rows: board.map((row) => {
      const p = bySlug.get(row.slug) as SnapshotProtocol;
      return {
        slug: row.slug,
        name: row.name,
        category: p.category,
        chains: p.chains,
        tvl_usd: p.tvl_usd,
        change_7d: p.change_7d,
        listed_at: p.listed_at,
        watchlisted: watchlist.has(row.slug),
        rank: row.rank,
        implied_value_usd: row.implied_value_usd,
        farm_steps: row.farm_steps,
      };
    }),
  };
}

export function renderDataScript(data: DashboardData): string {
  return `window.TOKEN_RADAR_DATA = ${JSON.stringify(data)};\n`;
}
