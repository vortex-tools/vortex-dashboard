import ReactEChartsCore from 'echarts-for-react/lib/core';
import { BarChart, LineChart } from 'echarts/charts';
import {
  GridComponent,
  MarkAreaComponent,
  MarkLineComponent,
  TooltipComponent
} from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import Badge, { BadgeBg } from 'components/base/Badge';
import SteadyTable from 'components/base/SteadyTable';
import BackLink from 'components/common/BackLink';
import PageSkeleton, { SKELETON } from 'components/common/PageSkeleton';
import SectionCard from 'components/common/SectionCard';
import StatCard from 'components/common/StatCard';
import ValidatorLink from 'components/common/ValidatorLink';
import UntrackedState from 'components/common/UntrackedState';
import useClusterConsensus, {
  COHORT_CUTS,
  Cohort,
  CohortCut,
  SkipCauses
} from 'hooks/useClusterConsensus';
import { HIGH_SKIP_RATE } from 'hooks/useClusterSkips';
import { useAppContext } from 'providers/AppProvider';
import { useMemo } from 'react';
import { ButtonGroup, Col, Form, Row, ToggleButton } from 'react-bootstrap';
import { Link, useSearchParams } from 'react-router';

echarts.use([
  LineChart,
  BarChart,
  GridComponent,
  MarkAreaComponent,
  MarkLineComponent,
  TooltipComponent,
  CanvasRenderer
]);

/** The windows offered, and each one's bucket. */
const WINDOWS: Array<[minutes: number, bucket: number, label: string]> = [
  [5, 1, '5 min'],
  [60, 1, '1 hour'],
  [360, 5, '6 hours']
];

/** Skip causes, in the order shown: what each means, its chip's tint
 *  and its colour in bars and the chart. */
const CAUSES: Array<
  [
    key: keyof SkipCauses,
    label: string,
    chip: BadgeBg,
    why: string,
    color: string
  ]
> = [
  [
    'notReceivedInTime',
    "Didn't reach voters",
    'danger',
    "The leader built a block, but only its own notarize vote came back: the others didn't receive it in time",
    'danger'
  ],
  [
    'lateBlock',
    'Late block',
    'info',
    'Others notarized the block too, but too late: the skip certificate won',
    'info'
  ],
  [
    'offline',
    'Leader offline',
    'secondary',
    'No block, and the leader cast no vote at all on the slot: down, not just slow',
    'emphasis-color'
  ],
  [
    'notProduced',
    'Not produced',
    'secondary',
    'No block got a notarize vote, though the leader was voting',
    'tertiary-color'
  ],
  [
    'duplicate',
    'Duplicate',
    'warning',
    'Notarize votes for two or more versions of the block',
    'warning'
  ],
  [
    'parentSkipped',
    'Went down with the window',
    'secondary',
    'A later slot of a leader window whose earlier slot was skipped: lost with it (never a root cause)',
    'border-color'
  ],
  [
    'unknown',
    'Unknown',
    'secondary',
    'Not classified yet, or no complete vote-pool record',
    'quaternary-color'
  ]
];

/** What went wrong, for a total: its failed leader windows by root cause
 *  where the API counts windows (a failed window loses ~4 slots, so slots
 *  overstate it), else its skipped slots by cause. */
type Counts = {
  slots: number;
  skipped: number;
  skipRate?: number | null;
  skipCauses: SkipCauses;
  windows?: number | null;
  failedWindows?: number | null;
  windowCauses?: SkipCauses | null;
};
const byWindow = (t: Counts) => t.windows != null && t.failedWindows != null;
/** The failed-window rate, else the skip rate. */
const failRate = (t: Counts) =>
  byWindow(t)
    ? t.windows
      ? t.failedWindows! / t.windows
      : null
    : (t.skipRate ?? (t.slots ? t.skipped / t.slots : null));
const causesOf = (t: Counts) =>
  byWindow(t) && t.windowCauses ? t.windowCauses : t.skipCauses;

const pct = (v: number | null | undefined, d = 1) =>
  v == null ? '—' : `${(v * 100).toFixed(d)}%`;
const hhmm = (t: number) =>
  new Date(t * 1000).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit'
  });

/** A row of cells, one per bucket, shaded by skip rate (as Skips, Last
 *  Hour on /status). */
