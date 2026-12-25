/**
 * Each page's title, description, canonical URL and breadcrumbs - no
 * imports, so the Worker (worker/seo.ts: tags crawlers get on first load)
 * and the app (hooks/usePageMeta: the title as you navigate) build them
 * the same way.
 */

/** The deploy (wrangler.jsonc vars; the app passes its own). */
export interface Site {
  CLUSTER: string;
  /** "production" | "staging" | "testnet". */
  SITE?: string;
}

export const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export const indexable = (env: Site) => env.SITE !== 'staging';
export const isTestnet = (env: Site) => env.CLUSTER === 'testnet';
/** Where the /epoch pages are live (staging only until Justin makes them
 *  public): their routes, tags and sitemap. */
export const epochPages = (env: Site) => env.SITE === 'staging';
/** Epochs per /epochs index page (src/pages/Epochs.tsx pages by the same). */
export const EPOCHS_PAGE = 50;
export const brand = (env: Site) =>
  env.SITE === 'staging'
    ? 'Vortex Staging'
    : isTestnet(env)
      ? 'Vortex Testnet'
      : 'Vortex';
/** "Solana" or "Solana testnet", for copy. */
export const solana = (env: Site) =>
  isTestnet(env) ? 'Solana testnet' : 'Solana';

// ---------------------------------------------------------------- routes

export interface Crumb {
  name: string;
  path: string;
}

export interface Meta {
  title: string;
  description: string;
  /** Path (and query, if it selects different content) of the canonical URL. */
  canonical: string;
  /** Visible heading of the summary; defaults to the title sans brand. */
  h1?: string;
  crumbs?: Crumb[];
  /** Extra links for the summary (a validator's tabs, say). */
  links?: Crumb[];
  /** Their heading in the summary. */
  linksTitle?: string;
  /** What an index page lists (the Worker reads them from the API): each
   *  a heading over linked items with an optional note. */
  lists?: Array<{
    title: string;
    items: Array<Crumb & { note?: string }>;
  }>;
  /** Extra summary paragraphs (plain text). */
  facts?: string[];
  noindex?: boolean;
  /** A real page kept out of search results (noindex, follow: its links
   *  still count): epoch archives and the historical Tower boards. */
  archive?: boolean;
  status?: number;
}

export const HOME: Crumb = { name: 'Home', path: '/' };

/** Pages testnet.vx.tools leaves out of its nav (src/sitemap.tsx
 *  useNavRoutes: no fees, client-upgrade, governance or pool data there):
 *  no tags, no sitemap entry and no summary link on testnet. */
export const MAINNET_ONLY = new Set([
  '/leaderboards/fees',
  '/client-versions',
  '/governance',
  '/pools'
]);

/** The main sections, linked from every summary. */
export const sections = (env: Site): Crumb[] =>
  [
    { name: 'Consensus leaderboard', path: '/leaderboards/consensus' },
    { name: 'Fees leaderboard', path: '/leaderboards/fees' },
    { name: 'Validators', path: '/validators' },
    { name: 'Stake pools', path: '/pools' },
    { name: 'Decentralization', path: '/decentralization' },
    { name: 'Hosting providers', path: '/providers' },
    { name: 'Client versions', path: '/client-versions' },
    { name: 'Cluster status', path: '/status' },
    { name: 'Governance', path: '/governance' },
    { name: 'Feature gates', path: '/features' },
    { name: 'SIMDs', path: '/simds' },
    { name: 'Activity', path: '/activity' },
    { name: 'API and AI usage', path: '/usage' }
  ].filter(c => !(isTestnet(env) && MAINNET_ONLY.has(c.path)));

/** Fixed pages served but kept out of search: the TowerBFT-era voting
 *  boards (historical; pre-Alpenglow metrics). Not in the sitemap. */
export const ARCHIVE = new Set([
  '/leaderboards/voting',
  '/leaderboards/voting/compare'
]);

