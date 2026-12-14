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
import WarningBanner from 'components/common/WarningBanner';
import {
  COHORT_CUTS,
  Cohort,
  CohortCut,
  SkipCauses
} from 'helpers/consensusMock';
import { HIGH_SKIP_RATE } from 'hooks/useClusterSkips';
import useClusterConsensus from 'hooks/useClusterConsensus';
import { useAppContext } from 'providers/AppProvider';
import { useMemo } from 'react';
import { ButtonGroup, Col, Form, Row, ToggleButton } from 'react-bootstrap';
import { useSearchParams } from 'react-router';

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

/** Skip causes, in the order shown: what each means, and its colour. */
const CAUSES: Array<[keyof SkipCauses, string, BadgeBg, string]> = [
  [
    'ownVoteOnly',
    "Didn't reach voters",
    'danger',
    'The leader built a block, but only its own notarize vote came back: its block never got to the other voters'
  ],
  ['noBlock', 'No block', 'secondary', 'The leader produced no block'],
  [
    'abandonedFork',
    'Lost fork',
    'info',
    'The block got some notarize stake, but the skip certificate won'
  ],
  ['duplicate', 'Duplicate', 'warning', 'The leader produced two blocks'],
  ['unknown', 'Unknown', 'secondary', 'Not classified yet']
];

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
      {CAUSES.map(([k, , bg]) =>
        causes[k] ? (
          <div
            key={k}
            style={{
              width: `${(causes[k] / total) * 100}%`,
              background: getThemeColor(bg)
            }}
          />
        ) : null
      )}
    </div>
  );
};

const CohortCard = ({ c, total }: { c: Cohort; total: number }) => {
  const high = (c.skipRate ?? 0) >= HIGH_SKIP_RATE;
  return (
    <div
      className={`h-100 bg-body-emphasis rounded border p-3 ${high ? 'border-warning' : ''}`}
    >
      <div className="d-flex justify-content-between align-items-baseline gap-2">
        <span className="fw-semibold text-truncate">{c.name}</span>
        <span
          className={`fs-7 fw-bold font-monospace ${high ? 'text-warning-emphasis' : ''}`}
        >
          {pct(c.skipRate)}
        </span>
      </div>
      <div className="fs-10 text-body-tertiary mb-2">
        {c.validators.toLocaleString()} validators · {pct(c.stakeShare, 0)} of
        stake · {c.skipped.toLocaleString()} of {c.slots.toLocaleString()} slots
        skipped
        {total ? ` (${pct(c.skipped / total, 0)} of all skips)` : ''}
      </div>
      <HeatStrip buckets={c.buckets} height={16} />
      <div className="mt-2">
        <CauseBar causes={c.skipCauses} />
      </div>
      <div className="fs-10 text-body-tertiary mt-2">
        Fast {pct(c.fast / Math.max(1, c.fast + c.slow), 0)} · lag p50{' '}
        {c.lagMsP50 ?? '—'} ms
      </div>
    </div>
  );
};

