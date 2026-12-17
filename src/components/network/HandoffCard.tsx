import SectionCard from 'components/common/SectionCard';
import { ProducerRow, ms } from 'components/validator/SkipCausesCard';
import {
  REGIONS,
  REGION_NAME,
  clusterExtra,
  delayTone,
  entryOverhead,
  hasNotarization,
  extraDelay,
  handoffExtra,
  signedMs
} from 'helpers/network';
import { ProducerLeaderboard } from 'providers/vortex-schemas';
import { Table } from 'react-bootstrap';

type Num = number | null | undefined;
type Side = {
  count: number;
  p50Ms: number | null;
  p90Ms: number | null;
  expectedP50Ms?: number | null;
  /** The floor's kind, for the hover. */
  floorLabel?: string;
} | null;

/** "1,367 handoffs · 90th percentile 323 ms · network floor 39 ms", for a
 *  cell's hover. */
const about = (s: Side) =>
  s
    ? [
        `${s.count.toLocaleString()} handoffs`,
        s.p90Ms != null && `90th percentile ${ms(s.p90Ms)}`,
        s.expectedP50Ms != null &&
          `${s.floorLabel ?? 'direct floor'} ${ms(s.expectedP50Ms)}`
      ]
        .filter(Boolean)
        .join(' · ')
    : undefined;

/** An overhead against the cluster's: red when 40+ ms more. */
const slow = (mine: Num, theirs: Num) =>
  delayTone(mine, theirs) === 'danger' ? ' text-danger' : '';

/** One direction's cell, on one line: its overhead (red when 40+ ms
 *  over the cluster's), then how far it is from the cluster's median on
 *  the same route ("−6": 6 ms faster); the cluster's figure, median,
 *  count, 90th percentile and floor on hover. */
const OverheadCell = ({
  mine,
  cluster,
  median,
  side
}: {
  mine: Num;
  cluster: Num;
  median: Num;
  side: Side;
}) => (
  <td
    className="text-end font-monospace"
    title={[
      cluster != null && `cluster median ${signedMs(cluster)}`,
      median != null && `median ${ms(median)}`,
      about(side)
    ]
      .filter(Boolean)
      .join(' · ')}
  >
    <span className={slow(mine, cluster).trim() || undefined}>
      {signedMs(mine)}
    </span>
    {mine != null && cluster != null && (
      <span className="fs-10 fw-normal text-body-tertiary ms-1">
        {mine - cluster > 0 ? '+' : mine - cluster < 0 ? '−' : '±'}
        {Math.abs(Math.round(mine - cluster))}
      </span>
    )}
  </td>
);

/** What the Leader Handoffs table shows (its card's, and the Network
 *  tab's side card's info). */
export const HANDOFF_INFO =
  "To it: its first block after the previous leader's last. From it: the next leader's first block after its last. A handoff holds the receiving leader's first block (~144 ms: Agave ends it 56 ms before its slot is up) plus the wait before it can start: without Fast Leader Handover it starts only once the previous block is notarized - the block reaching the voters through Turbine, then 60% of stake's votes reaching it. The notarization floor is that trip at fiber speed, so the overhead (the median less its block and that floor) is what the model leaves out - replay, vote processing - plus its error (negative: faster than the floor - usually a validator placed in the wrong city). The small figure beside it: its difference from the cluster's median on the same route (−: faster). By region: by where the other leader was, against the notarization floor where its region figures have it, else the direct floor (the distance straight between the two) on both sides - then they run higher than All. Epochs before the notarization floor was recorded use the direct floor throughout. Hover a figure for its count, 90th percentile and floor.";

/**
 * Its handoffs for an epoch in one phone-width table: all of them, then by
 * where the other leader was - the median from the previous leader, its
 * overhead (the median less its first block and the floor: the
 * notarization floor for All, the direct one by region, where only the
 * cluster has notarization floors), the overhead to the next leader
 * where the API has it, and the cluster's on the same basis. Counts,
 * 90th percentiles and floors on hover.
 */