/** Fixed pages: [title, description, crumb name]. */
export const STATIC: Record<string, (env: Site) => [string, string, string]> = {
  '/': env => [
    `${solana(env)} validator explorer`,
    `How ${solana(env)} validators perform under Alpenglow consensus: vote participation, block production, fees, earnings, stake, decentralization and governance, per validator and per epoch. Free, no account, with a public API.`,
    'Home'
  ],
  '/leaderboards/consensus': env => [
    `${solana(env)} validator leaderboard: Alpenglow voting and block production`,
    `Every ${solana(env)} validator ranked on Alpenglow consensus: vote participation and block production for the current epoch and past ones.`,
    'Consensus leaderboard'
  ],
  '/leaderboards/fees': env => [
    `${solana(env)} fees leaderboard: priority fees and tips per block`,
    `${solana(env)} validators ranked by the fees their blocks earn: base fees, priority fees and tips per block, compared with the blocks other leaders made around them, and what skipped slots cost.`,
    'Fees leaderboard'
  ],
  '/leaderboards/voting': env => [
    `${solana(env)} TowerBFT voting leaderboards (historical)`,
    `Per-epoch voting leaderboards from ${solana(env)}'s TowerBFT era, before Alpenglow: vote accuracy and latency per validator.`,
    'Voting (Tower)'
  ],
  '/leaderboards/voting/compare': env => [
    `Compare two ${solana(env)} validators' TowerBFT voting`,
    `Two ${solana(env)} validators side by side on TowerBFT-era voting: rank, missed votes and missed slots per epoch.`,
    'Compare'
  ],
  '/validators': env => [
    `${solana(env)} validators list: stake, client and location`,
    `Every staked ${solana(env)} validator with its stake, client and version, location and data center, status checks and SFDP status.`,
    'Validators'
  ],
  '/decentralization': env => [
    `${solana(env)} decentralization: Nakamoto coefficient and validator distribution`,
    `How decentralized ${solana(env)} is: Nakamoto coefficients by validator, hosting provider, provider and city, country and client, with each breakdown's history.`,
    'Decentralization'
  ],
  '/providers': env => [
    `${solana(env)} validator hosting providers and where they are`,
    `Every hosting provider ${solana(env)} validators run in, by stake: its validators, its locations on a world map, and how concentrated the stake is.`,
    'Hosting providers'
  ],
  '/client-versions': env => [
    `${solana(env)} validator clients: Agave, Firedancer and Jito versions by stake`,
    `Which client and version every ${solana(env)} validator runs, by stake: how far each client's validators have upgraded.`,
    'Client versions'
  ],
  '/features': env => [
    `${solana(env)} feature gates: activation schedule and status`,
    `Every ${solana(env)} feature gate: pending, scheduled and activated, the activation queue, and the epoch each one activated.`,
    'Feature gates'
  ],
  '/simds': env => [
    `Solana SIMD tracker: every SIMD's status, feature gates and votes`,
    `Solana Improvement Documents (SIMDs) and how each one relates to ${solana(env)} feature gates and governance votes.`,
    'SIMDs'
  ],
  '/pools': env => [
    `${solana(env)} stake pools: stake and validators per pool`,
    `Every ${solana(env)} stake pool, Marinade and the Solana Foundation Delegation Program: how much stake each holds, on how many validators, and which validators it added or dropped.`,
    'Stake pools'
  ],
  '/activity': env => [
    `${solana(env)} validator activity: vote account changes`,
    `Recent ${solana(env)} vote account changes: commission changes, identity rotations, new and closed vote accounts.`,
    'Activity'
  ],
  '/governance': env => [
    `${solana(env)} governance votes: proposals and how every validator voted`,
    `${solana(env)} governance proposals: each one's verdict under its rule, every validator's vote, and stakers' overrides.`,
    'Governance'
  ],
  '/status': env => [
    `${solana(env)} network status: live slots, finality and halts`,
    `What ${solana(env)} is doing now: the latest slots as they happen under Alpenglow, finality, and any outage (halt) and its restart.`,
    'Cluster status'
  ],
  '/usage': env => [
    `Vortex API for developers and AI agents`,
    `Query ${solana(env)} validator data from your code or AI assistant: the free, read-only Vortex API and its llms.txt reference.`,
    'API and AI usage'
  ]
};

/** First path segments the app routes (src/Routes.tsx); anything else 404s.
 *  Keep in step when adding a top-level route. */
export const KNOWN_SECTIONS = new Set([
  '',
  'leaderboards',
  'validators',
  'decentralization',
  'providers',
  'provider',
  'client-versions',
  'cluster-health',
  'features',
  'feature',
  'simds',
  'simd',
  'pools',
  'pool',
  'activity',
  'vote-account-changes',
  'governance',
  'alpenglow',
  'status',
  'live',
  'slot',
  'usage',
  'validator',
  'cluster',
  'vote-stats',
  'vote-history',
  'income'
]);

/** Renamed pages (the app redirects these client-side too). */
export const MOVED: Array<[RegExp, (m: RegExpMatchArray) => string]> = [
  [/^\/leaderboards\/(block-income|income)\/?$/, () => '/leaderboards/fees'],
  [/^\/leaderboards\/production\/?$/, () => '/leaderboards/consensus'],
  [/^\/cluster\/vote-stats\/?$/, () => '/leaderboards/voting'],
  [
    /^\/cluster\/vote-stats\/epoch\/(\d+)\/?$/,
    m => `/leaderboards/voting/epoch/${m[1]}`
  ],
  [/^\/cluster\/income\/?$/, () => '/leaderboards/fees'],
  [/^\/live\/?$/, () => '/status'],
  // The epochs index (single epochs stay /epoch/<n>).
  [/^\/epoch\/?$/, () => '/epochs'],
  [/^\/cluster-health\/?$/, () => '/client-versions'],
  // The migration is over: its pages go to the live Alpenglow page (the
  // share page with a validator: that validator, in worker/seo.ts).
  [/^\/alpenglow(\/.*)?$/, () => '/leaderboards/consensus'],
  [
    /^\/validator\/([^/]+)\/(block-income|income)\/?$/,
    m => `/validator/${m[1]}/fees`
  ],
  [/^\/income\/([^/]+)\/?$/, m => `/validator/${m[1]}/fees`],
  // The consensus record's old URLs: the Voting and Production tabs.
  [
    /^\/validator\/([^/]+)\/consensus(?:\/epoch\/(\d+))?\/blocks\/?$/,
    m => `/validator/${m[1]}/production${m[2] ? `/epoch/${m[2]}` : ''}`
  ],
  [
    /^\/validator\/([^/]+)\/consensus(?:\/epoch\/(\d+))?(?:\/votes)?\/?$/,
    m => `/validator/${m[1]}/voting${m[2] ? `/epoch/${m[2]}` : ''}`
  ]
];

// ------------------------------------------------------------ validators

/** The /validators/status fields the tags use (the app passes what its
 *  directory knows: no stake, client or location). */
export interface ValidatorStatus {
  identity: string;
  voteAccount: string | null;
  info: { name: string | null } | null;
  geo: { country: string | null; city: string | null } | null;
  software: { clientId: string | null; version: string | null } | null;
  stake: {
    activatedStake: number;
    shareOfTotal: number | null;
    delinquent: boolean;
  } | null;
  // What else the summary says, when the API has it (the app passes only
  // the fields above).
  firstEpoch?: number | null;
  firstEpochIsRecordStart?: boolean;
  concentration?: {
    dataCenterStakeShare: number | null;
    dataCenterValidators: number | null;
  } | null;
  voteState?: {
    inflationRewardsCommissionBps: number | null;
    blockRevenueCommissionBps: number | null;
  } | null;
  sfdp?: {
    participant: { state: string | null } | null;
    stake: { effective: number | null } | null;
  } | null;
  doubleZero?: { connected: boolean } | null;
}

