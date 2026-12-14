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
        // The window covers only part of it: the oldest and the newest
        // (still filling) when buckets sit on the clock (vortex-data
        // ced37de; before it, every bucket was whole and none said so).
        partial: z.boolean().optional().catch(false),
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

/** The heat strip's cells: a look-back of N minutes reads N / 60-minute
 *  buckets (an hour: a cell per minute; 6 hours: 6 minutes; a day: 24). */
const CELLS = 60;
/** Re-read this often while visible (the API refreshes every 10 s). */
const REFRESH_MS = 30_000;
/** A skip rate this high is worth a look (an epoch runs ~0.5%). */
export const HIGH_SKIP_RATE = 0.02;
/** The last hour this bad: the cluster isn't healthy (Home's Status). */
export const DEGRADED_SKIP_RATE = 0.1;

// One read per window shared by every page using it: the newest answer,
// and the request in flight.
type Store = {
  latest: { at: number; data: ClusterSkips | null } | null;
  inflight: Promise<ClusterSkips | null> | null;
  listeners: Set<(d: ClusterSkips | null) => void>;
};
const stores = new Map<number, Store>();
const storeOf = (windowMinutes: number) => {
  let st = stores.get(windowMinutes);
  if (!st) {
    st = { latest: null, inflight: null, listeners: new Set() };
    stores.set(windowMinutes, st);
  }
  return st;
};
const read = (windowMinutes: number) => {
  const st = storeOf(windowMinutes);
  return (st.inflight ??= getJson(`${API_ENDPOINT}/cluster/skips`, {
    windowMinutes,
    bucketMinutes: Math.max(1, Math.round(windowMinutes / CELLS))
  })
    .then(j => skipsSchema.parse(j))
    // An API without it (404), not ready yet (503), or a window it
    // doesn't hold (400): nothing to show.
    .catch(() => null)
    .then(d => {
      st.latest = { at: Date.now(), data: d };
      st.listeners.forEach(l => l(d));
      return d;
    })
    .finally(() => {
      st.inflight = null;
    }));
};

/**
 * The cluster's skip rate over the last `windowMinutes` (an hour by
 * default; /cluster/skips): the slots and skips in it, in 60 buckets,
 * and the leaders that skipped most - the look-back the live views (the
 * last ~10 s of slots) can't give. Re-read every 30 s while the tab is
 * visible. undefined while loading, null on an API without it (or
 * without that window).
 */
const useClusterSkips = (
  windowMinutes = 60
): ClusterSkips | null | undefined => {
  const st = storeOf(windowMinutes);
  const [data, setData] = useState<ClusterSkips | null | undefined>(
    st.latest?.data
  );
  useEffect(() => {
    const s2 = storeOf(windowMinutes);
    setData(s2.latest?.data);
    s2.listeners.add(setData);
    if (!s2.latest || Date.now() - s2.latest.at > REFRESH_MS)
      void read(windowMinutes);
    return () => {
      s2.listeners.delete(setData);
    };
  }, [windowMinutes]);
  useLiveRefresh(true, REFRESH_MS, () => void read(windowMinutes));
  return data;
};

export default useClusterSkips;
