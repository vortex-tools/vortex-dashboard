import SectionCard from 'components/common/SectionCard';
import { compactSol } from 'components/pools/pools';
import { Reception } from 'providers/vortex-schemas';
import { Badge } from 'react-bootstrap';

const NODE: Record<string, string> = {
  fra: 'Frankfurt',
  tyo: 'Tokyo',
  lax: 'Los Angeles'
};

type Tone = 'success' | 'warning' | 'danger' | 'secondary';
const VERDICT: Record<string, [label: string, tone: Tone, what: string]> = {
  inTime: [
    'In time',
    'success',
    'Complete, replayed and frozen before its timeout'
  ],
  completeLate: [
    'Complete late',
    'warning',
    'All its shreds came, but after its timeout'
  ],
  replayedLate: [
    'Replayed late',
    'warning',
    'Complete in time, frozen after its timeout'
  ],
  neverComplete: [
    'Never complete',
    'danger',
    'Some shreds came, never all of them'
  ],
  noShreds: [
    'No shreds',
    'secondary',
    'Not one shred of the block reached the node'
  ],
  died: ['Died', 'danger', 'Replay marked the block dead'],
  neverFrozen: ['Never frozen', 'danger', 'Complete, but replay never froze it']
};

const ms = (x: number) => `${Math.round(x).toLocaleString()} ms`;
const pctOf = (x: number | null) =>
  x == null ? '-' : `${(x * 100).toFixed(x < 0.1 ? 1 : 0)}%`;

/**
 * How Vortex's own nodes received the slot's block
 * (/slot alpenglow.reception): a line per node - its verdict, a timeline
 * from the first shred to complete and frozen (its vote and the skip
 * timeout marked), and how the shreds came (Turbine, repair, recovered).
 * Staging only for now.
 */
const SlotReception = ({ rows }: { rows: Reception[] }) => {
  // One time axis for every node: from the earliest event to the latest.
  const times = rows.flatMap(r =>
    [
      r.firstShredAt,
      r.completeAt,
      r.frozenAt,
      r.deadAt,
      r.timeoutAt,
      r.notarizeVoteAt,
      r.skipVoteAt
    ].filter((t): t is number => t != null)
  );
  const t0 = Math.min(...times);
  const span = Math.max(1, Math.max(...times) - t0);
  const x = (t: number) => `${((t - t0) / span) * 100}%`;
  return (
    <SectionCard
      title="What Our Nodes Saw"
      icon="server"
      aside={
        <span className="fs-10 text-body-tertiary text-nowrap">
          0–{ms(span)} from the first event
        </span>
      }
      info="How Vortex's own nodes received this block - what they saw, not when the cluster had it (Turbine timing depends on each node's stake and place in the tree). A line per node: its verdict, a timeline on one scale for every node from the first shred to complete (all shreds) and frozen (replayed), its vote and skip timeout marked, then its shreds by path: Turbine, repair, recovered by erasure coding."
    >
      <div className="d-flex flex-column gap-2 fs-9">
        {rows.map(r => {
          const [label, tone, what] = VERDICT[r.verdict ?? ''] ?? [
            r.verdict ?? '-',
            'secondary',
            ''
          ];
          const total = r.viaTurbine + r.viaRepair;
          return (
            // One line from tablet width; on a phone the timeline drops
            // to a line of its own under the rest (vx-recep: user.scss).
            <div
              key={r.node}
              className="vx-recep d-flex flex-wrap align-items-center column-gap-3 row-gap-1 text-nowrap"
            >
              <span className="vx-recep-node fw-semibold">
                {NODE[r.node] ?? r.node}
              </span>
              <span className="vx-recep-verdict">
                <Badge bg={tone} title={what}>
                  {label}
                </Badge>
              </span>
              {/* Its stake and place in the Turbine tree: why its
                  timing is what it is. */}
              <span
                className="vx-recep-stake text-body-secondary fs-10"
                title={
                  r.treeLayer
                    ? `Its odds in this epoch's Turbine tree: root ${pctOf(r.treeLayer.root)}, layer 1 ${pctOf(r.treeLayer.layer1)}, layer 2 or deeper ${pctOf(r.treeLayer.layer2Plus)}`
                    : undefined
                }
              >
                {r.staked == null
                  ? '-'
                  : r.staked
                    ? `Staked ${r.stake ? compactSol(r.stake) : ''} · ${pctOf(r.treeLayer?.layer1 ?? null)} layer 1`
                    : 'Unstaked · layer 2+'}
              </span>
              {/* The timeline: received (first shred to complete) as a
                  bar, replay on to frozen as its tail; the vote a dot, the
                  timeout a red tick. */}
              <div
                className="vx-recep-tl position-relative"
                style={{ height: 16 }}
              >
                <div
                  className="position-absolute bg-body-secondary rounded-pill"
                  style={{ left: 0, right: 0, top: 7, height: 2 }}
                />
                {r.firstShredAt != null && r.completeAt != null && (
                  <div
                    className="position-absolute bg-success rounded-pill"
                    title={`First shred to complete: ${ms(r.completeAt - r.firstShredAt)}`}
                    style={{
                      left: x(r.firstShredAt),
                      width: `calc(${x(r.completeAt)} - ${x(r.firstShredAt)})`,
                      top: 4,
                      height: 8,
                      minWidth: 3
                    }}
                  />
                )}
                {r.completeAt != null && r.frozenAt != null && (
                  <div
                    className="position-absolute bg-success opacity-50 rounded-end"
                    title={`Complete to frozen: ${ms(r.frozenAt - r.completeAt)}`}
                    style={{
                      left: x(r.completeAt),
                      width: `calc(${x(r.frozenAt)} - ${x(r.completeAt)})`,
                      top: 4,
                      height: 8,
                      minWidth: 2
                    }}
                  />
                )}
                {(r.notarizeVoteAt ?? r.skipVoteAt) != null && (
                  <span
                    className={`position-absolute rounded-circle border border-2 border-body-emphasis ${r.notarizeVoteAt != null ? 'bg-success' : 'bg-warning'}`}
                    title={
                      r.notarizeVoteAt != null
                        ? 'Its notarize vote'
                        : 'Its skip vote'
                    }
                    style={{
                      left: `calc(${x((r.notarizeVoteAt ?? r.skipVoteAt)!)} - 5px)`,
                      top: 3,
                      width: 10,
                      height: 10
                    }}
                  />
                )}
                {r.timeoutAt != null && (
                  <span
                    className="position-absolute bg-danger"
                    title="Its skip timeout"
                    style={{
                      left: x(r.timeoutAt),
                      top: 0,
                      width: 2,
                      height: 16
                    }}
                  />
                )}
              </div>
              <span className="vx-recep-time text-body-tertiary fs-10">
                {r.firstShredAt != null && r.completeAt != null
                  ? `complete in ${ms(r.completeAt - r.firstShredAt)}`
                  : '-'}
              </span>
              <span
                className="vx-recep-shreds text-body-tertiary fs-10"
                title={`${r.viaTurbine} by Turbine, ${r.viaRepair} by repair, ${r.recovered} recovered`}
              >
                {total
                  ? `${Math.round((r.viaTurbine / total) * 100)}% Turbine · ${r.viaRepair.toLocaleString()} repaired`
                  : '-'}
              </span>
            </div>
          );
        })}
      </div>
    </SectionCard>
  );
};

export default SlotReception;
