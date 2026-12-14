/**
 * Placeholder data for the Cluster Health mockup (staging), in the shape
 * vortex-data plans for GET /cluster/consensus: an incident like
 * 2026-12-14's (Harmonic-built and DoubleZero leaders' blocks not reaching
 * voters: skipped with only the leader's own notarize vote) about half an
 * hour ago, lasting twenty minutes. Deterministic per window and cut.
 * Delete once the endpoint is served.
 */

export type SkipCauses = {
  noBlock: number;
  ownVoteOnly: number;
  abandonedFork: number;
  duplicate: number;
  unknown: number;
};
export type ConsensusBucket = {
  start: number;
  slots: number;
  skipped: number;
  skipCauses: SkipCauses;
  fast: number;
  slow: number;
  lagMsP50: number | null;
  timeoutSlots: number;
};
export type Cohort = {
  key: string;
  name: string;
  validators: number;
  stakeShare: number;
  slots: number;
  skipped: number;
  skipRate: number | null;
  skipCauses: SkipCauses;
  fast: number;
  slow: number;
  lagMsP50: number | null;
  buckets: Array<{ start: number; slots: number; skipped: number }>;
};
export type ClusterConsensus = {
  windowMinutes: number;
  bucketMinutes: number;
  fromTime: number;
  toTime: number;
  totals: {
    slots: number;
    blocks: number;
    skipped: number;
    skipRate: number | null;
    skipCauses: SkipCauses;
    fast: number;
    slow: number;
    finalizedAsAncestor: number;
    finalizationLagMs: { p50: number | null; p90: number | null };
    notarizeStakePpb: { p50: number | null; p10: number | null };
    timeoutSlots: number;
  };
  buckets: ConsensusBucket[];
  cohorts: { by: string; groups: Cohort[] };
  topLeaders: Array<{
    identity: string;
    name: string | null;
    client: string | null;
    builder: string | null;
    provider: string | null;
    slots: number;
    skipped: number;
    skipCauses: SkipCauses;
  }>;
};

export const COHORT_CUTS = [
  ['builder', 'Builder'],
  ['client', 'Client'],
  ['family', 'Client family'],
  ['version', 'Version'],
  ['provider', 'Provider'],
  ['country', 'Country'],
  ['continent', 'Continent'],
  ['doubleZero', 'DoubleZero']
] as const;
export type CohortCut = (typeof COHORT_CUTS)[number][0];

/** Each cut's groups: [key, name, validators, stake share, hit by the
 *  incident (0..1)]. */
const GROUPS: Record<
  CohortCut,
  Array<[string, string, number, number, number]>
> = {
  builder: [
    ['jito-bam', 'Jito BAM', 380, 0.42, 0.05],
    ['harmonic', 'Harmonic', 140, 0.21, 1],
    ['jito-block-engine', 'Jito Block Engine', 120, 0.17, 0.1],
    ['rakurai', 'Rakurai', 8, 0.03, 0.15],
    ['raiku', 'Raiku', 6, 0.01, 0.1],
    ['none', 'No known builder', 90, 0.16, 0.2]
  ],
  client: [
    ['AgaveBam', 'Agave BAM', 380, 0.42, 0.05],
    ['HarmonicAgave', 'Harmonic Agave', 120, 0.18, 1],
    ['JitoLabs', 'Jito Labs', 120, 0.17, 0.1],
    ['Firedancer', 'Firedancer', 70, 0.15, 0.25],
    ['Agave', 'Agave', 50, 0.08, 0.2]
  ],
  family: [
    ['agave', 'Agave', 670, 0.83, 0.3],
    ['firedancer', 'Firedancer', 70, 0.15, 0.25],
    ['other', 'Other', 4, 0.02, 0.1]
  ],
  version: [
    ['4.5.0', '4.5.0', 420, 0.55, 0.3],
    ['4.5.0-rc.1', '4.5.0-rc.1', 180, 0.25, 0.35],
    ['4.4.2', '4.4.2', 90, 0.12, 0.2],
    ['0.812', 'Firedancer 0.812', 54, 0.08, 0.25]
  ],
  provider: [
    ['teraswitch', 'TeraSwitch', 160, 0.27, 0.45],
    ['latitude', 'Latitude.sh', 120, 0.18, 0.3],
    ['ovh', 'OVH', 90, 0.12, 0.15],
    ['cherry', 'Cherry Servers', 70, 0.1, 0.2],
    ['other', 'Others', 304, 0.33, 0.2]
  ],
  country: [
    ['US', 'United States', 210, 0.31, 0.3],
    ['DE', 'Germany', 140, 0.22, 0.35],
    ['NL', 'Netherlands', 110, 0.16, 0.3],
    ['GB', 'United Kingdom', 70, 0.09, 0.25],
    ['JP', 'Japan', 60, 0.08, 0.2],
    ['other', 'Others', 154, 0.14, 0.2]
  ],
  continent: [
    ['EU', 'Europe', 420, 0.58, 0.32],
    ['NA', 'North America', 220, 0.32, 0.28],
    ['AS', 'Asia', 104, 0.1, 0.2]
  ],
  doubleZero: [
    ['yes', 'On DoubleZero', 230, 0.38, 1],
    ['no', 'Not on DoubleZero', 514, 0.62, 0.1]
  ]
};

