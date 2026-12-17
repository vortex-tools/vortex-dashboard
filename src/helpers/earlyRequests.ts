/**
 * A page's main API requests, started from index.html before the app's
 * code has loaded (vite.config's earlyApi compiles this file into an
 * inline script). Opened directly - a link, a bookmark, a refresh - a
 * page otherwise asks for its data only once its code is in and it has
 * mounted, which is most of a second in; getJson (helpers/http) takes a
 * request started here when the page asks for the same URL.
 *
 * Self-contained (no imports), so the inline script can be built from
 * it. Keep each page's list in step with what the page requests on load:
 * a request nobody takes is wasted, and scripts/audit-requests.mjs flags
 * one (window.vxEarly.reqs left over).
 */

type Params = Record<string, string | number>;
type Req = [path: string, params?: Params];

/** A request's identity: its URL with the query sorted. */
export const requestKey = (url: URL | string) => {
  const u = new URL(url);
  u.searchParams.sort();
  return u.toString();
};

/** Where the app keeps its last /epochs/current and /validators, per
 *  API (the provider reads and writes them). */
export const epochCacheKey = (api: string) => `vx-epoch-current:${api}`;
export const directoryCacheKey = (api: string) => `vx-validators:${api}`;

type SavedEpoch = {
  epoch: number;
  cluster?: string | null;
  progress: {
    estimatedEndTime?: number | null;
    slotSeconds?: number | null;
    slotsInEpoch: number;
    readAt?: number | null;
  } | null;
};

const BOUNDARY_MARGIN_S = 120;

/** The epoch now, from a saved /epochs/current: null near a boundary
 *  (or too long since), where the guess could be wrong. */
export const predictEpoch = (
  saved: SavedEpoch,
  nowS: number
): number | null => {
  const p = saved.progress;
  if (!p?.estimatedEndTime || !p.slotSeconds) return null;
  const length = p.slotsInEpoch * p.slotSeconds;
  if (!(length > 0)) return null;
  // The estimate drifts with slot time: widen the margin with its age.
  const margin =
    BOUNDARY_MARGIN_S + 0.02 * Math.max(0, nowS - (p.readAt ?? nowS));
  const since = nowS - p.estimatedEndTime;
  const passed = since < 0 ? 0 : 1 + Math.floor(since / length);
  if (passed > 3) return null;
  // Distance to the nearest epoch boundary.
  const toEnd = p.estimatedEndTime + passed * length - nowS;
  const fromStart = length - toEnd;
  if (Math.min(toEnd, fromStart) < margin) return null;
  return saved.epoch + passed;
};

type Known = {
  /** The epoch in progress, if it can be told without asking. */
  epoch: number | null;
  /** The saved cluster is testnet (useCluster's isTestnet). */
  testnet: boolean;
  /** A validator address (node or vote) to its node and vote keys, from
   *  the saved directory. */
  validator: (address: string) => { identity: string; voteKey: string } | null;
};

const PRODUCERS = { minLeaderSlots: 1, sortBy: 'scoredInclusion' };

