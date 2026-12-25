import Badge from 'components/base/Badge';
import { CardSkeleton } from 'components/common/PageSkeleton';
import SectionCard from 'components/common/SectionCard';
import { API_ENDPOINT } from 'helpers/apiEndpoint';
import { builderColor } from 'helpers/builders';
import { getJson } from 'helpers/http';
import { useAppContext } from 'providers/AppProvider';
import { ReactNode, useEffect, useState } from 'react';
import { Table } from 'react-bootstrap';
import { z } from 'zod';

const n = z.number().nullable().catch(null);
const est = z.object({ ratio: n, low: n, high: n }).nullable().catch(null);
const vs = z
  .object({
    diff: n,
    low: n,
    high: n,
    // 'higher' | 'lower' | 'noClearDifference'; null for too few.
    verdict: z.string().nullable().catch(null)
  })
  .nullable()
  .catch(null);
const compareSchema = z.object({
  fromEpoch: z.number(),
  toEpoch: z.number(),
  reference: z.string().nullable().catch(null),
  tail: z
    .object({ tailBlockShare: n, tailIncomeShare: n })
    .nullable()
    .catch(null),
  builders: z
    .array(
      z.object({
        id: z.string(),
        name: z.string().catch(''),
        validators: z.number().catch(0),
        // 'solid' | 'thin' | 'tooFew' (under 10 validators).
        evidence: z.string().catch('tooFew'),
        expected: est,
        typical: est,
        beatShare: n,
        bigBlockShare: n,
        vsReference: z
          .object({ expected: vs, typical: vs })
          .nullable()
          .catch(null)
      })
    )
    .catch([])
});
type Compare = z.infer<typeof compareSchema>;
type Builder = Compare['builders'][number];
type Est = Builder['expected'];
type Measure = 'expected' | 'typical';

// One read per session.
let request: Promise<Compare | null> | null = null;

const VERDICT: Record<string, [string, 'secondary' | 'success' | 'warning']> = {
  noClearDifference: ['No clear difference', 'secondary'],
  higher: ['Higher', 'success'],
  lower: ['Lower', 'warning']
};
const MEASURE: Record<Measure, string> = {
  expected: 'Expected income',
  typical: 'Typical block'
};

const x2 = (v: number | null) => (v == null ? '-' : `${v.toFixed(2)}×`);
const pct = (v: number | null) =>
  v == null ? '-' : `${(v * 100).toFixed(v < 0.1 ? 1 : 0)}%`;

/** An estimate's dot and its 95% range on [lo, hi]; 1× (as much as the
 *  blocks around it) dashed where it's on the scale. */
const Range = ({
  e,
  lo,
  hi,
  color
}: {
  e: Est;
  lo: number;
  hi: number;
  color: string;
}) => {
  if (e?.ratio == null || e.low == null || e.high == null)
    return <span className="text-body-tertiary fs-10">-</span>;
  const x = (t: number) => `${((t - lo) / (hi - lo)) * 100}%`;
  return (
    <div
      className="position-relative"
      style={{ height: 18, minWidth: 110 }}
      title={`${x2(e.ratio)} (95% range ${x2(e.low)}–${x2(e.high)})`}
    >
      <div
        className="position-absolute bg-body-secondary"
        style={{ left: 0, right: 0, top: 8, height: 2 }}
      />
      {lo <= 1 && 1 <= hi && (
        <div
          className="position-absolute"
          style={{
            left: x(1),
            top: 1,
            bottom: 1,
            borderLeft: '1px dashed var(--vx-quaternary-color)'
          }}
        />
      )}
      <div
        className="position-absolute rounded-pill"
        style={{
          left: x(e.low),
          width: `calc(${x(e.high)} - ${x(e.low)})`,
          top: 5,
          height: 8,
          minWidth: 4,
          background: color,
          opacity: 0.35
        }}
      />
      <div
        className="position-absolute rounded-circle"
        style={{
          left: `calc(${x(e.ratio)} - 5px)`,
          top: 4,
          width: 10,
          height: 10,
          background: color
        }}
      />
    </div>
  );
};

/** A scale spanning every shown estimate's range, a little padded. */
const scaleOf = (bs: Builder[], m: Measure): [number, number] => {
  const vals = bs
    .flatMap(b => [b[m]?.low, b[m]?.high])
    .filter((v): v is number => v != null);
  if (!vals.length) return [0, 1];
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const pad = (hi - lo) * 0.08 || 0.05;
  return [lo - pad, hi + pad];
};