export const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
export const sol = (lamports: number) =>
  Math.round(lamports / 1e9).toLocaleString('en-US');

const VALIDATOR_TABS: Array<{
  seg: string;
  name: string;
  title: (n: string) => string;
  about: string;
  testnet: boolean;
}> = [
  {
    seg: '',
    name: 'Overview',
    title: n => `${n}: Solana validator`,
    about:
      'Alpenglow voting and block production, fees, earnings and stake history',
    testnet: true
  },
  {
    seg: 'voting',
    name: 'Voting',
    title: n => `${n}: Alpenglow voting record`,
    about:
      'its Alpenglow voting record: rewards, votes per slot, divergent votes and misses',
    testnet: true
  },
  {
    seg: 'production',
    name: 'Production',
    title: n => `${n}: block production`,
    about:
      'its block production: rewards, produced and skipped leader slots, and voters its blocks leave out',
    testnet: true
  },
  {
    seg: 'network',
    name: 'Network',
    title: n => `${n}: network and latency`,
    about:
      'where it runs, its handoff latency against the network floor by region, and its divergent votes by leader region',
    testnet: true
  },
  {
    seg: 'earnings',
    name: 'Earnings',
    title: n => `${n}: earnings and inflation rewards`,
    about: 'its net earnings and inflation rewards per epoch',
    testnet: true
  },
  {
    seg: 'fees',
    name: 'Fees',
    title: n => `${n}: fees and tips per block`,
    about:
      'the fees and tips its blocks earn, capture against nearby leaders, and skipped slots',
    testnet: false
  },
  {
    seg: 'staking',
    name: 'Staking',
    title: n => `${n}: stake changes and pool holdings`,
    about: 'its stake flows, delegator changes and stake pool holdings',
    testnet: false
  },
  {
    seg: 'votes',
    name: 'Tower voting history',
    title: n => `${n}: TowerBFT voting history`,
    about: 'its TowerBFT-era voting history and ranking, before Alpenglow',
    testnet: true
  }
];

/** metaFor's verdicts besides tags: no such page, or a page with the
 *  default tags (old URLs the app redirects, views without tags). */
export const MISSING = 'missing' as const;
export const PASS = 'pass' as const;
export type Verdict = Meta | typeof MISSING | typeof PASS;

const pct = (x: number) =>
  `${x * 100 >= 10 ? Math.round(x * 100) : +(x * 100).toFixed(2)}%`;

/** The status facts past the first sentence: what it charges, where it
 *  sits, how long it has voted, SFDP and DoubleZero - each only when the
 *  API has it, so every validator's page says something of its own. */
const moreFacts = (s: ValidatorStatus): string[] => {
  const out: string[] = [];
  const v = s.voteState;
  if (v?.inflationRewardsCommissionBps != null) {
    const block =
      v.blockRevenueCommissionBps != null
        ? ` and ${pct(v.blockRevenueCommissionBps / 1e4)} of block revenue`
        : '';
    out.push(
      `It takes ${pct(v.inflationRewardsCommissionBps / 1e4)} commission on inflation rewards${block}.`
    );
  }
  if (s.firstEpoch != null && !s.firstEpochIsRecordStart)
    out.push(`It has voted since epoch ${s.firstEpoch}.`);
  const c = s.concentration;
  if (c?.dataCenterValidators != null && c.dataCenterStakeShare != null)
    out.push(
      c.dataCenterValidators <= 1
        ? `It is the only validator in its data center.`
        : `${c.dataCenterValidators} validators share its data center, holding ${pct(c.dataCenterStakeShare)} of all stake together.`
    );
  const st = s.sfdp?.participant?.state;
  if (st) {
    const fd = s.sfdp?.stake?.effective;
    out.push(
      `Solana Foundation Delegation Program: ${st.toLowerCase()}${fd ? `, with ${sol(fd)} SOL delegated by the Foundation` : ''}.`
    );
  }
  if (s.doubleZero?.connected) out.push(`It is connected to DoubleZero.`);
  return out;
};