const HeatStrip = ({
  buckets,
  height = 18
}: {
  buckets: Array<{ start: number; slots: number; skipped: number }>;
  height?: number;
}) => {
  const { getThemeColor } = useAppContext();
  const warn = getThemeColor('warning');
  const ok = getThemeColor('success');
  return (
    <div className="d-flex" style={{ gap: buckets.length > 90 ? 0 : 1 }}>
      {buckets.map(b => {
        const r = b.slots ? b.skipped / b.slots : 0;
        const high = r >= HIGH_SKIP_RATE;
        return (
          <div
            key={b.start}
            className="flex-grow-1"
            title={`${hhmm(b.start)}: ${b.skipped} of ${b.slots} skipped (${pct(r)})`}
            style={{
              height,
              minWidth: 1,
              background: high ? warn : ok,
              opacity: high
                ? 0.35 + 0.65 * Math.min(1, r / (HIGH_SKIP_RATE * 4))
                : 0.12 + 0.5 * (r / HIGH_SKIP_RATE)
            }}
          />
        );
      })}
    </div>
  );
};

/** A cohort's display name: the API gives its key (a builder or client
 *  name, a country code...; DoubleZero's are named, or connected / not
 *  connected on older APIs),
 *  'unknown' where the directory doesn't say. */
const cohortName = (by: CohortCut, key: string) =>
  key === 'unknown'
    ? 'Unknown'
    : by === 'doubleZero' && key === 'connected'
      ? 'On DoubleZero'
      : by === 'doubleZero' && key === 'not connected'
        ? 'Not on DoubleZero'
        : by === 'builder' && key === 'none'
          ? 'No known builder'
          : key;

/** A bar split by skip cause. */
const CauseBar = ({ causes }: { causes: SkipCauses }) => {
  const { getThemeColor } = useAppContext();
  const total = CAUSES.reduce((a, [k]) => a + causes[k], 0);
  if (!total) return <div className="fs-10 text-body-tertiary">No skips</div>;
  return (
    <div
      className="d-flex rounded-pill overflow-hidden"
      style={{ height: 6 }}
      title={CAUSES.filter(([k]) => causes[k])
        .map(([k, l]) => `${l}: ${causes[k]}`)
        .join(' · ')}
    >
      {CAUSES.map(([k, , , , color]) =>
        causes[k] ? (
          <div
            key={k}
            style={{
              width: `${(causes[k] / total) * 100}%`,
              background: getThemeColor(color)
            }}
          />
        ) : null
      )}
    </div>
  );
};

const CohortCard = ({
  c,
  by,
  total
}: {
  c: Cohort;
  by: CohortCut;
  total: number;
}) => {
  // Under 1% of the window's slots: a small sample, dimmed and not
  // flagged.
  const small = c.slotShare < 0.01;
  // High: at 2%+, and (where the API says what's normal for it) at least
  // twice its own rate last epoch - Raiku or no-builder leaders skip more
  // every day.
  const rate = failRate(c) ?? 0;
  const high =
    !small &&
    rate >= HIGH_SKIP_RATE &&
    (c.baselineSkipRate == null || rate >= 2 * c.baselineSkipRate);
  return (
    <div
      className={`h-100 bg-body-emphasis rounded border p-3 ${high ? 'border-warning' : ''} ${small ? 'opacity-50' : ''}`}
      title={
        small
          ? 'Under 1% of the window\u2019s slots: a small sample'
          : undefined
      }
    >
      <div className="d-flex justify-content-between align-items-baseline gap-2">
        <span className="fw-semibold text-truncate">
          {cohortName(by, c.key)}
        </span>
        <span
          className={`fs-7 fw-bold font-monospace ${high ? 'text-warning-emphasis' : ''}`}
        >
          {pct(failRate(c))}
        </span>
      </div>
      <div className="fs-10 text-body-tertiary mb-2">
        {c.validators != null &&
          `${c.validators.toLocaleString()} validators, `}
        {c.leaders.toLocaleString()} led · {pct(c.slotShare, 0)} of slots ·{' '}
        {byWindow(c)
          ? `${(c.failedWindows ?? 0).toLocaleString()} of ${(c.windows ?? 0).toLocaleString()} windows failed (${c.skipped.toLocaleString()} slots)`
          : `${c.skipped.toLocaleString()} of ${c.slots.toLocaleString()} skipped`}
        {total ? ` (${pct(c.skipped / total, 0)} of all skips)` : ''}
        {c.baselineSkipRate != null && (
          <>
            {' '}
            · normal{' '}
            {pct(c.baselineSkipRate, c.baselineSkipRate < 0.01 ? 2 : 1)}
          </>
        )}
      </div>
      <HeatStrip buckets={c.buckets} height={16} />
      <div className="mt-2">
        <CauseBar causes={causesOf(c)} />
      </div>
      <div className="fs-10 text-body-tertiary mt-2">
        Fast {pct(c.fast / Math.max(1, c.fast + c.slow), 0)} · lag p50{' '}
        {c.finalizationLagMsP50 ?? '—'} ms
      </div>
    </div>
  );
};