const Dot = ({ color, faded }: { color: string; faded?: boolean }) => (
  <span
    className="d-inline-block rounded-circle me-2 flex-shrink-0"
    style={{ width: 8, height: 8, background: color, opacity: faded ? 0.5 : 1 }}
  />
);

/**
 * Which builder pays more, over the last 10 epochs
 * (/cluster/block-builders/compare): each block against the blocks around
 * it, resampled by validator for 95% ranges - one epoch's average is
 * reordered by a few huge blocks. A verdict per measure against the
 * reference builder, then a row per builder (a block per builder on a
 * phone): expected income and the typical block as estimate + range,
 * how often its blocks beat their neighbors, its share of 4x+ blocks.
 * Builders with too few validators are shown without ranges.
 */
const BuilderCompareCard = () => {
  const { getThemeColor } = useAppContext();
  const [data, setData] = useState<Compare | null | undefined>();
  useEffect(() => {
    let alive = true;
    (request ??= getJson(`${API_ENDPOINT}/cluster/block-builders/compare`)
      .then(j => compareSchema.parse(j))
      .catch(() => null)).then(d => alive && setData(d));
    return () => {
      alive = false;
    };
  }, []);
  // Loading: its place, at its loaded height (desktop); none if it failed.
  if (data === undefined) return <CardSkeleton kind="table" height={401} />;
  if (!data) return null;
  // Solid evidence first (most validators first), then wide ranges, then
  // too few to compare.
  const RANK: Record<string, number> = { solid: 0, thin: 1, tooFew: 2 };
  const builders = [...data.builders].sort(
    (a, b) =>
      (RANK[a.evidence] ?? 3) - (RANK[b.evidence] ?? 3) ||
      b.validators - a.validators
  );
  const ref = data.builders.find(b => b.id === data.reference);
  const shown = data.builders.filter(b => b.evidence !== 'tooFew');
  const scale = {
    expected: scaleOf(shown, 'expected'),
    typical: scaleOf(shown, 'typical')
  };
  const colorOf = (b: Builder) => builderColor(b.id, getThemeColor);
  // The verdict lines: every solid builder against the reference.
  const verdicts = (m: Measure): ReactNode[] =>
    data.builders
      .filter(
        b =>
          b.id !== data.reference &&
          b.evidence === 'solid' &&
          b.vsReference?.[m]?.verdict
      )
      .map(b => {
        const v = b.vsReference![m]!;
        const [label, tone] = VERDICT[v.verdict!] ?? [v.verdict!, 'secondary'];
        return (
          <span key={b.id} className="text-nowrap">
            {b.name} <Badge bg={tone}>{label}</Badge>
          </span>
        );
      });
  const badge = (b: Builder) =>
    b.evidence === 'thin' ? (
      <Badge bg="warning" className="ms-2">
        Wide range
      </Badge>
    ) : b.evidence === 'tooFew' ? (
      <Badge bg="secondary" className="ms-2">
        Too few to compare
      </Badge>
    ) : null;
  const t = data.tail;
  return (
    <SectionCard
      title="Which Builder Pays More?"
      icon="award"
      info="Each block's income against the blocks around it (the same moment's going rate), over the last 10 completed epochs, by the builder its leader ran. Ranges are 95%, from resampling validators. Expected income: the average, carried by a few huge blocks; typical block: the median-like middle. Verdicts compare each builder with the reference; overlapping ranges are no clear difference."
      aside={
        <span className="fs-10 text-body-tertiary text-nowrap">
          epochs {data.fromEpoch}–{data.toEpoch}
        </span>
      }
    >
      {ref && (
        <div className="d-flex flex-column gap-1 fs-9 mb-3">
          {(['expected', 'typical'] as Measure[]).map(m => (
            <div
              key={m}
              className="d-flex flex-wrap align-items-baseline column-gap-3 row-gap-1"
            >
              <span className="fw-semibold">
                {MEASURE[m]} vs {ref.name}:
              </span>
              {verdicts(m)}
            </div>
          ))}
          {t?.tailIncomeShare != null && t.tailBlockShare != null && (
            <div className="fs-10 text-body-tertiary">
              Blocks 8×+ their neighbors are {pct(t.tailBlockShare)} of blocks
              but {pct(t.tailIncomeShare)} of income, so one epoch can reorder
              builders: these are 10 epochs, with ranges.
            </div>
          )}
        </div>
      )}
      {/* Phones: a block per builder. */}
      <div className="d-md-none fs-9">
        {builders.map(b => (
          <div
            key={b.id}
            className={`py-2 border-top border-translucent ${b.evidence === 'tooFew' ? 'text-body-tertiary' : ''}`}
          >
            <div className="d-flex align-items-center flex-wrap fw-semibold mb-1">
              <Dot color={colorOf(b)} faded={b.evidence === 'tooFew'} />
              {b.name}
              <span className="text-body-tertiary fw-normal fs-10 ms-2">
                {b.validators.toLocaleString()} validator
                {b.validators === 1 ? '' : 's'}
                {b.id === data.reference ? ' · reference' : ''}
              </span>
              {badge(b)}
            </div>
            {b.evidence === 'tooFew' ? (
              <div className="fs-10">
                Not enough to tell luck from the builder
              </div>
            ) : (
              <>
                {(['expected', 'typical'] as Measure[]).map(m => (
                  <div
                    key={m}
                    className="d-flex align-items-center gap-2 fs-10"
                  >
                    <span className="text-body-tertiary" style={{ width: 62 }}>
                      {m === 'expected' ? 'Expected' : 'Typical'}
                    </span>
                    <span
                      className="font-monospace fw-semibold"
                      style={{ width: 42 }}
                    >
                      {x2(b[m]?.ratio ?? null)}
                    </span>
                    <div className="flex-grow-1">
                      <Range
                        e={b[m]}
                        lo={scale[m][0]}
                        hi={scale[m][1]}
                        color={colorOf(b)}
                      />
                    </div>
                  </div>
                ))}
                <div className="fs-10 text-body-tertiary">
                  Beats neighbors {pct(b.beatShare)} · 4×+ blocks{' '}
                  {pct(b.bigBlockShare)}
                </div>
              </>
            )}
          </div>
        ))}
      </div>
      <Table
        size="sm"
        responsive
        className="data-table fs-9 mb-0 text-nowrap d-none d-md-table"
      >
        <thead>
          <tr>
            <th>Builder</th>
            <th className="text-end">Validators</th>
            <th>Expected income</th>
            <th>Typical block</th>
            <th className="text-end">Beats neighbors</th>
            <th className="text-end">4×+ blocks</th>
          </tr>
        </thead>
        <tbody>
          {builders.map(b =>
            b.evidence === 'tooFew' ? (
              <tr key={b.id} className="text-body-tertiary">
                <td className="fw-semibold">
                  <Dot color={colorOf(b)} faded />
                  {b.name}
                  {badge(b)}
                </td>
                <td className="text-end font-monospace">
                  {b.validators.toLocaleString()}
                </td>
                <td colSpan={2} className="fs-10">
                  Not enough validators to tell luck from the builder
                </td>
                <td className="text-end">-</td>
                <td className="text-end">-</td>
              </tr>
            ) : (
              <tr key={b.id}>
                <td className="fw-semibold">
                  <Dot color={colorOf(b)} />
                  {b.name}
                  {b.id === data.reference && (
                    <span className="text-body-tertiary fw-normal fs-10 ms-2">
                      reference
                    </span>
                  )}
                  {badge(b)}
                </td>
                <td className="text-end font-monospace">
                  {b.validators.toLocaleString()}
                </td>
                {(['expected', 'typical'] as Measure[]).map(m => (
                  <td key={m} style={{ minWidth: 190 }}>
                    <div className="d-flex align-items-center gap-2">
                      <span
                        className="font-monospace fw-semibold"
                        style={{ width: 44 }}
                      >
                        {x2(b[m]?.ratio ?? null)}
                      </span>
                      <div className="flex-grow-1">
                        <Range
                          e={b[m]}
                          lo={scale[m][0]}
                          hi={scale[m][1]}
                          color={colorOf(b)}
                        />
                      </div>
                    </div>
                  </td>
                ))}
                <td className="text-end font-monospace">{pct(b.beatShare)}</td>
                <td className="text-end font-monospace">
                  {pct(b.bigBlockShare)}
                </td>
              </tr>
            )
          )}
        </tbody>
      </Table>
      <div className="fs-10 text-body-tertiary mt-2">
        Dot: the estimate · bar: its 95% range · dashed: 1×, as much as the
        blocks around it.
      </div>
    </SectionCard>
  );
};

export default BuilderCompareCard;
