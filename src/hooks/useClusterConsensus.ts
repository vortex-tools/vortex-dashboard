import { API_ENDPOINT } from 'helpers/apiEndpoint';
import { getJson } from 'helpers/http';
import useLiveRefresh from 'hooks/useLiveRefresh';
import { useEffect, useState } from 'react';
import { z } from 'zod';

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
    // Split from noBlock: the leader cast no vote at all on the slot.
    leaderOffline: n,
    ownVoteOnly: n,
    abandonedFork: n,
    duplicate: n,
    unknown: n
  })
  .catch({
    noBlock: 0,
    leaderOffline: 0,
    ownVoteOnly: 0,
    abandonedFork: 0,
    duplicate: 0,
    unknown: 0
  });
/** The counts every level shares: the window, a bucket, a cohort. */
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
  // The last completed epoch's skip rate: what "normal" is.
  baselineEpoch: nn.optional(),
  baselineSkipRate: nn.optional(),
  totals: z.object(totals),
  buckets: z
    .array(
      z.object({
        start: z.number(),
        // The window covers only part of it (the newest, the oldest).
        partial: z.boolean().optional().catch(false),
        ...totals
      })
    )
    .catch([]),
  // Runs of buckets at 2%+ and twice the baseline, with the cohorts (any
  // cut) that skipped most above their own baseline.
  incidents: z
    .array(
      z.object({
        start: z.number(),
        end: z.number(),
        slots: n,
        skipped: n,
        peakSkipRate: nn,
        worstCohorts: z
          .array(
            z.object({
              by: z.string(),
              key: z.string(),
              slots: n,
              skipped: n,
              skipRate: nn,
              baselineSkipRate: nn,
              excessSkipped: n
            })
          )
          .catch([])
      })
    )
    .optional()
    .catch([]),
  cohorts: z.object({
    by: z.string(),
    groups: z
      .array(
        z.object({
          key: z.string(),
          leaders: n,
          slotShare: n,
          validators: nn.optional(),
          stakeShare: nn.optional(),
          baselineSkipRate: nn.optional(),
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
        version: z.string().nullable().optional().catch(null),
        country: z.string().nullable().optional().catch(null),
        doubleZero: z.boolean().nullable().optional().catch(null),
        stakeShare: nn.optional(),
        skipRate: nn.optional(),
        // Up to five, newest first: for /slot links.
        sampleSkippedSlots: z.array(z.number()).optional().catch([]),
        slots: n,
        skipped: n,
        skipCauses: causes
      })
    )
    .catch([])
});
export type ClusterConsensus = z.infer<typeof consensusSchema>;
export type SkipCauses = z.infer<typeof causes>;
export type Cohort = ClusterConsensus['cohorts']['groups'][number];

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
      .then(j => consensusSchema.parse(j))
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