const validatorMeta = (
  env: Site,
  address: string,
  rest: string,
  // undefined: the API couldn't be read - the page keeps its default tags
  // (never a noindex an outage put there).
  s: ValidatorStatus | null | undefined
): Verdict => {
  if (s === undefined) return PASS;
  const parts = rest.split('/').filter(Boolean);
  const seg = parts[0] ?? '';
  // The record's old URLs (/consensus[...]) 301 (MOVED) before this, and
  // redirect in the app: no tab of their own.
  const tab = VALIDATOR_TABS.find(t => t.seg === seg);
  if (!tab) return MISSING;
  if (!tab.testnet && isTestnet(env)) return PASS;
  // The tabs' epoch views (voting/epoch/N, votes/epoch/N[/bucket/B]).
  const epoch =
    parts[1] === 'epoch' && /^\d+$/.test(parts[2] ?? '') ? parts[2] : null;
  const bucket =
    epoch && parts[3] === 'bucket' && /^\d+$/.test(parts[4] ?? '')
      ? parts[4]
      : null;
  if (parts.length > (bucket ? 5 : epoch ? 3 : 1)) return MISSING;

  const vote = s?.voteAccount ?? address;
  // A validator that publishes no on-chain name: "Validator AbCd…wxyz".
  const named = !!s?.info?.name?.trim();
  const name = named ? s!.info!.name!.trim() : `Validator ${short(vote)}`;
  const base = `/validator/${vote}`;
  const tabPath = tab.seg ? `${base}/${tab.seg}` : base;
  const facts: string[] = [];
  if (s?.stake) {
    const share =
      s.stake.shareOfTotal != null
        ? ` (${(s.stake.shareOfTotal * 100).toFixed(2)}% of all stake)`
        : '';
    const client = s.software?.clientId
      ? `, running ${s.software.clientId}${s.software.version ? ` ${s.software.version}` : ''}`
      : '';
    const where = s.geo?.country
      ? ` in ${s.geo.city ? `${s.geo.city}, ` : ''}${s.geo.country}`
      : '';
    const subject = named
      ? `${name} is a ${solana(env)} validator with`
      : `This ${solana(env)} validator publishes no name. It has`;
    facts.push(
      `${subject} ${sol(s.stake.activatedStake)} SOL staked${share}${client}${where}.${s.stake.delinquent ? ' It is currently delinquent.' : ''}`
    );
  }
  if (s) facts.push(...moreFacts(s));
  facts.push(`Identity ${s?.identity ?? 'unknown'}, vote account ${vote}.`);
  const title =
    (named || tab.seg
      ? tab.title(name)
      : `${solana(env)} validator ${short(vote)}`) +
    (epoch ? ` (epoch ${epoch}${bucket ? `, bucket ${bucket}` : ''})` : '');
  const description = `${facts[0] ?? `${name} is a ${solana(env)} validator.`} On Vortex: ${tab.about}${epoch ? ` in epoch ${epoch}` : ''}.`;
  return {
    title,
    description,
    canonical: epoch
      ? `${tabPath}/epoch/${epoch}${bucket ? `/bucket/${bucket}` : ''}`
      : tabPath,
    h1: name,
    facts,
    crumbs: [
      HOME,
      { name: 'Validators', path: '/validators' },
      { name, path: base },
      ...(tab.seg ? [{ name: tab.name, path: tabPath }] : [])
    ],
    links: VALIDATOR_TABS.filter(t => t.testnet || !isTestnet(env)).map(t => ({
      name: `${name}: ${t.name}`,
      path: t.seg ? `${base}/${t.seg}` : base
    })),
    // A key the live directory doesn't know (a validator that left, or a
    // typo) still renders its stored history in the app: keep it out of
    // the index but serve it.
    // The TowerBFT history stays out of search too (Justin, 2026-12-25):
    // crawlers rendering it were ~3,700 visitors a day of API load
    // (robots.txt disallows /validator/*/votes/ as well).
    noindex: !s || tab.seg === 'votes',
    // Per-epoch views (hundreds per validator) and the TowerBFT history:
    // served and followed, but the tab itself is what ranks.
    archive: !!epoch || tab.seg === 'votes'
  };
};

// ----------------------------------------------------------------- pools

/** The /pool fields the tags use. */
export interface PoolFacts {
  name: string;
  fullName: string | null;
  stake: number;
  info: { description: string | null } | null;
}

/** "Jito Staked SOL (JitoSOL)", "JitoSOL", or for a pool known only by
 *  its address, "Stake pool 6K1A…wxyz". */
export const poolLabel = (name: string, fullName: string | null) =>
  fullName && fullName !== name
    ? `${fullName} (${name})`
    : BASE58.test(name)
      ? `Stake pool ${short(name)}`
      : name;

const poolMeta = (
  env: Site,
  name: string,
  p: PoolFacts | null | undefined
): Verdict => {
  if (p === undefined) return PASS;
  const label = poolLabel(p?.name ?? name, p?.fullName ?? null);
  // A pool known only by its address reads as one, not as a name.
  const byAddress = BASE58.test(p?.name ?? name);
  const path = `/pool/${encodeURIComponent(p?.name ?? name)}`;
  const facts = p
    ? [
        `${label} holds ${sol(p.stake)} SOL of ${solana(env)} stake.`,
        ...(p.info?.description ? [p.info.description] : [])
      ]
    : [];
  return {
    title: byAddress
      ? `${solana(env)} stake pool ${short(p?.name ?? name)}: validators and stake`
      : `${label}: ${solana(env)} stake pool validators and stake`,
    description: `${facts[0] ?? `${label} on ${solana(env)}.`} Every validator it stakes to, and which it added, dropped or moved stake on, per epoch.`,
    canonical: path,
    h1: label,
    facts,
    crumbs: [
      HOME,
      { name: 'Stake pools', path: '/pools' },
      { name: label, path }
    ],
    noindex: !p
  };
};

// --------------------------------------------------- SIMDs and features

export type ClusterName = 'mainnet-beta' | 'testnet' | 'devnet';
export const CLUSTERS: ClusterName[] = ['mainnet-beta', 'testnet', 'devnet'];

/** The /feature `feature` fields the tags use. */
export interface FeatureFacts {
  id: string;
  name: string | null;
  title: string | null;
  simds: number[];
  minVersions: Record<string, string[]> | null;
  clusters: Partial<
    Record<
      ClusterName,
      {
        status: 'active' | 'queued' | 'inactive' | 'skipped';
        epoch: number | null;
        queuePosition: number | null;
      }
    >
  >;
  requires?: Array<{ id: string; name: string | null }>;
  links?: { introducedIn?: { repo: string; pr: number } | null } | null;
}

/** What /epoch?epoch=<n> says of an epoch (times in unix seconds). */
export interface EpochFacts {
  epoch: number;
  complete: boolean;
  startTime: number | null;
  endTime: number | null;
}

/** "Nov 17, 2026", in UTC. */
const utcDay = (t: number) =>
  new Date(t * 1000).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC'
  });

/** When an epoch ran, for copy: "Nov 17 to Nov 18, 2026", "started
 *  Nov 19, 2026", or null when the API has no times. */
