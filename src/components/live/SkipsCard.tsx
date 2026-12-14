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

/** The look-backs offered: minutes, label, and how the strip's start
 *  reads. */
const RANGES: Array<[minutes: number, label: string, phrase: string]> = [
  [60, '1 hour', 'the last hour'],
  [360, '6 hours', 'the last 6 hours'],
  [1440, '1 day', 'the last day']
];

/**
 * The cluster's skips (/cluster/skips) over the picked range as a heat
 * strip of 60 cells, like the Live Slots dots: green when quiet, amber at
 * the "high" rate and darker the higher it goes - so a run of skips the
 * live views only flash past shows when it started, how long it lasted
 * and how bad it got. Hover or tap a cell for its figures. Then the
 * leaders that skipped most.
 */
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
  // The cell the readout shows: the one hovered, else the one tapped
  // (pinned, so a phone can read it too); none: the range's totals. Kept
  // as a moment (the cell's middle), shown as the cell that holds it, so
  // a refresh that moves the cells keeps the same stretch of time (the
  // API places them from the request's time; aged out: the totals).
  const [hovered, setHovered] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  // The range on screen: the hour is the page's read (shared, no second
  // request); another range is read when picked.
  const other = useClusterSkips(range);
  // An API without /cluster/skips: no card.
  if (hour === null) return null;
  const skips = range === 60 ? hour : other;
  const [, , phrase] = RANGES.find(([m]) => m === range) ?? RANGES[0];
  // The cells: buckets on the clock, so a refresh adds one at the end and
  // the rest stay put. The oldest one the window only clips is left out
  // (60 cells, not 61); the newest, still filling, runs to now.
  const all = skips?.buckets ?? [];
  const buckets = all.length > 1 && all[0].partial ? all.slice(1) : all;
  /** A cell's length, s; whether a cell holds the moment t. */
  const span = (skips?.bucketMinutes ?? 1) * 60;
  const holds = (t: number) => (b: { start: number }) =>
    b.start <= t && t < b.start + span;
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
              onChange={() => {
                setRange(m);
                setPinned(null);
              }}
            >
              {label}
            </ToggleButton>
          ))}
        </ButtonGroup>
      }
      // Who it's happening to, and why: Cluster Health (staging).
      linkTo={IS_STAGING ? '/health' : undefined}
      linkLabel="By cohort"
      info={`The cluster's skipped slots over the last hour, 6 hours or day, in 60 cells (a minute, 6 minutes or 24 minutes each) - hover a cell (or tap it) for its figures above the strip: green when quiet (paler the fewer), amber at ${pct(HIGH_SKIP_RATE)} or more and darker the higher (an epoch runs ~0.5%). Then the leaders that skipped most. A skipped slot is placed in time between the blocks around it; refreshed every 30 s, a few dozen slots behind the chain.`}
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
          {/* The readout: the range's totals, or the cell hovered /
              tapped - in the card, not a tooltip, so a phone gets it. */}
          {(() => {
            const at = hovered ?? pinned;
            const b = at == null ? null : (buckets.find(holds(at)) ?? null);
            const r = b
              ? b.slots
                ? b.skipped / b.slots
                : null
              : (skips.skipRate ?? 0);
            return (
              <div className="d-flex align-items-baseline gap-2 mb-2">
                <span
                  className={`fs-7 fw-bold font-monospace ${
                    (r ?? 0) >= HIGH_SKIP_RATE ? 'text-warning-emphasis' : ''
                  }`}
                >
                  {r == null ? '—' : pct(r)}
                </span>
                <span className="fs-9 text-body-tertiary text-truncate">
                  {b ? (
                    <>
                      <span className="text-body fw-semibold">
                        {hhmm(b.start)}–
                        {b === buckets[buckets.length - 1] && b.partial
                          ? 'now'
                          : hhmm(b.start + skips.bucketMinutes * 60)}
                      </span>
                      : {b.skipped.toLocaleString()} of{' '}
                      {b.slots.toLocaleString()} slots skipped
                    </>
                  ) : (
                    <>
                      {skips.skipped.toLocaleString()} of{' '}
                      {skips.slots.toLocaleString()} slots skipped in {phrase}
                    </>
                  )}
                </span>
                {pinned != null &&
                  hovered == null &&
                  buckets.some(holds(pinned)) && (
                    <button
                      type="button"
                      className="btn btn-link btn-sm p-0 ms-auto fs-9 text-decoration-none"
                      onClick={() => setPinned(null)}
                      aria-label="Back to the totals"
                    >
                      ×
                    </button>
                  )}
              </div>
            );
          })()}
          <div
            className="d-flex"
            // 60 cells: a gap that narrows with the screen, so a phone
            // fits them all.
            style={{ gap: 'clamp(1px, 0.3vw, 4px)' }}
            onMouseLeave={() => setHovered(null)}
          >
            {buckets.map(b => {
              const r = b.slots ? b.skipped / b.slots : 0;
              const high = r >= HIGH_SKIP_RATE;
              return (
                <button
                  type="button"
                  key={b.start}
                  className="flex-grow-1 rounded-1 border-0 p-0"
                  aria-label={`${hhmm(b.start)}: ${b.skipped} of ${b.slots} slots skipped`}
                  aria-pressed={pinned != null && holds(pinned)(b)}
                  onMouseEnter={() => setHovered(b.start + span / 2)}
                  // Tap: pin it (tap again to let go).
                  onClick={() =>
                    setPinned(p =>
                      p != null && holds(p)(b) ? null : b.start + span / 2
                    )
                  }
                  style={{
                    height: 28,
                    minWidth: 1,
                    // The cell the readout shows: a ring of its own color
                    // (at its opacity), so it just grows a little.
                    boxShadow:
                      (hovered ?? pinned) != null &&
                      holds((hovered ?? pinned)!)(b)
                        ? `0 0 0 2px ${high ? warn : ok}`
                        : undefined,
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