const HandoffCard = ({
  record,
  board,
  bare = false
}: {
  record: ProducerRow | null | undefined;
  board: ProducerLeaderboard | null | undefined;
  /** Just the table and its note, no card (the Map card's side). */
  bare?: boolean;
}) => {
  const pace = record?.slotDuration;
  const it = pace?.handoff;
  if (!record || !pace || !it) return null;
  const cluster = board?.cluster?.slotDuration;
  // A slot that epoch (the cluster's pace within windows), for APIs that
  // don't give the overhead themselves.
  const slotMs = cluster?.inWindow?.p50Ms;
  const out = pace.handoffOut;
  const inBy = pace.handoffByRegion;
  const outBy = pace.handoffOutByRegion;
  const hasOut = !!out;
  const allIn = handoffExtra(pace, slotMs);
  const allOut = handoffExtra(pace, slotMs, 'out');
  const label = (n: boolean) => (n ? 'notarization floor' : 'direct floor');
  type Row = {
    key: string;
    label: string;
    median: Num;
    inSide: Side;
    extraIn: Num;
    outSide: Side;
    extraOut: Num;
    clusterExtra: Num;
    /** The cluster's on its outgoing route, for the To next cell. */
    clusterOut?: Num;
  };
  const rows: Row[] = [
    {
      key: 'all',
      label: 'All',
      median: it.p50Ms,
      inSide: {
        ...it,
        expectedP50Ms: allIn.floorMs,
        floorLabel: label(allIn.notarized)
      },
      extraIn: allIn.extra,
      outSide: out
        ? {
            ...out,
            expectedP50Ms: allOut.floorMs,
            floorLabel: label(allOut.notarized)
          }
        : null,
      extraOut: allOut.extra,
      clusterExtra: handoffExtra(cluster, slotMs).extra
    },
    ...REGIONS.filter(
      r =>
        r !== 'unknown' &&
        ((inBy?.[r]?.count ?? 0) > 0 || (outBy?.[r]?.count ?? 0) > 0)
    ).map(r => {
      const i = inBy?.[r];
      const o = outBy?.[r];
      // The cluster on the same route: from r to its region (in), from
      // its region to r (out).
      const mine = pace.region;
      // On the notarization floor where its region figures have it (the
      // cluster's on the same basis), else the direct one on both sides.
      // No handoffs of its own that way: nothing to match, so the
      // cluster's goes on the notarization floor where it has one.
      const nIn = hasNotarization(i) || !i?.count;
      const nOut = hasNotarization(o) || !o?.count;
      const ein = entryOverhead(i, slotMs, nIn);
      const eout = entryOverhead(o, slotMs, nOut);
      const label = (n: boolean) => (n ? 'notarization floor' : 'direct floor');
      return {
        key: r,
        label: REGION_NAME[r],
        median: i?.p50Ms,
        inSide: i
          ? { ...i, expectedP50Ms: ein.floorMs, floorLabel: label(nIn) }
          : null,
        extraIn: ein.extra,
        outSide: o
          ? { ...o, expectedP50Ms: eout.floorMs, floorLabel: label(nOut) }
          : null,
        extraOut: eout.extra,
        clusterExtra: clusterExtra(cluster, r, mine, slotMs, nIn),
        clusterOut: mine
          ? clusterExtra(cluster, mine, r, slotMs, nOut)
          : undefined
      };
    })
  ];
  const body = (
    <>
      <Table
        size="sm"
        responsive
        className="data-table compact-rows fs-9 mb-0 text-nowrap"
      >
        <thead>
          <tr>
            <th />
            <th
              className="text-end"
              title="Handoffs from the previous leader to it: its median overhead (each handoff less its first block and the floor), and below it the median over every handoff in the cluster on the same route"
            >
              To it
            </th>
            {hasOut && (
              <th
                className="text-end"
                title="Handoffs from it to the next leader: its median overhead, and below it the median over every handoff in the cluster on the same route"
              >
                From it
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.key} className={r.key === 'all' ? 'fw-semibold' : ''}>
              <td className="text-nowrap">{r.label}</td>
              <OverheadCell
                mine={r.extraIn}
                cluster={r.clusterExtra}
                median={r.median}
                side={r.inSide}
              />
              {hasOut && (
                <OverheadCell
                  mine={r.extraOut}
                  cluster={r.clusterOut ?? r.clusterExtra}
                  median={r.outSide?.p50Ms}
                  side={r.outSide}
                />
              )}
            </tr>
          ))}
        </tbody>
      </Table>
      {!inBy && (
        <p className="fs-10 text-body-tertiary mt-2 mb-0">
          By region: not recorded for this epoch yet.
        </p>
      )}
    </>
  );
  return bare ? (
    body
  ) : (
    <SectionCard title="Leader Handoffs" icon="shuffle" info={HANDOFF_INFO}>
      {body}
    </SectionCard>
  );
};

export default HandoffCard;
