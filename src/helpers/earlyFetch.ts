import { EarlyStore, requestKey } from 'helpers/earlyRequests';

/**
 * Requests index.html started before the app loaded (helpers/
 * earlyRequests, via vite.config's earlyApi): each can be taken once,
 * while fresh, as the Response promise fetch gave. null when there's none
 * (another API picked on staging, a later read, an old one).
 */
const FRESH_MS = 30_000;

export const takeEarly = (url: URL | string): Promise<Response> | null => {
  const early = (window as unknown as { vxEarly?: EarlyStore }).vxEarly;
  if (!early) return null;
  const key = requestKey(url);
  const p = early.reqs[key];
  if (!p) return null;
  delete early.reqs[key];
  if (Date.now() - early.at >= FRESH_MS) return null;
  early.taken.push(key);
  return p;
};
