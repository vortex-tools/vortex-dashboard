import { API_ENDPOINT } from 'helpers/apiEndpoint';
import { getJson } from 'helpers/http';
import useLiveRefresh from 'hooks/useLiveRefresh';
import { useEffect, useState } from 'react';
import { z } from 'zod';

const skipsSchema = z.object({
  windowMinutes: z.number(),
  bucketMinutes: z.number(),
  fromTime: z.number().nullable().catch(null),
  toTime: z.number().nullable().catch(null),
  slots: z.number().catch(0),
  skipped: z.number().catch(0),
  skipRate: z.number().nullable().catch(null),
  buckets: z
    .array(
      z.object({
        start: z.number(),
        slots: z.number().catch(0),
        skipped: z.number().catch(0)
      })
    )
    .catch([]),
  topSkippers: z
    .array(
      z.object({
        leader: z.string(),
        skipped: z.number().catch(0),
        slots: z.number().catch(0)
      })
    )
    .catch([])
});
export type ClusterSkips = z.infer<typeof skipsSchema>;

/** The look-back: an hour, a bucket per minute (the heat strip's cells). */
const WINDOW_MINUTES = 60;
const BUCKET_MINUTES = 1;
/** Re-read this often while visible (the API refreshes every 10 s). */
const REFRESH_MS = 30_000;
/** A skip rate this high is worth a look (an epoch runs ~0.5%). */
export const HIGH_SKIP_RATE = 0.02;
/** The last hour this bad: the cluster isn't healthy (Home's Status). */
export const DEGRADED_SKIP_RATE = 0.1;

// One read shared by every page using it: the newest answer, and the
// request in flight.
let latest: { at: number; data: ClusterSkips | null } | null = null;
let inflight: Promise<ClusterSkips | null> | null = null;
const listeners = new Set<(d: ClusterSkips | null) => void>();
const read = () =>
  (inflight ??= getJson(`${API_ENDPOINT}/cluster/skips`, {
    windowMinutes: WINDOW_MINUTES,
    bucketMinutes: BUCKET_MINUTES
  })
    .then(j => skipsSchema.parse(j))
    // An API without it (404), or not ready yet (503): nothing to show.
    .catch(() => null)
    .then(d => {
      latest = { at: Date.now(), data: d };
      listeners.forEach(l => l(d));
      return d;
    })
    .finally(() => {
      inflight = null;
    }));

/**
 * The cluster's skip rate over the last hour (/cluster/skips): the
 * slots and skips in it, per minute, and the leaders that skipped
 * most - the look-back the live views (the last ~10 s of slots) can't
 * give. Re-read every 30 s while the tab is visible. undefined while
 * loading, null on an API without it.
 */
const useClusterSkips = (): ClusterSkips | null | undefined => {
  const [data, setData] = useState<ClusterSkips | null | undefined>(
    latest?.data
  );
  useEffect(() => {
    listeners.add(setData);
    if (!latest || Date.now() - latest.at > REFRESH_MS) void read();
    return () => {
      listeners.delete(setData);
    };
  }, []);
  useLiveRefresh(true, REFRESH_MS, () => void read());
  return data;
};

export default useClusterSkips;