const epochDates = (e: EpochFacts | null | undefined) => {
  if (!e?.startTime) return null;
  const a = utcDay(e.startTime);
  if (!e.complete || !e.endTime) return `started ${a}`;
  const b = utcDay(e.endTime);
  if (a === b) return a;
  const [ay, by] = [a.slice(-4), b.slice(-4)];
  return ay === by ? `${a.slice(0, -6)} to ${b}` : `${a} to ${b}`;
};

/** The /simd fields the tags use. */
export interface SimdFacts {
  simd: {
    simd: number;
    title: string | null;
    inRepo: boolean;
    repoStatus: string | null;
    status: string | null;
    authors: string[] | null;
    kind: string | null;
    category: string | null;
    gates: Array<{ id: string; name: string | null; role: string }>;
    rollup: Partial<
      Record<
        ClusterName,
        {
          stage: 'noGate' | 'pending' | 'partial' | 'active';
          gates: number;
          active: number;
          queued: number;
          nextQueuePosition: number | null;
          firstActivationEpoch: number | null;
          lastActivationEpoch: number | null;
        }
      >
    >;
  };
}

/** A /simd/:simd param as the app reads it ("512", "0512", "SIMD-0512"),
 *  or null when it isn't a SIMD number. */
export const simdNumber = (param: string) => {
  const n = Number(param.replace(/^simd-?/i, ''));
  return param && Number.isInteger(n) && n >= 0 ? n : null;
};

/** A SIMD's title without a leading "SIMD-0082:" (a PR-only SIMD's title
 *  is its PR's, which often repeats the number). */
export const cleanSimdTitle = (t: string | null | undefined) =>
  t?.replace(/^SIMD[-\s]?\d+\s*[:\-–]\s*/i, '').trim() || null;

export const simdLabel = (n: number) => `SIMD-${String(n).padStart(4, '0')}`;

/** "Active on mainnet-beta (epoch 1028) and testnet (epoch 977); #1 in
 *  devnet's activation queue." from a feature's per-cluster state. */
const featureStatus = (f: FeatureFacts) => {
  const active: string[] = [];
  const rest: string[] = [];
  for (const c of CLUSTERS) {
    const st = f.clusters[c];
    if (!st) continue;
    if (st.status === 'active')
      active.push(st.epoch != null ? `${c} (epoch ${st.epoch})` : c);
    else if (st.status === 'queued')
      rest.push(`queued on ${c}, activating at the next epoch boundary`);
    else if (st.status === 'inactive' && st.queuePosition != null)
      rest.push(`#${st.queuePosition} in ${c}'s activation queue`);
    else if (st.status === 'inactive') rest.push(`not active on ${c}`);
    else rest.push(`not planned for ${c}`);
  }
  const join = (xs: string[]) =>
    xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : xs[0];
  const parts = [
    ...(active.length ? [`active on ${join(active)}`] : []),
    ...rest
  ];
  if (!parts.length) return '';
  const t = parts.join('; ');
  return `${t[0].toUpperCase()}${t.slice(1)}.`;
};

const CLIENT_NAMES: Record<string, string> = {
  agave: 'Agave',
  firedancer: 'Firedancer',
  frankendancer: 'Frankendancer',
  jito: 'Jito-Solana'
};

/** `f`: null when the API doesn't know the id (404: the page 404s),
 *  undefined when it couldn't be read (default tags). */
const featureMeta = (
  env: Site,
  id: string,
  f: FeatureFacts | null | undefined
): Verdict => {
  if (f === null) return MISSING;
  if (f === undefined) return PASS;
  const path = `/feature/${id}`;
  const label = f?.title?.trim() || f?.name?.trim() || short(id);
  const facts: string[] = [];
  if (f) {
    const status = featureStatus(f);
    if (status) facts.push(status);
    const mins = Object.entries(f.minVersions ?? {})
      .filter(([, v]) => v.length)
      .map(([c, v]) => `${CLIENT_NAMES[c] ?? c} ${v.join(' / ')}`);
    if (mins.length) facts.push(`Minimum versions: ${mins.join(', ')}.`);
    const pr = f.links?.introducedIn;
    if (pr) facts.push(`Introduced in ${pr.repo} PR #${pr.pr}.`);
  }
  facts.push(`Feature id ${id}.`);
  return {
    title: `${label}: Solana feature gate`,
    description: `Solana feature gate ${label}. ${facts.join(' ')}`,
    canonical: path,
    h1: label,
    facts,
    crumbs: [
      HOME,
      { name: 'Feature gates', path: '/features' },
      { name: label, path }
    ],
    links: f
      ? [
          ...f.simds.map(n => ({ name: simdLabel(n), path: `/simd/${n}` })),
          ...(f.requires ?? []).map(r => ({
            name: `Requires: ${r.name ?? short(r.id)}`,
            path: `/feature/${r.id}`
          }))
        ]
      : undefined,
    linksTitle: 'Related'
  };
};

/** One sentence over every cluster, clusters in the same state named
 *  together: "2 of 5 gates active on mainnet-beta, testnet and devnet." */