/** The validator tabs' requests, by tab (the path after the address). */
const validatorTab = (
  tab: string,
  v: { identity: string; voteKey: string },
  epoch: number | null,
  testnet: boolean
): Req[] => {
  const { identity, voteKey } = v;
  const e = epoch;
  const participation: Req = ['/epochs/participation', { voteKey, limit: 30 }];
  const byEpoch = (reqs: Array<Req | false>): Req[] =>
    reqs.filter((r): r is Req => !!r);
  switch (tab) {
    case '':
      return byEpoch([
        ['/validators/vote-account-changes', { identity, limit: 128 }],
        ['/validators/status', { identity }],
        ['/validators/stake', { identity }],
        ['/epochs/earnings', { identity, limit: 30 }],
        participation,
        ['/epochs/production', { voteKey, limit: 30, ...PRODUCERS }],
        ['/validators/host-changes', { identity, limit: 100 }],
        ['/validators/pace', { voteKey, limit: 30 }],
        // Governance is mainnet's (testnet has none).
        !testnet && ['/validators/governance', { identity }],
        !testnet && ['/governance/proposals'],
        ['/epochs/leaderboard/income']
      ]);
    case 'voting':
      return byEpoch([
        participation,
        // Its slot times come from the earnings rows (not on testnet).
        !testnet && ['/epochs/earnings', { identity, limit: 30 }],
        e != null && ['/epochs/participation/history', { voteKey, epoch: e }],
        e != null && ['/epochs/cluster/history', { epoch: e }],
        e != null && ['/epochs/leader-schedule', { epoch: e }],
        e != null && ['/epochs/leaderboard/participation', { epoch: e }],
        e != null && [
          '/epochs/leaderboard/producers',
          { epoch: e, ...PRODUCERS }
        ],
        e != null && ['/epochs/participation/misses', { voteKey, epoch: e }],
        e != null && ['/validators/geo', { epoch: e }]
      ]);
    case 'production':
      return byEpoch([
        participation,
        e != null && ['/epochs/production/omissions', { voteKey, epoch: e }],
        e != null && ['/validators/geo', { epoch: e }],
        e != null && ['/epochs/leader-schedule', { epoch: e }],
        e != null && [
          '/epochs/production/windows',
          { voteKey, epoch: e, limit: 10 }
        ],
        e != null && ['/epochs/leaderboard/participation', { epoch: e }],
        e != null && [
          '/epochs/leaderboard/producers',
          { epoch: e, ...PRODUCERS }
        ]
      ]);
    case 'network':
      return byEpoch([
        participation,
        ['/validators/host-changes', { identity, limit: 100 }],
        e != null && ['/epochs/participation/history', { voteKey, epoch: e }],
        e != null && ['/epochs/cluster/history', { epoch: e }],
        e != null && ['/epochs/leader-schedule', { epoch: e }],
        e != null && ['/epochs/leaderboard/participation', { epoch: e }],
        e != null && [
          '/epochs/leaderboard/producers',
          { epoch: e, ...PRODUCERS }
        ],
        e != null && ['/validators/geo', { epoch: e }],
        e != null && [
          '/epochs/production/windows',
          { voteKey, epoch: e, limit: 10 }
        ]
      ]);
    case 'earnings':
      return [
        ['/validators/status', { identity }],
        ['/validators/vote-account-changes', { identity, limit: 128 }],
        ['/epochs/earnings', { identity, limit: 30 }],
        ['/validators/tips', { voteKey, limit: 10 }],
        participation
      ];
    case 'fees':
    case 'block-income':
    case 'income':
      return [
        ['/epochs/income', { identity: '1'.repeat(32), limit: 100 }],
        ['/epochs/income', { identity, limit: 100 }]
      ];
    case 'staking':
      return [
        ['/validators/status', { identity }],
        ['/validators/stake', { identity }],
        ['/validators/delegators', { identity, limit: 100 }],
        ['/validators/stake-changes', { identity, limit: 50 }]
      ];
    default:
      return [];
  }
};

/** A page's main requests on load, from its path (and query), with what
 *  can be known before the app runs. Pages not listed start nothing. */