/**
 * Cluster Health (staging): the cluster's consensus over the last
 * 5 minutes to 6 hours at a glance, and split by validator cohorts
 * (builder, client, provider, DoubleZero...), so an incident like
 * 2026-12-14's - Harmonic-built and DoubleZero leaders' blocks not
 * reaching voters - is obvious at once. From /cluster/consensus.
 */
const ClusterHealth = () => {
  const { getThemeColor } = useAppContext();
  const [params, setParams] = useSearchParams();
  const win =
    WINDOWS.find(w => String(w[0]) === params.get('window')) ?? WINDOWS[1];
  const by = (COHORT_CUTS.find(([k]) => k === params.get('by'))?.[0] ??
    'builder') as CohortCut;
  const set = (k: string, v: string) =>
    setParams(
      p => {
        p.set(k, v);
        return p;
      },
      { replace: true }
    );
  const data = useClusterConsensus(win[0], win[1], by);

  const option = useMemo(() => {
    if (!data) return null;
    const t = data.buckets.map(b => b.start * 1000);
    // Failed windows where counted, else skipped slots.
    const windowed = byWindow(data.totals);
    const skip = data.buckets.map(b => (failRate(b) ?? 0) * 100);
    const fast = data.buckets.map(b =>
      b.fast + b.slow ? (b.fast / (b.fast + b.slow)) * 100 : null
    );
    // Shade the incidents: the API's (2%+ and twice the baseline), else
    // the runs of buckets at the high skip rate.
    const areas: Array<[{ xAxis: number }, { xAxis: number }]> = (
      data.incidents ?? []
    ).map(x => [{ xAxis: x.start * 1000 }, { xAxis: x.end * 1000 }]);
    let runStart: number | null = null;
    if (!data.incidents)
      data.buckets.forEach((b, i) => {
        const high = skip[i] >= HIGH_SKIP_RATE * 100;
        if (high && runStart == null) runStart = t[i];
        if ((!high || i === data.buckets.length - 1) && runStart != null) {
          areas.push([
            { xAxis: runStart },
            { xAxis: high ? t[i] + data.bucketMinutes * 60_000 : t[i] }
          ]);
          runStart = null;
        }
      });
    const muted = getThemeColor('tertiary-color');
    const grid = getThemeColor('border-color');
    return {
      animation: false,
      tooltip: { trigger: 'axis', confine: true },
      axisPointer: { link: [{ xAxisIndex: 'all' }] },
      grid: [
        { left: 4, right: 40, top: 12, height: '50%', containLabel: true },
        { left: 4, right: 40, top: '68%', bottom: 4, containLabel: true }
      ],
      xAxis: [
        {
          type: 'time',
          gridIndex: 0,
          axisLabel: { show: false },
          splitLine: { show: false }
        },
        {
          type: 'time',
          gridIndex: 1,
          splitNumber: 6,
          axisLabel: { color: muted, fontSize: 10 },
          splitLine: { show: false }
        }
      ],
      yAxis: [
        {
          type: 'value',
          gridIndex: 0,
          min: 0,
          axisLabel: { color: muted, fontSize: 10, formatter: '{value}%' },
          splitLine: { lineStyle: { color: grid } }
        },
        {
          type: 'value',
          gridIndex: 0,
          min: 0,
          max: 100,
          position: 'right',
          axisLabel: { color: muted, fontSize: 10, formatter: '{value}%' },
          splitLine: { show: false }
        },
        {
          type: 'value',
          gridIndex: 1,
          min: 0,
          splitNumber: 2,
          axisLabel: { color: muted, fontSize: 10 },
          splitLine: { lineStyle: { color: grid } }
        }
      ],
      series: [
        {
          name: windowed ? 'Failed windows' : 'Skip rate',
          type: 'line',
          xAxisIndex: 0,
          yAxisIndex: 0,
          symbol: 'none',
          color: getThemeColor('warning'),
          areaStyle: { opacity: 0.2 },
          // A partial bucket's rate swings on a few slots: left out.
          data: t.map((x, i) => [
            x,
            data.buckets[i].partial ? null : +skip[i].toFixed(2)
          ]),
          markArea: {
            silent: true,
            itemStyle: { color: getThemeColor('warning'), opacity: 0.08 },
            data: areas
          },
          markLine: {
            silent: true,
            symbol: 'none',
            label: { show: false },
            lineStyle: { color: getThemeColor('warning'), type: 'dashed' },
            data: [{ yAxis: HIGH_SKIP_RATE * 100 }]
          }
        },
        {
          name: 'Fast-finalized',
          type: 'line',
          xAxisIndex: 0,
          yAxisIndex: 1,
          symbol: 'none',
          color: getThemeColor('success'),
          lineStyle: { width: 1.25 },
          data: t.map((x, i) => [
            x,
            fast[i] == null || data.buckets[i].partial
              ? null
              : +fast[i]!.toFixed(1)
          ])
        },
        ...CAUSES.map(([k, label, , , color]) => ({
          name: label,
          type: 'bar',
          stack: 'causes',
          xAxisIndex: 1,
          yAxisIndex: 2,
          color: getThemeColor(color),
          barCategoryGap: '10%',
          data: data.buckets.map(b => [b.start * 1000, causesOf(b)[k]])
        }))
      ]
    };
  }, [data, getThemeColor]);

  const allSkips = data?.totals.skipped ?? 0;
  const fastShare = data
    ? data.totals.fast / Math.max(1, data.totals.fast + data.totals.slow)
    : null;

  return (
    <div className="mb-9">
      <div className="page-header row g-3 align-items-start justify-content-between">
        <div className="col-auto">
          <h1 className="h3">Cluster Health</h1>
          <p className="text-body-tertiary lh-sm mb-0 mt-1">
            Consensus over the last {win[2]}, and which validators it went wrong
            for
          </p>
        </div>
        <div className="col-auto d-flex flex-wrap gap-2 align-items-center">
          <ButtonGroup size="sm">
            {WINDOWS.map(([m, , l]) => (
              <ToggleButton
                key={m}
                id={`health-window-${m}`}
                type="radio"
                name="health-window"
                variant="soft-secondary"
                value={m}
                checked={win[0] === m}
                onChange={() => set('window', String(m))}
              >
                {l}
              </ToggleButton>
            ))}
          </ButtonGroup>
          <BackLink to="/status" label="Live status" />
        </div>
      </div>
      {data === null ? (
        <UntrackedState>
          Consensus health isn&apos;t available from this API right now.
        </UntrackedState>
      ) : !data || !option ? (
        <PageSkeleton rows={SKELETON.clusterHealth} />
      ) : (
        <div className="d-flex flex-column gap-3">
          <Row className="g-3">
            <Col xs={6} lg>
              {/* Failed leader windows lead where the API counts them:
                  a failed window loses ~4 slots, so the slot rate
                  overstates how often things go wrong. */}
              {byWindow(data.totals) ? (
                <StatCard
                  label="Failed Windows"
                  value={pct(failRate(data.totals), 2)}
                  tone={
                    (failRate(data.totals) ?? 0) >= HIGH_SKIP_RATE
                      ? 'warning'
                      : undefined
                  }
                  sublabel={`${(data.totals.failedWindows ?? 0).toLocaleString()} of ${(data.totals.windows ?? 0).toLocaleString()} leader windows · ${pct(data.totals.skipRate, 1)} of slots skipped`}
                />
              ) : (
                <StatCard
                  label="Skip Rate"
                  value={pct(data.totals.skipRate, 2)}
                  tone={
                    (data.totals.skipRate ?? 0) >= HIGH_SKIP_RATE
                      ? 'warning'
                      : undefined
                  }
                  sublabel={`${data.totals.skipped.toLocaleString()} of ${data.totals.slots.toLocaleString()} slots${data.baselineSkipRate != null ? ` · ${pct(data.baselineSkipRate, data.baselineSkipRate < 0.01 ? 2 : 1)} last epoch` : ''}`}
                />
              )}
            </Col>
            <Col xs={6} lg>
              <StatCard
                label="Fast-Finalized"
                value={pct(fastShare, 1)}
                sublabel={`${data.totals.fast.toLocaleString()} of ${(data.totals.fast + data.totals.slow).toLocaleString()} blocks`}
              />
            </Col>
            <Col xs={6} lg>
              <StatCard
                label="Finalization Lag"
                value={`${data.totals.finalizationLagMsP50 ?? '—'} ms`}
                sublabel={`p90 ${data.totals.finalizationLagMsP90 ?? '—'} ms`}
              />
            </Col>
            <Col xs={6} lg>
              <StatCard
                label="Notarize Stake"
                value={pct(
                  data.totals.notarizePpbP50 == null
                    ? null
                    : data.totals.notarizePpbP50 / 1e9,
                  1
                )}
                sublabel={`p10 ${pct(data.totals.notarizePpbP10 == null ? null : data.totals.notarizePpbP10 / 1e9, 1)}, per block`}
              />
            </Col>
            <Col xs={6} lg>
              <StatCard
                label="Timeout Slots"
                value={data.totals.timeoutSlots.toLocaleString()}
                sublabel={`${pct(data.totals.timeoutSlots / Math.max(1, data.totals.slots), 1)}: 5%+ of stake voted skip`}
              />
            </Col>
          </Row>

          <SectionCard
            title="Over Time"
            icon="activity"
            info={`Per ${data.bucketMinutes === 1 ? 'minute' : `${data.bucketMinutes} minutes`}: ${byWindow(data.totals) ? "the share of leader windows that failed (lost a slot; amber) and of blocks fast-finalized (green, right axis), then the failed windows by root cause - the first skipped slot's: the rest of a window usually goes down with it, so slots overstate a failure about four times" : 'the skip rate (amber) and the share of blocks fast-finalized (green, right axis), then the skips by cause'}. Shaded: incidents - runs at ${pct(HIGH_SKIP_RATE, 0)} or more and at least twice the last epoch's rate - each listed above the chart with the cohorts (of any cut) that skipped most above their own normal.`}
          >
            {/* Each incident, and the cohorts that skipped most above
                their own normal (any cut). */}
            {(data.incidents ?? []).map(x => (
              <div
                key={x.start}
                className="fs-9 mb-2 p-2 rounded bg-warning-subtle text-warning-emphasis"
              >
                <span className="fw-semibold">
                  {hhmm(x.start)}–{hhmm(x.end)}
                </span>{' '}
                · peak {pct(x.peakSkipRate, 0)} · {x.skipped.toLocaleString()}{' '}
                of {x.slots.toLocaleString()} slots skipped
                {x.worstCohorts.length > 0 && (
                  <>
                    {' '}
                    · worst:{' '}
                    {x.worstCohorts.slice(0, 3).map((w, i) => (
                      <span
                        key={w.by + w.key}
                        title={`${COHORT_CUTS.find(([k]) => k === w.by)?.[1] ?? w.by}: ${pct(w.skipRate, 1)} skipped against ${pct(w.baselineSkipRate, 1)} last epoch`}
                      >
                        {i ? ', ' : ''}
                        {cohortName(w.by as CohortCut, w.key)} (+
                        {w.excessSkipped.toLocaleString()} skips)
                      </span>
                    ))}
                  </>
                )}
              </div>
            ))}
            <div className="d-flex flex-wrap column-gap-3 fs-10 text-body-tertiary mb-1">
              {CAUSES.map(([k, l, , why, color]) => (
                <span
                  key={k}
                  title={why}
                  className="d-inline-flex align-items-center gap-1"
                >
                  <span
                    className="d-inline-block rounded-1"
                    style={{
                      width: 8,
                      height: 8,
                      background: getThemeColor(color)
                    }}
                  />
                  {l}
                </span>
              ))}
            </div>
            <ReactEChartsCore
              echarts={echarts}
              option={option}
              notMerge
              style={{ height: 300 }}
            />
          </SectionCard>

          <SectionCard
            title="By Cohort"
            icon="grid"
            info="The cluster split by the cut you pick: each cohort's skip rate over the window (worst first), its skips per bucket, its skips by cause, and how its blocks finalized."
            aside={
              <Form.Select
                size="sm"
                className="w-auto"
                aria-label="Split by"
                value={by}
                onChange={e => set('by', e.target.value)}
              >
                {COHORT_CUTS.map(([k, l]) => (
                  <option key={k} value={k}>
                    By {k === 'doubleZero' ? l : l.toLowerCase()}
                  </option>
                ))}
              </Form.Select>
            }
          >
            <Row className="g-3">
              {[...data.cohorts.groups]
                // Worst rate first (the one on each card: failed windows,
                // else skipped slots). Cohorts under 1% of slots (dimmed)
                // after the rest: one or two leaders' rate is noise.
                .sort(
                  (a, b) =>
                    Number(a.slotShare < 0.01) - Number(b.slotShare < 0.01) ||
                    (failRate(b) ?? 0) - (failRate(a) ?? 0) ||
                    b.skipped - a.skipped
                )
                .map(c => (
                  <Col key={c.key} xs={12} md={6} xl={4}>
                    <CohortCard c={c} by={by} total={allSkips} />
                  </Col>
                ))}
            </Row>
          </SectionCard>

          <SectionCard
            title="Worst Leaders"
            icon="user-x"
            info="The 20 leaders that skipped most in the window, with their client, builder and provider, and their skips by cause."
          >
            {/* One line per row; the table scrolls sideways instead. */}
            <SteadyTable
              size="sm"
              responsive
              className="data-table fs-9 mb-0 text-nowrap"
            >
              <thead>
                <tr>
                  <th>Leader</th>
                  <th>Client</th>
                  <th>Builder</th>
                  <th>Provider</th>
                  <th className="text-end">
                    {byWindow(data.totals) ? 'Failed windows' : 'Skipped'}
                  </th>
                  <th>Causes</th>
                  <th title="Its newest skipped slot">Last skip</th>
                </tr>
              </thead>
              <tbody>
                {data.topLeaders.map(l => (
                  <tr key={l.identity + l.skipped}>
                    <td className="text-nowrap">
                      {l.identity ? (
                        <ValidatorLink address={l.identity}>
                          {l.name ||
                            `${l.identity.slice(0, 6)}…${l.identity.slice(-4)}`}
                        </ValidatorLink>
                      ) : (
                        <span className="text-body-tertiary">—</span>
                      )}
                    </td>
                    <td className="text-nowrap">
                      {l.client ?? '—'}
                      {l.version && (
                        <span className="text-body-tertiary fs-10">
                          {' '}
                          {l.version}
                        </span>
                      )}
                    </td>
                    <td>{l.builder ?? '—'}</td>
                    <td className="text-nowrap">
                      {l.provider ?? '—'}
                      {l.country && (
                        <span className="text-body-tertiary fs-10">
                          {' '}
                          {l.country}
                        </span>
                      )}
                      {l.doubleZero && (
                        <Badge bg="info" className="ms-1" title="On DoubleZero">
                          DZ
                        </Badge>
                      )}
                    </td>
                    <td className="text-end text-nowrap">
                      {byWindow(l) ? (
                        <span
                          title={`${l.skipped} of its ${l.slots} slots skipped`}
                        >
                          {l.failedWindows}/{l.windows}{' '}
                          <span className="text-body-tertiary">
                            ({pct(failRate(l), 0)})
                          </span>
                        </span>
                      ) : (
                        <>
                          {l.skipped}/{l.slots}{' '}
                          <span className="text-body-tertiary">
                            ({pct(l.skipped / Math.max(1, l.slots), 0)})
                          </span>
                        </>
                      )}
                    </td>
                    <td>
                      {/* Root causes only: the slots that went down with a
                          failed window are in its count already. */}
                      {CAUSES.filter(
                        ([k]) => k !== 'parentSkipped' && causesOf(l)[k]
                      ).map(([k, label, bg, why]) => (
                        <Badge key={k} bg={bg} className="me-1" title={why}>
                          {label} {causesOf(l)[k]}
                        </Badge>
                      ))}
                    </td>
                    {/* Its newest skipped slot (the API's samples run
                        newest first). */}
                    <td>
                      {l.sampleSkippedSlots?.[0] != null ? (
                        <Link
                          to={`/slot/${l.sampleSkippedSlots[0]}`}
                          className="font-monospace"
                        >
                          {l.sampleSkippedSlots[0]}
                        </Link>
                      ) : (
                        '-'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </SteadyTable>
          </SectionCard>
        </div>
      )}
    </div>
  );
};

export default ClusterHealth;
