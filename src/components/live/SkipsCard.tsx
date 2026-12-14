import SectionCard from 'components/common/SectionCard';
import { IS_STAGING } from 'helpers/apiEndpoint';
import UntrackedState from 'components/common/UntrackedState';
import ValidatorLink from 'components/common/ValidatorLink';
import useClusterSkips, {
  ClusterSkips,
  HIGH_SKIP_RATE
} from 'hooks/useClusterSkips';
import { useState } from 'react';
import { ButtonGroup, ToggleButton } from 'react-bootstrap';
import { useAppContext } from 'providers/AppProvider';

const pct = (v: number) => `${(v * 100).toFixed(v < 0.1 ? 2 : 1)}%`;
const hhmm = (t: number) =>
  new Date(t * 1000).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit'
  });
/** Leaders named under the strip. */
const TOP = 3;

/**
 * The last hour's skips (/cluster/skips) as a heat strip, a cell per
 * minute like the Live Slots dots: green when quiet, amber at the "high"
 * rate and darker the higher it goes - so a run of skips the live views
 * only flash past shows when it started, how long it lasted and how bad
 * it got. Then the leaders that skipped most.
 */
/** The look-backs offered: minutes, label, and how the strip's start
 *  reads. */
const RANGES: Array<[minutes: number, label: string, phrase: string]> = [
  [60, '1 hour', 'the last hour'],
  [360, '6 hours', 'the last 6 hours'],
  [1440, '1 day', 'the last day']
];

const SkipsCard = ({
  hour,
  nameOf
}: {
  /** The last hour's (the page reads it for its stat card too). */
  hour: ClusterSkips | null | undefined;
  nameOf: (node: string) => string;
}) => {
  const { getThemeColor } = useAppContext();
  const [range, setRange] = useState(60);
  // The range on screen: the hour is the page's read (shared, no second
  // request); another range is read when picked.
  const other = useClusterSkips(range);
  // An API without /cluster/skips: no card.
  if (hour === null) return null;
  const skips = range === 60 ? hour : other;
  const [, , phrase] = RANGES.find(([m]) => m === range) ?? RANGES[0];
  const buckets = skips?.buckets ?? [];
  const warn = getThemeColor('warning');
  const ok = getThemeColor('success');
  return (
    <SectionCard
      title="Skipped Slots"
      icon="slash"
      aside={
        <ButtonGroup size="sm">
          {RANGES.map(([m, label]) => (
            <ToggleButton
              key={m}
              id={`skips-range-${m}`}
              type="radio"
              name="skips-range"
              variant="soft-secondary"
              value={m}
              checked={range === m}
              onChange={() => setRange(m)}
            >
              {label}
            </ToggleButton>
          ))}
        </ButtonGroup>
      }
      // Who it's happening to, and why: Cluster Health (staging).
      linkTo={IS_STAGING ? '/health' : undefined}
      linkLabel="By cohort"
      info={`The cluster's skipped slots over the last hour, 6 hours or day, in 60 cells (a minute, 6 minutes or 24 minutes each): green when quiet (paler the fewer), amber at ${pct(HIGH_SKIP_RATE)} or more and darker the higher (an epoch runs ~0.5%); hover a cell for its counts. Then the leaders that skipped most. A skipped slot is placed in time between the blocks around it; refreshed every 30 s, a few dozen slots behind the chain.`}
    >
      {skips === undefined ? (
        <div style={{ height: 86 }} />
      ) : skips === null ? (
        // A range the API doesn't hold (it keeps 6 hours so far).
        <UntrackedState>
          The API doesn&apos;t hold {phrase} of slots yet.
        </UntrackedState>
      ) : !buckets.length ? (
        <UntrackedState>No slots recorded in {phrase}.</UntrackedState>
      ) : (
        <>
          <div className="d-flex align-items-baseline gap-2 mb-2">
            <span
              className={`fs-7 fw-bold font-monospace ${
                (skips.skipRate ?? 0) >= HIGH_SKIP_RATE
                  ? 'text-warning-emphasis'
                  : ''
              }`}
            >
              {pct(skips.skipRate ?? 0)}
            </span>
            <span className="fs-9 text-body-tertiary">
              {skips.skipped.toLocaleString()} of {skips.slots.toLocaleString()}{' '}
              slots skipped in {phrase}
            </span>
          </div>
          <div
            className="d-flex"
            // 60 cells: a gap that narrows with the screen, so a phone
            // fits them all.
            style={{ gap: 'clamp(1px, 0.3vw, 4px)' }}
            role="img"
            aria-label="Skip rate per minute over the last hour"
          >
            {buckets.map(b => {
              const r = b.slots ? b.skipped / b.slots : 0;
              const high = r >= HIGH_SKIP_RATE;
              return (
                <div
                  key={b.start}
                  className="flex-grow-1 rounded-1"
                  title={`${hhmm(b.start)}: ${b.skipped.toLocaleString()} of ${b.slots.toLocaleString()} slots skipped (${b.slots ? pct(r) : '—'})`}
                  style={{
                    height: 28,
                    minWidth: 1,
                    background: high ? warn : ok,
                    opacity: high
                      ? 0.35 + 0.65 * Math.min(1, r / (HIGH_SKIP_RATE * 2))
                      : 0.15 + 0.5 * (r / HIGH_SKIP_RATE)
                  }}
                />
              );
            })}
          </div>
          <div className="d-flex justify-content-between fs-10 text-body-tertiary mt-1">
            <span>{hhmm(buckets[0].start)}</span>
            <span>now</span>
          </div>
          {skips.topSkippers.length > 0 && (
            <div className="fs-9 text-body-tertiary mt-2">
              Skipped most:{' '}
              {skips.topSkippers.slice(0, TOP).map((t, i) => (
                <span key={t.leader}>
                  {i ? ' · ' : ''}
                  <ValidatorLink address={t.leader}>
                    {nameOf(t.leader)}
                  </ValidatorLink>{' '}
                  <span
                    title={`${t.skipped} of its ${t.slots} leader slots in ${phrase}`}
                  >
                    {t.skipped.toLocaleString()}/{t.slots.toLocaleString()} (
                    {t.slots ? Math.round((t.skipped / t.slots) * 100) : 0}%)
                  </span>
                </span>
              ))}
            </div>
          )}
        </>
      )}
    </SectionCard>
  );
};

export default SkipsCard;
