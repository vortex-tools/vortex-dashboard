import { API_ENDPOINT } from 'helpers/apiEndpoint';
import { getJson } from 'helpers/http';
import { useEffect, useState } from 'react';
import { z } from 'zod';

const n = z.number().nullable().catch(null);
const minimumsSchema = z.object({
  currentEpoch: n,
  minimums: z
    .array(
      z.object({
        client: z.string(),
        // null with notAllowed (Frankendancer).
        version: z.string().nullable().catch(null),
        notAllowed: z.boolean().catch(false),
        fromEpoch: n,
        inEffect: z.boolean().catch(false),
        // Our estimate from past removals, mainnet only; null for the one
        // in effect.
        likelyCheckEpoch: n,
        likelyCheckAt: n,
        checkPassed: z.boolean().nullable().catch(null)
      })
    )
    .catch([])
});
export type SfdpMinimums = z.infer<typeof minimumsSchema>;
export type SfdpMinimum = SfdpMinimums['minimums'][number];

// One read per session (the schedule changes a few times a year).
let request: Promise<SfdpMinimums | null> | null = null;

/**
 * The SFDP's published minimum versions per client (/sfdp/minimums,
 * vortex-data 2026-12-25): the one in effect, then each upcoming change.
 * undefined while loading, null where the API doesn't serve it.
 */
const useSfdpMinimums = (enabled = true): SfdpMinimums | null | undefined => {
  const [data, setData] = useState<SfdpMinimums | null | undefined>();
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    (request ??= getJson(`${API_ENDPOINT}/sfdp/minimums`)
      .then(j => minimumsSchema.parse(j))
      .catch(() => null)).then(d => alive && setData(d));
    return () => {
      alive = false;
    };
  }, [enabled]);
  return data;
};

export default useSfdpMinimums;