const rng = (seed: number) => () =>
  (seed = (seed * 16807) % 2147483647) / 2147483647;
const zero = (): SkipCauses => ({
  noBlock: 0,
  ownVoteOnly: 0,
  abandonedFork: 0,
  duplicate: 0,
  unknown: 0
});
const add = (a: SkipCauses, b: SkipCauses) => {
  for (const k of Object.keys(a) as Array<keyof SkipCauses>) a[k] += b[k];
};
const pick = <T>(xs: T[], r: number) => xs[Math.floor(r * xs.length)];

export const mockClusterConsensus = (
  windowMinutes: number,
  bucketMinutes: number,
  by: CohortCut
): ClusterConsensus => {
  const now = Math.floor(Date.now() / 60_000) * 60;
  const from = now - windowMinutes * 60;
  // The incident: 38 to 18 minutes ago.
  const incStart = now - 38 * 60;
  const incEnd = now - 18 * 60;
  const n = Math.max(1, Math.floor(windowMinutes / bucketMinutes));
  const slotsPer = Math.round(bucketMinutes * 60 * 2.5 * 1.8);
  const rand = rng(windowMinutes * 31 + bucketMinutes * 7 + by.length);
  const groups = GROUPS[by];
  const cohortBuckets = groups.map(() => [] as Cohort['buckets']);
  const cohortCauses = groups.map(zero);
  const buckets: ConsensusBucket[] = [];
  for (let i = 0; i < n; i++) {
    const start = from + i * bucketMinutes * 60;
    const end = start + bucketMinutes * 60;
    const overlap =
      Math.max(0, Math.min(end, incEnd) - Math.max(start, incStart)) /
      (bucketMinutes * 60);
    const causes = zero();
    let skipped = 0;
    groups.forEach(([, , , share, hit], g) => {
      const slots = Math.round(slotsPer * share);
      const base = 0.004 + rand() * 0.004;
      const inc = overlap * hit * (0.12 + rand() * 0.06);
      const s = Math.round(slots * (base + inc));
      const c = zero();
      c.ownVoteOnly = Math.round(s * (inc ? 0.75 : 0.2));
      c.abandonedFork = Math.round(s * (inc ? 0.1 : 0.2));
      c.duplicate = s > 2 && rand() < 0.03 ? 1 : 0;
      c.noBlock = Math.max(
        0,
        s - c.ownVoteOnly - c.abandonedFork - c.duplicate
      );
      cohortBuckets[g].push({ start, slots, skipped: s });
      add(cohortCauses[g], c);
      add(causes, c);
      skipped += s;
    });
    const blocks = slotsPer - skipped;
    const fastShare = 0.86 - overlap * 0.35 + (rand() - 0.5) * 0.04;
    buckets.push({
      start,
      slots: slotsPer,
      skipped,
      skipCauses: causes,
      fast: Math.round(blocks * fastShare),
      slow: blocks - Math.round(blocks * fastShare),
      lagMsP50: Math.round(300 + overlap * 260 + rand() * 30),
      timeoutSlots: Math.round(skipped * 1.4 + overlap * slotsPer * 0.06)
    });
  }
  const sum = (f: (b: ConsensusBucket) => number) =>
    buckets.reduce((a, b) => a + f(b), 0);
  const slots = sum(b => b.slots);
  const skipped = sum(b => b.skipped);
  const totalCauses = zero();
  buckets.forEach(b => add(totalCauses, b.skipCauses));
  const lags = buckets.map(b => b.lagMsP50 ?? 0).sort((a, b) => a - b);
  const cohorts: Cohort[] = groups
    .map(([key, name, validators, stakeShare], g) => {
      const bs = cohortBuckets[g];
      const cs = bs.reduce((a, b) => a + b.slots, 0);
      const ck = bs.reduce((a, b) => a + b.skipped, 0);
      const blocks = cs - ck;
      return {
        key,
        name,
        validators,
        stakeShare,
        slots: cs,
        skipped: ck,
        skipRate: cs ? ck / cs : null,
        skipCauses: cohortCauses[g],
        fast: Math.round(blocks * 0.8),
        slow: blocks - Math.round(blocks * 0.8),
        lagMsP50: Math.round(310 + (ck / Math.max(1, cs)) * 2000),
        buckets: bs
      };
    })
    .sort((a, b) => (b.skipRate ?? 0) - (a.skipRate ?? 0));
  const names = [
    ['DRpbCBMxVnDK7maPM5tGv6MvB3v1sRMC86PZ8okm21hy', 'binance staking'],
    ['Fd7btgySsrjuo25CJCj7oE7VPMyezDhnx7pZkj2v69Nk', null],
    ['9QxCLckBiJc783jnMvXZubK4wH86Eqqvashtrwvcsgkv', null],
    ['he1iusunGwqrNtafDtLdhsUQDFvo13z9sUa36PauBtk', 'Helius'],
    ['CcaHc2L43ZWjwCHART3oZoJvHLAe9hzT2DJNUpBzoTN1', null]
  ] as const;
  const topLeaders = Array.from({ length: 20 }, (_, i) => {
    const r = rand();
    const ls = 4 * (1 + Math.floor(r * 12));
    const sk = Math.max(
      1,
      Math.round(ls * (0.9 - i * 0.04) * (0.6 + rand() * 0.4))
    );
    const c = zero();
    c.ownVoteOnly = Math.round(sk * 0.7);
    c.abandonedFork = Math.round(sk * 0.1);
    c.noBlock = sk - c.ownVoteOnly - c.abandonedFork;
    const [identity, name] = names[i % names.length];
    return {
      identity,
      name: name ?? null,
      client: pick(
        ['HarmonicAgave', 'AgaveBam', 'Firedancer', 'JitoLabs'],
        rand()
      ),
      builder: pick(
        ['harmonic', 'harmonic', 'jito-bam', 'jito-block-engine'],
        rand()
      ),
      provider: pick(
        ['TeraSwitch', 'Latitude.sh', 'OVH', 'Cherry Servers'],
        rand()
      ),
      slots: ls,
      skipped: Math.min(ls, sk),
      skipCauses: c
    };
  }).sort((a, b) => b.skipped - a.skipped);
  return {
    windowMinutes,
    bucketMinutes,
    fromTime: from,
    toTime: now,
    totals: {
      slots,
      blocks: slots - skipped,
      skipped,
      skipRate: slots ? skipped / slots : null,
      skipCauses: totalCauses,
      fast: sum(b => b.fast),
      slow: sum(b => b.slow),
      finalizedAsAncestor: Math.round((slots - skipped) * 0.02),
      finalizationLagMs: {
        p50: lags[Math.floor(lags.length / 2)] ?? null,
        p90: lags[Math.floor(lags.length * 0.9)] ?? null
      },
      notarizeStakePpb: { p50: 930_000_000, p10: 820_000_000 },
      timeoutSlots: sum(b => b.timeoutSlots)
    },
    buckets,
    cohorts: { by, groups: cohorts },
    topLeaders
  };
};