const simdRollup = (s: SimdFacts['simd']) => {
  const groups = new Map<string, string[]>();
  for (const c of CLUSTERS) {
    const r = s.rollup[c];
    if (!r || r.stage === 'noGate') continue;
    const gates =
      r.gates === 1 ? 'its feature gate is' : `its ${r.gates} gates are`;
    const phrase =
      r.stage === 'active'
        ? `active on {c}${r.lastActivationEpoch != null ? ` since epoch ${r.lastActivationEpoch}` : ''}`
        : r.stage === 'partial'
          ? `${r.active} of ${r.gates} gates active on {c}`
          : r.queued
            ? 'queued on {c}, activating at the next epoch boundary'
            : r.nextQueuePosition != null
              ? `${gates} not active on {c} yet (#${r.nextQueuePosition} in the queue)`
              : `${gates} not active on {c} yet`;
    groups.set(phrase, [...(groups.get(phrase) ?? []), c]);
  }
  if (!groups.size) return 'No feature gate implements it.';
  const join = (xs: string[]) =>
    xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : xs[0];
  const t = [...groups]
    .map(([phrase, cs]) => phrase.replace('{c}', join(cs)))
    .join('; ');
  return `${t[0].toUpperCase()}${t.slice(1)}.`;
};

/** `d`: null for a number no proposal, PR or gate has (the API's 404: the
 *  page 404s), undefined when it couldn't be read (default tags). */
const simdMeta = (
  env: Site,
  n: number,
  d: SimdFacts | null | undefined
): Verdict => {
  if (d === null) return MISSING;
  if (d === undefined) return PASS;
  const path = `/simd/${n}`;
  const s = d?.simd;
  const title = cleanSimdTitle(s?.title);
  const label = title ? `${simdLabel(n)}: ${title}` : simdLabel(n);
  const facts: string[] = [];
  if (s) {
    const what = [s.kind, s.category].filter(Boolean).join(' ');
    const by = s.authors?.length ? ` by ${s.authors.join(', ')}` : '';
    const status =
      s.status === 'superseded' || s.status === 'closed'
        ? `; its proposal was ${s.status === 'superseded' ? 'superseded' : 'closed unmerged'}`
        : s.repoStatus
          ? `; proposal status ${s.repoStatus}`
          : !s.inRepo
            ? '; proposed in an open pull request'
            : '';
    facts.push(
      `${simdLabel(n)} (SIMD ${n}${title ? `, ${title}` : ''}) is a ${what ? `${what} ` : ''}Solana Improvement Document${by}${status}.`
    );
    facts.push(simdRollup(s));
  }
  return {
    title: `Solana ${label}: status and activation`,
    description: `${facts.join(' ') || `${simdLabel(n)} (SIMD ${n}): Solana Improvement Document.`}${s?.gates.length ? ' Its feature gates on mainnet-beta, testnet and devnet, and its history.' : ''}`,
    canonical: path,
    h1: label,
    facts: facts.length ? facts : undefined,
    crumbs: [
      HOME,
      { name: 'SIMDs', path: '/simds' },
      { name: simdLabel(n), path }
    ],
    links: s?.gates.map(g => ({
      name: `${g.role === 'simd' ? 'Feature gate' : 'Related gate'}: ${g.name ?? short(g.id)}`,
      path: `/feature/${g.id}`
    })),
    linksTitle: 'Feature gates'
  };
};

// ----------------------------------------------------------------- meta

/** What a page needs fetched before its tags can be built. */
export const factsNeeded = (
  pathname: string
): {
  validator?: string;
  pool?: string;
  feature?: string;
  simd?: number;
  currentEpoch?: true;
  epoch?: number;
} => {
  const e = pathname.match(/^\/epoch\/(0|[1-9]\d*)\/?$/);
  if (e) return { currentEpoch: true, epoch: Number(e[1]) };
  if (/^\/epochs\/?$/.test(pathname)) return { currentEpoch: true };
  let m = pathname.match(/^\/validator\/([^/]+)/);
  if (m && BASE58.test(m[1])) return { validator: m[1] };
  m = pathname.match(/^\/feature\/([^/]+)\/?$/);
  if (m && BASE58.test(m[1])) return { feature: m[1] };
  m = pathname.match(/^\/simd\/([^/]+)\/?$/);
  const n = m ? simdNumber(m[1]) : null;
  if (n != null) return { simd: n };
  m = pathname.match(/^\/pool\/([^/]+)\/?$/);
  if (m) return { pool: decodeURIComponent(m[1]) };
  return {};
};

/** The page's tags: Meta, MISSING (no such page: 404) or PASS (a page with
 *  the default tags). `facts` holds what factsNeeded asked for (null when
 *  the API doesn't know it). */
