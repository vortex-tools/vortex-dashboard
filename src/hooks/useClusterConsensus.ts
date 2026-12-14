import { API_ENDPOINT } from 'helpers/apiEndpoint';
import { getJson } from 'helpers/http';
import useLiveRefresh from 'hooks/useLiveRefresh';
import { useEffect, useState } from 'react';
import { z } from 'zod';

export type SkipCauses = {
  noBlock: number;
  ownVoteOnly: number;
  abandonedFork: number;
  duplicate: number;
  unknown: number;
};
/** The counts every level shares: the window, a bucket, a cohort. */
export type Totals = {
  slots: number;
  blocks: number;
  skipped: number;
  skipRate: number | null;
  skipCauses: SkipCauses;
  fast: number;
  slow: number;
  finalizedAsAncestor: number;
  finalizationLagMsP50: number | null;
  finalizationLagMsP90: number | null;
  notarizePpbP50: number | null;
  notarizePpbP10: number | null;
  timeoutSlots: number;
};
export type ConsensusBucket = Totals & { start: number };
export type Cohort = Totals & {
  key: string;
  leaders: number;
  slotShare: number;
  buckets: Array<{ start: number; slots: number; skipped: number }>;
};
export type ClusterConsensus = {
  windowMinutes: number;
  bucketMinutes: number;
  fromTime: number;
  toTime: number;
  totals: Totals;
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

const n = z.number().catch(0);
const nn = z.number().nullable().catch(null);
const causes = z
  .object({
    noBlock: n,
    ownVoteOnly: n,
    abandonedFork: n,
    duplicate: n,
    unknown: n
  })
  .catch({
    noBlock: 0,
    ownVoteOnly: 0,
    abandonedFork: 0,
    duplicate: 0,
    unknown: 0
  });
const totals = {
  slots: n,
  blocks: n,
  skipped: n,
  skipRate: nn,
  skipCauses: causes,
  fast: n,
  slow: n,
  finalizedAsAncestor: n,
  finalizationLagMsP50: nn,
  finalizationLagMsP90: nn,
  notarizePpbP50: nn,
  notarizePpbP10: nn,
  timeoutSlots: n
};
const consensusSchema = z.object({
  windowMinutes: z.number(),
  bucketMinutes: z.number(),
  fromTime: n,
  toTime: n,
  totals: z.object(totals),
  buckets: z.array(z.object({ start: z.number(), ...totals })).catch([]),
  cohorts: z.object({
    by: z.string(),
    groups: z
      .array(
        z.object({
          key: z.string(),
          leaders: n,
          slotShare: n,
          ...totals,
          buckets: z
            .array(z.object({ start: z.number(), slots: n, skipped: n }))
            .catch([])
        })
      )
      .catch([])
  }),
  topLeaders: z
    .array(
      z.object({
        identity: z.string(),
        name: z.string().nullable().catch(null),
        client: z.string().nullable().catch(null),
        builder: z.string().nullable().catch(null),
        provider: z.string().nullable().catch(null),
        slots: n,
        skipped: n,
        skipCauses: causes
      })
    )
    .catch([])
});

/** Re-read this often while visible. */
const REFRESH_MS = 30_000;

/**
 * The cluster's consensus over a window, split by a cohort cut
 * (/cluster/consensus): totals, per-bucket figures,
 * each cohort's and the worst leaders. Re-read every 30 s.
 */
const useClusterConsensus = (
  windowMinutes: number,
  bucketMinutes: number,
  by: CohortCut
): ClusterConsensus | null | undefined => {
  // undefined while loading, null when the API can't answer.
  const [data, setData] = useState<ClusterConsensus | null | undefined>();
  const load = () =>
    getJson(`${API_ENDPOINT}/cluster/consensus`, {
      windowMinutes,
      bucketMinutes,
      by
    })
      .then(j => consensusSchema.parse(j) as ClusterConsensus)
      .catch(() => null)
      .then(setData);
  useEffect(() => {
    setData(undefined);
    void load();
    // load reads the three params.
  }, [windowMinutes, bucketMinutes, by]);
  useLiveRefresh(true, REFRESH_MS, () => void load());
  return data;
};

export default useClusterConsensus;
