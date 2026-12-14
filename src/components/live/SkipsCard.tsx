import SectionCard from 'components/common/SectionCard';
import UntrackedState from 'components/common/UntrackedState';
import ValidatorLink from 'components/common/ValidatorLink';
import { ClusterSkips, HIGH_SKIP_RATE } from 'hooks/useClusterSkips';

const pct = (v: number) => `${(v * 100).toFixed(v < 0.1 ? 2 : 1)}%`;
const hhmm = (t: number) =>
  new Date(t * 1000).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit'
  });
/** Leaders listed. */
const TOP = 5;

/**
 * The last hour's skips (/cluster/skips): a bar per 5 minutes - its skip
 * rate, amber where it's high - and the leaders that skipped most, so a
 * run of skips that the live views only flash past stays on screen.
 */
const SkipsCard = ({
  skips,
  nameOf
}: {
  skips: ClusterSkips | null | undefined;
  nameOf: (node: string) => string;
}) => {
  if (skips === null) return null;
  const buckets = skips?.buckets ?? [];
  // The scale: at least the "high" line, so a quiet hour reads quiet.
  const rates = buckets.map(b => (b.slots ? b.skipped / b.slots : 0));
  const top = Math.max(HIGH_SKIP_RATE * 1.5, ...rates);
  return (
    <SectionCard
      title="Skips, Last Hour"
      icon="slash"
      info={`The cluster's skipped slots over the last hour, per ${skips?.bucketMinutes ?? 5} minutes (amber: ${pct(HIGH_SKIP_RATE)} or more; an epoch runs ~0.5%), and the leaders that skipped most. A skipped slot is placed in time between the blocks around it; refreshed every 30 s, a few dozen slots behind the chain.`}
    >
      {!skips ? (
        <div style={{ height: 132 }} />
      ) : !buckets.length ? (
        <UntrackedState>No slots recorded in the last hour.</UntrackedState>
      ) : (
        <div className="row g-3">
          <div className="col-12 col-md-7">
            <div
              className="d-flex align-items-end gap-1"
              style={{ height: 96 }}
              role="img"
              aria-label={`Skip rate per ${skips.bucketMinutes} minutes over the last hour`}
            >
              {buckets.map((b, i) => {
                const r = rates[i];
                return (
                  <div
                    key={b.start}
                    className="flex-grow-1 d-flex flex-column justify-content-end h-100"
                    title={`${hhmm(b.start)}–${hhmm(b.start + skips.bucketMinutes * 60)}: ${b.skipped.toLocaleString()} of ${b.slots.toLocaleString()} slots skipped (${b.slots ? pct(r) : '—'})`}
                  >
                    <div
                      className={`rounded-top ${r >= HIGH_SKIP_RATE ? 'bg-warning' : 'bg-secondary-subtle'}`}
                      style={{
                        height: `${Math.max(2, (r / top) * 100)}%`,
                        minHeight: 2
                      }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="d-flex justify-content-between fs-10 text-body-tertiary mt-1">
              <span>{hhmm(buckets[0].start)}</span>
              <span>now</span>
            </div>
          </div>
          <div className="col-12 col-md-5">
            <div className="fs-10 text-body-tertiary mb-1">
              Skipped most this hour
            </div>
            {skips.topSkippers.length ? (
              <ul className="list-unstyled fs-9 mb-0">
                {skips.topSkippers.slice(0, TOP).map(s => (
                  <li
                    key={s.leader}
                    className="d-flex justify-content-between gap-2"
                  >
                    <ValidatorLink address={s.leader} className="text-truncate">
                      {nameOf(s.leader)}
                    </ValidatorLink>
                    <span
                      className="text-nowrap text-body-tertiary"
                      title={`${s.skipped} of its ${s.slots} leader slots in the hour`}
                    >
                      {s.skipped} of {s.slots}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <span className="fs-9 text-body-tertiary">No skips.</span>
            )}
          </div>
        </div>
      )}
    </SectionCard>
  );
};

export default SkipsCard;