export const pageMeta = (
  env: Site,
  pathname: string,
  search: string,
  facts: {
    validator?: ValidatorStatus | null;
    pool?: PoolFacts | null;
    feature?: FeatureFacts | null;
    simd?: SimdFacts | null;
    /** The epoch in progress. */
    currentEpoch?: number | null;
    epoch?: EpochFacts | null;
  }
): Verdict => {
  const path = pathname.replace(/\/+$/, '') || '/';
  const seg = path.split('/');
  // A stake account: staging only too.
  if (seg[1] === 'stake') {
    if (path === '/stake')
      return env.SITE !== 'staging'
        ? MISSING
        : {
            title: `${solana(env)} stake explorer`,
            description: `Look up any ${solana(env)} stake account, staker, withdrawer or validator, with its history every epoch.`,
            canonical: path,
            crumbs: [HOME, { name: 'Stake Explorer', path }],
            archive: false
          };
    const v = path.match(/^\/stake\/vote\/([1-9A-HJ-NP-Za-km-z]{32,44})$/);
    if (v && env.SITE === 'staging')
      return {
        title: `${solana(env)} vote account ${short(v[1])}: stake and delegations`,
        description: `${solana(env)} vote account ${v[1]}: its stake, delegators and commission every epoch, and every delegation with what changed.`,
        canonical: path,
        crumbs: [
          HOME,
          { name: 'Stake Explorer', path: '/stake' },
          { name: short(v[1]), path }
        ],
        archive: true
      };
    const au = path.match(
      /^\/stake\/authority\/([1-9A-HJ-NP-Za-km-z]{32,44})$/
    );
    if (au)
      return env.SITE !== 'staging'
        ? MISSING
        : {
            title: `${solana(env)} stake authority ${short(au[1])}`,
            description: `${solana(env)} stake authority ${au[1]}: the stake accounts it is the withdrawer, staker or custodian of, their stake and rewards every epoch, and the validators they delegate to.`,
            canonical: path,
            crumbs: [
              HOME,
              { name: 'Stake Explorer', path: '/stake' },
              { name: short(au[1]), path }
            ],
            archive: true
          };
    const m = path.match(/^\/stake\/account\/([1-9A-HJ-NP-Za-km-z]{32,44})$/);
    if (env.SITE !== 'staging' || !m) return MISSING;
    return {
      title: `${solana(env)} stake account ${short(m[1])}`,
      description: `${solana(env)} stake account ${m[1]}: the validators it delegated to, its stake and rewards every epoch, and its authorities.`,
      canonical: path,
      crumbs: [HOME, { name: short(m[1]), path }],
      archive: true
    };
  }
  // Epochs: an index and one page per epoch, indexed (a past epoch's page
  // is fixed and citable). Live where epochPages says so.
  if (path === '/epochs') {
    if (!epochPages(env)) return MISSING;
    const b = new URLSearchParams(search).get('before');
    const before = b && /^[1-9]\d*$/.test(b) ? Number(b) : null;
    const current = facts.currentEpoch;
    // A page past the newest is the first page.
    const paged = before != null && (current == null || before <= current);
    const top = paged ? before! - 1 : current;
    return {
      title: paged
        ? `${solana(env)} epochs ${Math.max(0, before! - EPOCHS_PAGE)} to ${before! - 1}`
        : `${solana(env)} epochs: every epoch's stake, validators and feature activations`,
      description: `Every ${solana(env)} epoch, newest first, each with its own page: total stake, staked validators, Nakamoto coefficient, staking rewards and the feature gates it activated.`,
      canonical: paged ? `${path}?before=${before}` : path,
      crumbs: [HOME, { name: 'Epochs', path }],
      archive: false,
      lists:
        top == null
          ? undefined
          : [
              {
                title: 'Epochs',
                items: Array.from(
                  { length: Math.min(EPOCHS_PAGE, top + 1) },
                  (_, i) => ({
                    name: `Epoch ${top - i}`,
                    path: `/epoch/${top - i}`,
                    note: top - i === current ? 'in progress' : undefined
                  })
                )
              },
              {
                title: 'More epochs',
                items: [
                  ...(paged
                    ? [
                        {
                          name: 'Newer epochs',
                          path:
                            before! + EPOCHS_PAGE > current!
                              ? path
                              : `${path}?before=${before! + EPOCHS_PAGE}`
                        }
                      ]
                    : []),
                  ...(top + 1 > EPOCHS_PAGE
                    ? [
                        {
                          name: 'Older epochs',
                          path: `${path}?before=${top + 1 - EPOCHS_PAGE}`
                        }
                      ]
                    : [])
                ]
              }
            ].filter(l => l.items.length)
    };
  }
  if (seg[1] === 'epoch') {
    const m = path.match(/^\/epoch\/(0|[1-9]\d*)$/);
    if (!epochPages(env) || !m) return MISSING;
    const n = Number(m[1]);
    const current = facts.currentEpoch;
    // Epochs that haven't started have no page.
    if (current != null && n > current) return MISSING;
    const when = epochDates(facts.epoch);
    const progress = n === current ? 'in progress' : null;
    const aside = [when, progress].filter(Boolean).join(', ');
    return {
      title: `${solana(env)} epoch ${n}: stake, validators and feature activations`,
      description: `${solana(env)} epoch ${n}${aside ? ` (${aside})` : ''}: total stake, staked validators, Nakamoto coefficient, staking rewards, the largest validators with their commission, feature gates activated and validator activity.`,
      canonical: path,
      crumbs: [
        HOME,
        { name: 'Epochs', path: '/epochs' },
        { name: `Epoch ${n}`, path }
      ],
      archive: false,
      lists: [
        {
          title: 'Nearby epochs',
          items: [
            ...(n > 0
              ? [{ name: `Epoch ${n - 1}`, path: `/epoch/${n - 1}` }]
              : []),
            ...(current != null && n < current
              ? [{ name: `Epoch ${n + 1}`, path: `/epoch/${n + 1}` }]
              : []),
            { name: 'All epochs', path: '/epochs' }
          ]
        }
      ]
    };
  }
  // Boundary Replay: a staging-only page too.
  if (path === '/replay')
    return env.SITE !== 'staging'
      ? MISSING
      : {
          title: `${solana(env)} epoch boundary replay`,
          description: `How far vortex-replay has got replaying and checking ${solana(env)}'s epoch boundaries.`,
          canonical: path,
          crumbs: [HOME, { name: 'Boundary Replay', path }],
          archive: false
        };
  // Block Builders: a staging-only page (src/Routes.tsx) - unknown elsewhere.
  if (seg[1] === 'block-builders') {
    const m = path.match(/^\/block-builders(?:\/epoch\/(\d+))?$/);
    if (env.SITE !== 'staging' || !m) return MISSING;
    const base = { name: 'Block Builders', path: '/block-builders' };
    return {
      title: m[1]
        ? `${solana(env)} block builders, epoch ${m[1]}`
        : `${solana(env)} block builders: income per block and builder fees`,
      description: `How each ${solana(env)} block builder's blocks pay the leader${m[1] ? ` in epoch ${m[1]}` : ''}: base fees, priority fees and Jito tips per block built, share of blocks, and what each builder collects in fees.`,
      canonical: path,
      crumbs: m[1]
        ? [HOME, base, { name: `Epoch ${m[1]}`, path }]
        : [HOME, base],
      archive: !!m[1]
    };
  }
  // Cluster Health: a staging-only mockup (src/Routes.tsx).
  if (path === '/health')
    return env.SITE !== 'staging'
      ? MISSING
      : {
          title: `${solana(env)} cluster health: consensus by cohort`,
          description: `The ${solana(env)} cluster's consensus over the last minutes to hours - skip rate and causes, fast finalization, lag - split by builder, client, provider and DoubleZero.`,
          canonical: path,
          crumbs: [HOME, { name: 'Cluster Health', path }]
        };
  if (!KNOWN_SECTIONS.has(seg[1] ?? '')) return MISSING;

  const fixed = STATIC[path];
  if (fixed) {
    if (isTestnet(env) && MAINNET_ONLY.has(path)) return PASS;
    const [title, description, crumb] = fixed(env);
    // The consensus board's views are different content: keep ?view=.
    const view = new URLSearchParams(search).get('view');
    const canonical =
      path === '/leaderboards/consensus' && view && /^[a-z]+$/.test(view)
        ? `${path}?view=${view}`
        : path;
    return {
      title,
      description,
      canonical,
      crumbs: path === '/' ? undefined : [HOME, { name: crumb, path }],
      archive: ARCHIVE.has(path)
    };
  }

  let m: RegExpMatchArray | null;
  if ((m = path.match(/^\/validator\/([^/]+)(\/.*)?$/))) {
    if (!BASE58.test(m[1])) return MISSING;
    return validatorMeta(env, m[1], m[2] ?? '', facts.validator);
  }
  if ((m = path.match(/^\/leaderboards\/consensus\/epoch\/(\d+)$/))) {
    const [t, d, c] = STATIC['/leaderboards/consensus'](env);
    return {
      title: `${t}, epoch ${m[1]}`,
      description: `${d.replace(/ for the current epoch and past ones\.$/, '')} in epoch ${m[1]}.`,
      canonical: path,
      crumbs: [
        HOME,
        { name: c, path: '/leaderboards/consensus' },
        { name: `Epoch ${m[1]}`, path }
      ],
      // Hundreds of near-identical epoch pages nobody searches for: the
      // current board ranks, these pass their links on.
      archive: true
    };
  }
  if ((m = path.match(/^\/leaderboards\/voting\/epoch\/(\d+)$/))) {
    return {
      title: `${solana(env)} TowerBFT voting leaderboard, epoch ${m[1]}`,
      description: `Every ${solana(env)} validator's TowerBFT voting in epoch ${m[1]}: vote accuracy and latency, ranked.`,
      canonical: path,
      crumbs: [
        HOME,
        { name: 'Voting (Tower)', path: '/leaderboards/voting' },
        { name: `Epoch ${m[1]}`, path }
      ],
      archive: true
    };
  }
  // SFDP Exits: a staging-only page (src/Routes.tsx) - unknown elsewhere.
  if (path === '/pool/SFDP/exits')
    return env.SITE !== 'staging'
      ? MISSING
      : {
          title: `${solana(env)} SFDP exits: who the program stopped delegating to`,
          description: `Every validator the Solana Foundation Delegation Program stopped delegating to in its last 50 epochs: when, how often, whether it came back, and which published exit rules fit.`,
          canonical: path,
          crumbs: [
            HOME,
            { name: 'Stake pools', path: '/pools' },
            { name: 'SFDP', path: '/pool/SFDP' },
            { name: 'Exits', path }
          ]
        };
  if (isTestnet(env) && /^\/(pool|governance)\//.test(path)) return PASS;
  if ((m = path.match(/^\/pool\/([^/]+)$/)))
    return poolMeta(env, decodeURIComponent(m[1]), facts.pool);
  if ((m = path.match(/^\/provider\/([a-z0-9-]+)$/i))) {
    // The name from the slug ("uab-cherry-servers": "Uab Cherry Servers",
    // close enough for a title).
    const name = /^(?:as)?\d+$/i.test(m[1])
      ? `AS${m[1].replace(/^as/i, '')}`
      : m[1].replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    return {
      title: `${name}: ${solana(env)} validators by location`,
      description: `The ${solana(env)} validators hosted with ${name}: its locations on a world map, and each one's validators and stake.`,
      canonical: path,
      crumbs: [
        HOME,
        { name: 'Hosting providers', path: '/providers' },
        { name, path }
      ]
    };
  }
  if ((m = path.match(/^\/simd\/([^/]+)$/))) {
    const n = simdNumber(m[1]);
    return n == null ? MISSING : simdMeta(env, n, facts.simd);
  }
  if ((m = path.match(/^\/feature\/([^/]+)$/)))
    return BASE58.test(m[1]) ? featureMeta(env, m[1], facts.feature) : MISSING;
  if ((m = path.match(/^\/governance\/([^/]+)$/)) && BASE58.test(m[1])) {
    return {
      title: `${solana(env)} governance proposal ${short(m[1])}`,
      description: `${solana(env)} governance proposal ${m[1]}: its verdict under its rule, every validator's vote, and stakers' overrides.`,
      canonical: path,
      crumbs: [
        HOME,
        { name: 'Governance', path: '/governance' },
        { name: short(m[1]), path }
      ]
    };
  }
  if ((m = path.match(/^\/slot\/(\d+)$/))) {
    return {
      title: `${solana(env)} slot ${m[1]}`,
      description: `What happened in ${solana(env)} slot ${m[1]}: its block or skip, its votes and certificates, and who was left out.`,
      canonical: path,
      // Not for search (robots.txt disallows /slot/ too).
      noindex: true
    };
  }
  // A route the app serves that has no tags of its own (legacy redirects
  // handled client-side, detail views): the default tags.
  return PASS;
};
