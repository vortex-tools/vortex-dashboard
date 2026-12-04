import SteadyTable from 'components/base/SteadyTable';
import Pager from 'components/common/Pager';
import { CardSkeleton } from 'components/common/PageSkeleton';
import SectionCard from 'components/common/SectionCard';
import { recordPath } from 'components/validator/ConsensusRecordHeader';
import { formatLamports, formatStakeShare } from 'helpers/utils';
import { geoAsOf, placeOf, useValidatorGeoAt } from 'hooks/useValidatorGeo';
import { VortexDataContext } from 'providers/VortexDataProvider';
import { ProductionOmissions } from 'providers/vortex-schemas';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { staleStyle, useKeptWhileLoading } from 'hooks/useLastLoaded';
import { ButtonGroup, ToggleButton } from 'react-bootstrap';
import { Link } from 'react-router';

const PAGE = 10;
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const pct = (v: number) =>
  v > 0 && v < 0.001
    ? '<0.1%'
    : `${(Math.floor(v * 1000) / 10).toLocaleString('en-US', { minimumFractionDigits: 1 })}%`;

type Filter = 'all' | 'often' | 'never';
type Sort = 'leftOut' | 'rate' | 'stake' | 'voter' | 'excess' | 'ours';
/** Left out of this share of its blocks or more: "often". */
const OFTEN = 0.1;

/**
 * The producer side of missed votes (/epochs/production/omissions): every
 * voter its blocks' reward certificates left out at least once this epoch
 * while the voter was online, how often of the blocks it could have been
 * in, and how many of those in its Poor blocks (where it left out 2%+ of
 * the stake besides the voter - its own lateness) against the rest (that
 * voter's votes alone not reaching it - the path between the two). The
 * voter side is each voter's Voting tab. null until the API has it, so the
 * page keeps its Voters It Never Includes card meanwhile.
 */
