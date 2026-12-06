import { noPointer } from 'helpers/echart-utils';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import { LineChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import SectionCard from 'components/common/SectionCard';
import { useAppContext } from 'providers/AppProvider';
import { VortexDataContext } from 'providers/VortexDataProvider';
import { API_ENDPOINT } from 'helpers/apiEndpoint';
import { getJson } from 'helpers/http';
import { memo, useContext, useEffect, useMemo, useState } from 'react';
import { z } from 'zod';

echarts.use([LineChart, GridComponent, TooltipComponent, CanvasRenderer]);

/** Epochs charted (Justin, 2026-12-05): from /cluster/versions'
 *  families view (one light request, up to 200). An API without it (it
 *  answers 400): the full view's most, FALLBACK_EPOCHS. */
const EPOCHS = 100;
const FALLBACK_EPOCHS = 50;

const familiesSchema = z.object({
  epochs: z.array(
    z.object({
      epoch: z.number(),
      inProgress: z.boolean().catch(false),
      stake: z.number().catch(0),
      families: z
        .array(z.object({ family: z.string(), stake: z.number().catch(0) }))
        .catch([])
    })
  )
});
type Point = {
  epoch: number;
  inProgress: boolean;
  agave: number;
  firedancer: number;
  other: number;
};
/** Shares of stake: Agave, Firedancer (with Frankendancer, its hybrid,
 *  which ran before Alpenglow), and the rest. */
const point = (
  epoch: number,
  inProgress: boolean,
  stake: number,
  stakeOf: (family: string) => number
): Point => {
  const agave = stakeOf('agave') / stake;
  const firedancer = (stakeOf('firedancer') + stakeOf('frankendancer')) / stake;
  return {
    epoch,
    inProgress,
    agave,
    firedancer,
    other: Math.max(0, 1 - agave - firedancer)
  };
};
// One request a session: the families view, or null (not served).
let familiesRequest: Promise<Point[] | null> | null = null;
const loadFamilies = () =>
  // getJson: it takes the request index.html started for Home. An API
  // without the view (400) falls back below.
  (familiesRequest ??= getJson(`${API_ENDPOINT}/cluster/versions`, {
    view: 'families',
    epochs: EPOCHS
  })
    .catch(() => null)
    .then(j =>
      j
        ? familiesSchema
            .parse(j)
            .epochs.filter(e => e.stake > 0)
            .map(e =>
              point(e.epoch, e.inProgress, e.stake, f =>
                e.families
                  .filter(x => x.family === f)
                  .reduce((a, x) => a + x.stake, 0)
              )
            )
        : null
    )
    .catch(() => null));

/** Firedancer's teal (the app's client colour). */
const FIREDANCER = 'rgb(26, 153, 131)';

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

/** The chart itself, memoized: the home page re-renders every few seconds
 *  (live slots and throughput), and each new option object reset the
 *  chart - its tooltip vanished as soon as it showed. It now redraws only
 *  when its points or the theme change. */
const DiversityChart = memo(
  ({ points, compact }: { points: Point[]; compact: boolean }) => {
    const { getThemeColor } = useAppContext();
    const option = useMemo(() => {
      const primary = getThemeColor('primary');
      const firedancer = FIREDANCER;
      const area = (
        name: string,
        color: string,
        key: keyof (typeof points)[0]
      ) => ({
        name,
        type: 'line',
        stack: 'clients',
        symbol: 'none',
        smooth: 0.2,
        color,
        lineStyle: { width: 1 },
        areaStyle: { opacity: 0.55 },
        data: points.map(p => p[key] as number)
      });
      const option = {
        animation: false,
        grid: { left: 4, right: 28, top: 8, bottom: 4, containLabel: true },
        tooltip: {
          trigger: 'axis',
          confine: true,
          backgroundColor: getThemeColor('body-highlight-bg'),
          borderColor: getThemeColor('border-color'),
          textStyle: { color: getThemeColor('body-color'), fontSize: 12 },
          formatter: (ps: Array<{ dataIndex: number }>) => {
            const p = points[ps[0]?.dataIndex ?? 0];
            if (!p) return '';
            return (
              `<div class="fw-bold mb-1">Epoch ${p.epoch}${p.inProgress ? ' (so far)' : ''}</div>` +
              `Agave <b>${pct(p.agave)}</b> · Firedancer <b>${pct(p.firedancer)}</b>` +
              (p.other > 0.0005 ? ` · other ${pct(p.other)}` : '')
            );
          }
        },
        xAxis: {
          type: 'category',
          boundaryGap: false,
          data: points.map(p => `${p.epoch}${p.inProgress ? ' (now)' : ''}`),
          axisLabel: {
            color: getThemeColor('tertiary-color'),
            fontSize: 10,
            // About six labels whatever the span, counted back from the latest.
            interval: (i: number) =>
              (points.length - 1 - i) %
                Math.max(1, Math.ceil(points.length / 6)) ===
              0
          },
          axisTick: { show: false }
        },
        yAxis: {
          type: 'value',
          min: 0,
          max: 1,
          interval: 0.25,
          axisLabel: {
            color: getThemeColor('tertiary-color'),
            fontSize: 10,
            formatter: (v: number) => `${Math.round(v * 100)}%`
          },
          splitLine: { lineStyle: { color: getThemeColor('border-color') } }
        },
        series: [
          area('Agave', primary, 'agave'),
          area('Firedancer', firedancer, 'firedancer'),
          area('Other', getThemeColor('quaternary-color'), 'other')
        ]
      };
      return noPointer(option);
    }, [points, getThemeColor]);
    return (
      <ReactEChartsCore
        echarts={echarts}
        option={option}
        notMerge
        style={{ height: compact ? 125 : 160, width: '100%' }}
      />
    );
  }
);

/**
 * Client diversity over the last epochs: Agave vs Firedancer as shares of
 * stake, stacked to 100% (the rest - other clients, not in gossip - on
 * top in gray), from /cluster/versions. The epoch in progress is "so far".
 * Nothing until the API has versions (testnet doesn't yet).
 */
const ClientDiversityCard = ({ compact = false }: { compact?: boolean }) => {
  const context = useContext(VortexDataContext);
  const { getThemeColor } = useAppContext();
  // The families view (100 epochs); undefined while it loads, null if the
  // API hasn't it - then the full view's 50.
  const [families, setFamilies] = useState<Point[] | null | undefined>(
    undefined
  );
  useEffect(() => {
    let alive = true;
    loadFamilies().then(p => alive && setFamilies(p));
    return () => {
      alive = false;
    };
  }, []);
  const fetchData = context?.clusterVersionsState.fetchData;
  useEffect(() => {
    if (families === null) fetchData?.(FALLBACK_EPOCHS);
  }, [families, fetchData]);
  const data = context?.clusterVersionsState.data.get(FALLBACK_EPOCHS);

  const points = useMemo(
    () =>
      families ??
      (data?.epochs ?? [])
        .filter(e => e.stake > 0)
        .map(e =>
          point(e.epoch, e.inProgress, e.stake, f =>
            e.versions
              .filter(v => v.family === f)
              .reduce((a, v) => a + v.stake, 0)
          )
        ),
    [families, data]
  );
  if (points.length < 2) return null;

  const primary = getThemeColor('primary');
  const firedancer = FIREDANCER;
  const latest = points[points.length - 1];
  return (
    <SectionCard
      title="Client Diversity"
      icon="pie-chart"
      linkTo="/client-versions"
      linkLabel="Versions"
      info="Agave and Firedancer as shares of stake, epoch by epoch ('now': the epoch in progress, so far). Agave includes its block-building forks (Jito, BAM, Harmonic, ...), Firedancer its own and Frankendancer, its hybrid that ran before Alpenglow."
    >
      <div className="d-flex gap-3 fs-10 text-body-tertiary mb-1">
        <span className="d-inline-flex align-items-center gap-1">
          <span
            className="d-inline-block rounded-1"
            style={{ width: 10, height: 10, background: primary }}
          />
          Agave {pct(latest.agave)}
        </span>
        <span className="d-inline-flex align-items-center gap-1">
          <span
            className="d-inline-block rounded-1"
            style={{ width: 10, height: 10, background: firedancer }}
          />
          Firedancer {pct(latest.firedancer)}
        </span>
      </div>
      <DiversityChart points={points} compact={compact} />
    </SectionCard>
  );
};

export default ClientDiversityCard;
