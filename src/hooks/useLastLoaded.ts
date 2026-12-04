import { useRef } from 'react';

/**
 * The last loaded value, kept on screen while the next one loads: for a
 * table that changes epoch, sort or filter, so it doesn't drop to a
 * skeleton (or an empty body) and spring back. `stale` is true while the
 * value shown is the previous one - dim it then.
 *
 * Pass `undefined` while loading. `reset` (e.g. another validator) drops
 * the kept value: different data shouldn't stand in for it.
 */
const useLastLoaded = <T>(
  value: T | undefined,
  reset?: unknown
): { value: T | undefined; stale: boolean } => {
  const last = useRef<{ value: T; reset: unknown } | null>(null);
  if (last.current && last.current.reset !== reset) last.current = null;
  if (value !== undefined) {
    last.current = { value, reset };
    return { value, stale: false };
  }
  return last.current
    ? { value: last.current.value, stale: true }
    : { value: undefined, stale: false };
};

/** Dims what's shown while it's the previous value (with useLastLoaded). */
export const staleStyle = (stale: boolean) => ({
  opacity: stale ? 0.55 : 1,
  transition: 'opacity 0.15s'
});

export default useLastLoaded;