/**
 * Cluster Health (staging mockup): the cluster's consensus over the last
 * 5 minutes to 6 hours at a glance, and split by validator cohorts
 * (builder, client, provider, DoubleZero...), so an incident like
 * 2026-12-14's - Harmonic-built and DoubleZero leaders' blocks not
 * reaching voters - is obvious at once. From /cluster/consensus
 * (vortex-data, planned); placeholder data until it's served.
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
  const { data, mock } = useClusterConsensus(win[0], win[1], by);

  const option = useMemo(() => {
    if (!data) return null;
    const t = data.buckets.map(b => b.start * 1000);
    const skip = data.buckets.map(b =>
      b.slots ? (b.skipped / b.slots) * 100 : 0
    );
    const fast = data.buckets.map(b =>
      b.fast + b.slow ? (b.fast / (b.fast + b.slow)) * 100 : null
    );
    // Shade the runs of buckets at the high skip rate.
    const areas: Array<[{ xAxis: number }, { xAxis: number }]> = [];
    let runStart: number | null = null;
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
          name: 'Skip rate',
          type: 'line',
          xAxisIndex: 0,
          yAxisIndex: 0,
          symbol: 'none',
          color: getThemeColor('warning'),
          areaStyle: { opacity: 0.2 },
          data: t.map((x, i) => [x, +skip[i].toFixed(2)]),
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
            fast[i] == null ? null : +fast[i]!.toFixed(1)
          ])
        },
        ...CAUSES.map(([k, label, bg]) => ({
          name: label,
          type: 'bar',
          stack: 'causes',
          xAxisIndex: 1,
          yAxisIndex: 2,
          color: getThemeColor(bg),
          barCategoryGap: '10%',
          data: data.buckets.map(b => [b.start * 1000, b.skipCauses[k]])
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
      {mock && (
        <WarningBanner>
          Mockup: placeholder data (an incident like 2026-12-14's, ~38 to 18
          minutes ago) until vortex-data serves /cluster/consensus.
        </WarningBanner>
      )}
      {!data || !option ? (
        <PageSkeleton rows={SKELETON.clusterHealth} />
      ) : (
        <div className="d-flex flex-column gap-3">
          <Row className="g-3">
            <Col xs={6} lg>
              <StatCard
                label="Skip Rate"
                value={pct(data.totals.skipRate, 2)}
                tone={
                  (data.totals.skipRate ?? 0) >= HIGH_SKIP_RATE
                    ? 'warning'
                    : undefined
                }
                sublabel={`${data.totals.skipped.toLocaleString()} of ${data.totals.slots.toLocaleString()} slots`}
              />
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
                value={`${data.totals.finalizationLagMs.p50 ?? '—'} ms`}
                sublabel={`p90 ${data.totals.finalizationLagMs.p90 ?? '—'} ms`}
              />
            </Col>
            <Col xs={6} lg>
              <StatCard
                label="Notarize Stake"
                value={pct((data.totals.notarizeStakePpb.p50 ?? 0) / 1e9, 1)}
                sublabel={`p10 ${pct((data.totals.notarizeStakePpb.p10 ?? 0) / 1e9, 1)}, per block`}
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
            info={`Per ${data.bucketMinutes === 1 ? 'minute' : `${data.bucketMinutes} minutes`}: the skip rate (amber; shaded where it's ${pct(HIGH_SKIP_RATE, 0)} or more) and the share of blocks fast-finalized (green, right axis), then the skips by cause.`}
          >
            <div className="d-flex flex-wrap column-gap-3 fs-10 text-body-tertiary mb-1">
              {CAUSES.map(([k, l, bg, why]) => (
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
                      background: getThemeColor(bg)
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
                    By {l.toLowerCase()}
                  </option>
                ))}
              </Form.Select>
            }
          >
            <Row className="g-3">
              {data.cohorts.groups.map(c => (
                <Col key={c.key} xs={12} md={6} xl={4}>
                  <CohortCard c={c} total={allSkips} />
                </Col>
              ))}
            </Row>
          </SectionCard>

          <SectionCard
            title="Worst Leaders"
            icon="user-x"
            info="The 20 leaders that skipped most in the window, with their client, builder and provider, and their skips by cause."
          >
            <SteadyTable size="sm" responsive className="data-table fs-9 mb-0">
              <thead>
                <tr>
                  <th>Leader</th>
                  <th>Client</th>
                  <th>Builder</th>
                  <th>Provider</th>
                  <th className="text-end">Skipped</th>
                  <th>Causes</th>
                </tr>
              </thead>
              <tbody>
                {data.topLeaders.map(l => (
                  <tr key={l.identity + l.skipped}>
                    <td className="text-nowrap">
                      <ValidatorLink address={l.identity}>
                        {l.name ??
                          `${l.identity.slice(0, 6)}…${l.identity.slice(-4)}`}
                      </ValidatorLink>
                    </td>
                    <td>{l.client ?? '—'}</td>
                    <td>{l.builder ?? '—'}</td>
                    <td>{l.provider ?? '—'}</td>
                    <td className="text-end text-nowrap">
                      {l.skipped}/{l.slots}{' '}
                      <span className="text-body-tertiary">
                        ({pct(l.skipped / Math.max(1, l.slots), 0)})
                      </span>
                    </td>
                    <td className="text-nowrap">
                      {CAUSES.filter(([k]) => l.skipCauses[k]).map(
                        ([k, label, bg, why]) => (
                          <Badge key={k} bg={bg} className="me-1" title={why}>
                            {label} {l.skipCauses[k]}
                          </Badge>
                        )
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