const ProducerOmissionsCard = ({
  voteKey,
  epoch
}: {
  voteKey: string;
  epoch: number;
}) => {
  const context = useContext(VortexDataContext);
  const slice = context?.productionOmissionsState;
  const fetchData = slice?.fetchData;
  const key = `${voteKey}:${epoch}`;
  const seen = useRef({ voteKey, baseline: false, thin: false });
  useEffect(() => {
    fetchData?.(key);
  }, [key, fetchData]);
  // The last epoch's voters stay (dimmed) while this one loads - for the
  // same validator only.
  const { value: data, stale } = useKeptWhileLoading<ProductionOmissions>(
    slice?.data.get(key),
    !!slice?.isLoading,
    voteKey
  );
  const failed = !data && !!slice?.error && !slice.isLoading;
  // Where each voter was that epoch (today's if the API has none), as in
  // Divergent Votes.
  const geoSet = useValidatorGeoAt(epoch, true);
  const geo = geoSet?.byNode ?? null;
  const asOf = geoAsOf(geoSet, epoch);
  // The table waits a moment for the places (they make each row taller),
  // so it doesn't grow under the reader; without them after 3 s, it goes.
  const [geoWait, setGeoWait] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setGeoWait(false), 3_000);
    return () => clearTimeout(t);
  }, []);
  // The epoch's stake, for each voter's share (the producer board's sum).
  const totalStake =
    context?.producerLeaderboardState.data.get(epoch)?.cluster?.stake ?? null;
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('leftOut');
  // Most first; a second click on the same header flips it.
  const [asc, setAsc] = useState(false);
  const [page, setPage] = useState(0);
  useEffect(() => {
    setPage(0);
    setFilter('all');
  }, [key]);
  const never = data?.thresholds?.blackholeShare ?? 0.9;
  const rows = useMemo(() => {
    const vs = (data?.voters ?? []).map(v => {
      const rate = v.slots ? v.leftOut / v.slots : 0;
      return {
        ...v,
        rate,
        // How much more often this producer leaves it out than producers
        // do in general: the producer-specific part.
        excess: v.baselineShare != null ? rate - v.baselineShare : null,
        // Of its misses here, the share in our Poor blocks - where our
        // block left out many voters at once: likely our lateness.
        ours:
          v.thinLeftOut != null && v.leftOut ? v.thinLeftOut / v.leftOut : null
      };
    });
    return vs
      .filter(v =>
        filter === 'never'
          ? v.rate >= never
          : filter === 'often'
            ? v.rate >= OFTEN
            : true
      )
      .sort((a, b) => {
        const d =
          sort === 'voter'
            ? (b.nodeName ?? b.voteAddress).localeCompare(
                a.nodeName ?? a.voteAddress
              )
            : sort === 'stake'
              ? b.stake - a.stake
              : sort === 'rate'
                ? b.rate - a.rate || b.leftOut - a.leftOut
                : sort === 'excess'
                  ? (b.excess ?? -1) - (a.excess ?? -1)
                  : sort === 'ours'
                    ? (b.ours ?? -1) - (a.ours ?? -1) || b.leftOut - a.leftOut
                    : b.leftOut - a.leftOut || b.stake - a.stake;
        return asc ? -d : d;
      });
  }, [data, filter, sort, asc, never]);
  // Its place while it loads (the page doesn't jump when it lands); none
  // for an API without it (the page shows BlackholeVoters then).
  if (!data || (!geoSet && geoWait))
    return failed ? null : <CardSkeleton kind="table" height={621} />;
  const voters = data.voters;
  // Each voter's usual rate, once the API serves it.
  // Columns, once shown, stay for this validator ("—" in an epoch
  // without the figure): no jumping as the epoch changes.
  seen.current =
    seen.current.voteKey === voteKey
      ? seen.current
      : { voteKey, baseline: false, thin: false };
  seen.current.baseline ||= voters.some(v => v.baselineShare != null);
  seen.current.thin ||= voters.some(v => v.thinLeftOut != null);
  const baseline = seen.current.baseline;
  const neverN = voters.filter(
    v => v.slots && v.leftOut / v.slots >= never
  ).length;
  const oftenN = voters.filter(
    v => v.slots && v.leftOut / v.slots >= OFTEN
  ).length;
  const shown = rows.slice(page * PAGE, (page + 1) * PAGE);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const total = data.leftOutTotal ?? voters.reduce((a, v) => a + v.leftOut, 0);
  // How much of it was in its own Poor blocks (likely its fault).
  const thinTotal = voters.some(v => v.thinLeftOut != null)
    ? voters.reduce((a, v) => a + (v.thinLeftOut ?? 0), 0)
    : null;
  const thinShare = thinTotal != null && total ? thinTotal / total : 0;
  // Its In our Poor blocks column: where the API serves it (it used to
  // vanish in an epoch whose total was 0).
  const showThin = seen.current.thin;

  const sortHead = (
    s: Sort,
    label: string,
    title: string,
    className = 'text-end'
  ) => (
    <th
      className={className}
      role="button"
      title={`${title} - sort by it (again to flip)`}
      onClick={() => {
        // Names A-Z first; figures most first.
        setAsc(sort === s ? !asc : s === 'voter');
        setSort(s);
        setPage(0);
      }}
    >
      {label}
      {sort === s ? (asc ? ' ▴' : ' ▾') : ''}
    </th>
  );

  return (
    <div
      id="never-includes"
      style={{ scrollMarginTop: 80, ...staleStyle(stale) }}
    >
      <SectionCard
        title="Producer Omissions"
        icon="slash"
        info={`Every voter its blocks' reward certificates left out at least once this epoch while the voter was online (offline runs aside): how many of its blocks left it out, of those it could have been in. In our Poor blocks: of those, the ones in its Poor blocks (as the Production tab counts them) - where its block left out ${((data.thresholds?.thinShare ?? 0.02) * 100).toFixed(0)}%+ of the stake besides this voter - its own lateness; the rest, this voter's votes alone not reaching it - the path between the two (peering, firewall, region). "Always missed": left out of ${(never * 100).toFixed(0)}%+ of them. Missed in others': how often every other producer misses the voter this epoch (offline aside) - its typical rate, not the cluster's; a voter rarely missed elsewhere but often missed here is this producer failing it. Each voter's own view is its Voting tab.`}
        aside={
          voters.length > 0 ? (
            <ButtonGroup size="sm" className="vx-header-control">
              {(
                [
                  ['all', `All ${voters.length.toLocaleString()}`],
                  ['often', `${(OFTEN * 100).toFixed(0)}%+ ${oftenN}`],
                  ['never', `Always missed ${neverN}`]
                ] as Array<[Filter, string]>
              ).map(([f, label]) => (
                <ToggleButton
                  key={f}
                  id={`omissions-${f}`}
                  type="radio"
                  name="omissions"
                  variant="soft-secondary"
                  value={f}
                  checked={filter === f}
                  disabled={
                    (f === 'never' && !neverN) || (f === 'often' && !oftenN)
                  }
                  onChange={() => {
                    setFilter(f);
                    setPage(0);
                  }}
                >
                  {label}
                </ToggleButton>
              ))}
            </ButtonGroup>
          ) : undefined
        }
      >
        {voters.length === 0 ? (
          <p className="fs-9 text-body-tertiary mb-0">
            Its blocks included every online voter this epoch.
          </p>
        ) : (
          <>
            <p className="fs-9 mb-2">
              Its blocks left out{' '}
              <span className="fw-semibold">
                {voters.length.toLocaleString()}{' '}
                {voters.length === 1 ? 'voter' : 'voters'}
              </span>{' '}
              at least once ({total.toLocaleString()} votes
              {data.blocks != null &&
                ` over ${data.blocks.toLocaleString()} blocks`}
              )
              {thinTotal != null && (
                <span
                  className={
                    thinShare >= 0.25
                      ? 'text-warning-emphasis'
                      : 'text-body-tertiary'
                  }
                  title="Misses in our Poor blocks - blocks that carried under 98% of the online stake, leaving out many voters at once: likely our fault, not the voter's path to us"
                >
                  {' · '}
                  {thinTotal === 0
                    ? "our blocks weren't the cause: each left out only that voter"
                    : `${pct(thinShare)} in our Poor blocks (likely our fault)`}
                </span>
              )}
              {neverN > 0 && (
                <>
                  {' '}
                  ·{' '}
                  <span className="text-danger fw-semibold">
                    {neverN} never included
                  </span>
                </>
              )}
              {!data.complete && (
                <span className="text-body-tertiary"> · so far</span>
              )}
            </p>
            <SteadyTable responsive size="sm" className="data-table fs-9 mb-2">
              <thead>
                <tr>
                  {sortHead('voter', 'Voter', 'Its name', '')}
                  {sortHead('stake', 'Stake', "Its share of the epoch's stake")}
                  {sortHead(
                    'leftOut',
                    'Left out',
                    'Its blocks that left the voter out, of those it could have been in (the voter online)'
                  )}
                  {showThin &&
                    sortHead(
                      'ours',
                      'In our Poor blocks',
                      'Of its Left out, how many were in our Poor blocks - blocks that carried under 98% of the online stake, leaving out many voters at once: likely our fault. The rest left out only this voter: its path to us'
                    )}
                  {sortHead(
                    'rate',
                    'Missed in our blocks',
                    "The share of this producer's blocks that left it out"
                  )}
                  {baseline &&
                    sortHead(
                      'excess',
                      "Missed in others'",
                      "How often this voter is missed by every OTHER producer this epoch (offline aside) - what's typical for it, not the cluster's. Low here beside a high Missed in our blocks: this producer is failing it. Sorts by how much worse this producer is than that"
                    )}
                </tr>
              </thead>
              <tbody>
                {shown.map(v => (
                  <tr key={v.voteAddress}>
                    <td className="text-nowrap">
                      <Link
                        to={recordPath(
                          v.nodeAddress ?? v.voteAddress,
                          epoch,
                          'votes'
                        )}
                        title="Its Voting tab this epoch: its side of these misses"
                      >
                        {v.nodeName || short(v.nodeAddress ?? v.voteAddress)}
                      </Link>
                      {(() => {
                        const g = v.nodeAddress
                          ? geo?.get(v.nodeAddress)
                          : undefined;
                        const parts = [
                          g?.geo?.continent ?? null,
                          placeOf(g),
                          g?.geo?.asnOrganization ?? null
                        ].filter(Boolean);
                        return parts.length ? (
                          <div
                            className="fs-10 text-body-tertiary text-truncate"
                            style={{ maxWidth: 220 }}
                            title={`${parts.join(' · ')} (location ${asOf})`}
                          >
                            {parts.join(' · ')}
                          </div>
                        ) : null;
                      })()}
                    </td>
                    <td
                      className="text-end font-monospace"
                      title={formatLamports(v.stake, 0)}
                    >
                      {(totalStake && formatStakeShare(v.stake, totalStake)) ||
                        formatLamports(v.stake, 0)}
                    </td>
                    <td
                      className="text-end font-monospace text-nowrap"
                      title={
                        v.thinLeftOut != null
                          ? `${v.leftOut.toLocaleString()} left out: ${v.thinLeftOut.toLocaleString()} in our Poor blocks (likely our fault), ${(v.leftOut - v.thinLeftOut).toLocaleString()} otherwise (this voter's path to it)`
                          : undefined
                      }
                    >
                      {v.leftOut.toLocaleString()}
                      <span className="text-body-tertiary">
                        {' '}
                        / {v.slots.toLocaleString()}
                      </span>
                    </td>
                    {showThin && (
                      <td
                        className={`text-end font-monospace text-nowrap fs-10 ${
                          (v.ours ?? 0) >= 0.5
                            ? 'text-warning-emphasis'
                            : 'text-body-tertiary'
                        }`}
                        title={
                          v.thinLeftOut != null
                            ? `${v.thinLeftOut.toLocaleString()} of its ${v.leftOut.toLocaleString()} misses here (${pct(v.ours ?? 0)}) were in our Poor blocks - likely our fault`
                            : undefined
                        }
                      >
                        {v.thinLeftOut != null
                          ? v.thinLeftOut.toLocaleString()
                          : '—'}
                      </td>
                    )}
                    <td className="text-end text-nowrap">
                      <span
                        className={`d-inline-block rounded-1 px-2 font-monospace fs-10 ${
                          v.rate >= never
                            ? 'bg-danger-subtle text-danger'
                            : v.rate >= OFTEN
                              ? 'vx-chip-orange'
                              : 'text-body-tertiary'
                        }`}
                      >
                        {v.rate >= never ? 'always · ' : ''}
                        {pct(v.rate)}
                      </span>
                    </td>
                    {baseline && (
                      <td
                        className="text-end font-monospace text-nowrap fs-10 text-body-tertiary"
                        title={
                          v.baselineShare != null
                            ? `Missed by other producers' blocks ${pct(v.baselineShare)} of the time; by this producer's ${pct(v.rate)}`
                            : undefined
                        }
                      >
                        {v.baselineShare != null ? pct(v.baselineShare) : '—'}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </SteadyTable>
            {pages > 1 && (
              <Pager
                page={page}
                pages={pages}
                total={rows.length}
                pageSize={PAGE}
                shown={shown.length}
                onPrev={() => setPage(p => p - 1)}
                onNext={() => setPage(p => p + 1)}
                onPage={setPage}
              />
            )}
          </>
        )}
      </SectionCard>
    </div>
  );
};

export default ProducerOmissionsCard;