export const pageRequests = (
  path: string,
  search: string,
  known: Known
): Req[] => {
  const e = known.epoch;
  const m = (re: RegExp) => path.match(re);
  let r: RegExpMatchArray | null;
  if (path === '/')
    return [
      ['/validators/status/summary'],
      ['/cluster/versions', { epochs: 10, top: 50 }],
      ['/cluster/versions', { view: 'families', epochs: 100 }],
      ['/features'],
      ...(known.testnet ? [] : ([['/governance/proposals']] as Req[])),
      ['/announcements', { limit: 100 }],
      ['/cluster/throughput', { window: '6h' }],
      ['/cluster/blocks', { window: '6h', bucket: '30s' }],
      ['/cluster/blocks/recent', { slots: 1024 }]
    ];
  if ((r = m(/^\/validator\/([^/]+)\/?(.*?)\/?$/))) {
    const v = known.validator(decodeURIComponent(r[1]));
    if (!v) return [];
    const [, tab = '', , epoch] =
      r[2].match(/^([a-z-]*)(\/epoch\/(\d+))?$/) ?? [];
    return validatorTab(tab, v, epoch ? Number(epoch) : e, known.testnet);
  }
  if ((r = m(/^\/pool\/([^/]+)\/?$/)))
    return [['/pool', { name: decodeURIComponent(r[1]), limit: 20 }]];
  if (path === '/pools') return [['/pools']];
  if ((r = m(/^\/leaderboards\/consensus(?:\/epoch\/(\d+))?\/?$/))) {
    const epoch = r[1] ? Number(r[1]) : e;
    return epoch == null
      ? []
      : [
          ['/epochs/leaderboard/participation', { epoch }],
          ['/epochs/leaderboard/producers', { epoch, ...PRODUCERS }]
        ];
  }
  if (path === '/leaderboards/fees') return [['/epochs/leaderboard/income']];
  if (path === '/validators')
    return [
      ['/validators/status/summary'],
      ...(e != null
        ? [['/epochs/leaderboard/participation', { epoch: e }] as Req]
        : [])
    ];
  if (path === '/client-versions')
    return [
      ['/cluster/versions', { epochs: 10, top: 50 }],
      ['/validators/status/summary'],
      ['/cluster/versions/timeline', { epochs: 3, bucketMins: 60 }]
    ];
  if (path === '/features') return [['/features'], ['/features/upcoming']];
  if (path === '/decentralization')
    return [['/cluster/distribution'], ['/validators/status/summary']];
  if (path === '/providers') return [['/validators/geo']];
  // Its filters live in the query: only the plain page.
  if (path === '/activity' && !search)
    return [['/cluster/activity', { epochs: 3 }]];
  if (path === '/governance') return [['/governance/proposals']];
  if (path === '/simds') return [['/simds']];
  if (path === '/status')
    return [
      ['/consensus/live', { limit: 32 }],
      ['/announcements', { limit: 100 }],
      ['/validators/geo']
    ];
  return [];
};

/** What index.html started, for getJson to take (once each). */
export type EarlyStore = {
  at: number;
  reqs: Record<string, Promise<Response> | undefined>;
  /** Taken by the app, for scripts/audit-requests.mjs. */
  taken: string[];
};

const readJson = (key: string) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

/** Start /epochs/current, /validators and the page's own requests: the
 *  inline script in index.html. */
export const startEarlyRequests = (api: string) => {
  const store: EarlyStore = { at: Date.now(), reqs: {}, taken: [] };
  (window as unknown as { vxEarly: EarlyStore }).vxEarly = store;
  const start = ([path, params = {}]: Req) => {
    const u = new URL(api + path);
    for (const k in params) u.searchParams.set(k, String(params[k]));
    const key = requestKey(u);
    if (store.reqs[key]) return;
    // getJson's timeout: a hung request mustn't hold the page that takes
    // it.
    const p = fetch(
      u,
      AbortSignal.timeout ? { signal: AbortSignal.timeout(15_000) } : {}
    );
    p.catch(() => undefined);
    store.reqs[key] = p;
  };
  // Every page's: the provider reads both at startup.
  start(['/epochs/current']);
  start(['/validators']);
  const saved = readJson(epochCacheKey(api)) as SavedEpoch | null;
  const epoch = saved ? predictEpoch(saved, Date.now() / 1000) : null;
  let dir: Array<{ nodeAddress: string; voteAddress: string | null }> | null =
    null;
  const validator = (address: string) => {
    dir ??= readJson(directoryCacheKey(api)) ?? [];
    const v = dir!.find(
      d => d.nodeAddress === address || d.voteAddress === address
    );
    return v
      ? { identity: v.nodeAddress, voteKey: v.voteAddress ?? address }
      : null;
  };
  try {
    pageRequests(location.pathname, location.search, {
      epoch,
      testnet: saved?.cluster === 'testnet',
      validator
    }).forEach(start);
  } catch {
    // A bad URL: the page asks for itself.
  }
};
