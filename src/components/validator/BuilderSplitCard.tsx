import { noPointer } from 'helpers/echart-utils';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import { LineChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import SectionCard from 'components/common/SectionCard';
import { API_ENDPOINT } from 'helpers/apiEndpoint';
import { builderColor } from 'helpers/builders';
import { getJson } from 'helpers/http';
import { useAppContext } from 'providers/AppProvider';
import { useEffect, useMemo, useState } from 'react';
import { ButtonGroup, Table, ToggleButton } from 'react-bootstrap';
import { z } from 'zod';

echarts.use([LineChart, GridComponent, TooltipComponent, CanvasRenderer]);

const builderSchema = z.object({
  builder: z.string(),
  name: z.string().nullable().catch(null),
  clients: z.array(z.string()).catch([]),
  blocks: z.number().catch(0),
  baseFees: z.number().catch(0),
  priorityFees: z.number().catch(0),
  mevTips: z.number().catch(0),
  neighbors: z
    .object({
      blocks: z.number().catch(0),
      timeAdjusted: z.number().nullable().catch(null),
      timeAdjustedTrimmed: z.number().nullable().optional().catch(null),
      beatShare: z.number().nullable().catch(null),
      medianRatio: z.number().nullable().optional().catch(null)
    })
    .nullable()
    .catch(null)
});
const responseSchema = z.object({
  epochs: z.array(
    z.object({
      epoch: z.number(),
      complete: z.boolean().catch(true),
      builders: z.array(builderSchema).catch([]),
      unplacedBlocks: z.number().catch(0)
    })
  )
});
type Epochs = z.infer<typeof responseSchema>['epochs'];
type Builder = z.infer<typeof builderSchema>;

/** Epochs read: the endpoint's default. */
const LIMIT = 30;
/** Fewer blocks than this under a builder in an epoch: a thin sample,
 *  drawn faded. */
const THIN = 20;
/** Table rows shown before "Show all" (a list in a card). */
const FIRST_ROWS = 10;

// One read per validator per session.
const requests = new Map<string, Promise<Epochs | null>>();
const load = (identity: string) => {
  let p = requests.get(identity);
  if (!p) {
    p = getJson(`${API_ENDPOINT}/validators/block-builders`, {
      identity,
      limit: LIMIT
    })
      .then(j => responseSchema.parse(j).epochs)
      .catch(() => {
        requests.delete(identity);
        return null;
      });
    requests.set(identity, p);
  }
  return p;
};

const perBlock = (b: Builder) =>
  b.blocks ? (b.baseFees + b.priorityFees + b.mevTips) / b.blocks : null;
/** Against the blocks around its own: trimmed where the API has it. */
const vsNeighbors = (b: Builder) =>
  b.neighbors?.timeAdjustedTrimmed ?? b.neighbors?.timeAdjusted ?? null;
const sol = (v: number | null) =>
  v == null ? '—' : `◎${(v / 1e9).toFixed(v < 1e8 ? 4 : 3)}`;
const ratio = (v: number | null | undefined) =>
  v == null ? '—' : `${v.toFixed(2)}×`;
const pct = (v: number | null | undefined) =>
  v == null ? '—' : `${Math.round(v * 100)}%`;
const nameOf = (b: Builder) =>
  b.builder === 'none' ? 'No known builder' : (b.name ?? b.builder);
const colorKey = (k: string) => (k === 'none' ? 'other' : k);
/** Its clients, where they say more than its name ('Rakurai' doesn't). */
const clientsOf = (b: Builder) =>
  b.clients.filter(c => c !== nameOf(b)).join(', ');

/**
 * The builders its blocks were built with, epoch by epoch (each block by
 * the client its leader ran then): what they paid per block and how they
 * did against the blocks around them. One operator on two builders in
 * the same epochs is the cleanest builder comparison there is (same
 * stake, slots and network). Staging only, as the Block Builders board.
 */
const BuilderSplitCard = ({ nodeAddress }: { nodeAddress: string }) => {
  const { getThemeColor } = useAppContext();
  const [epochs, setEpochs] = useState<Epochs | null | undefined>();
  useEffect(() => {
    let alive = true;
    setEpochs(undefined);
    load(nodeAddress).then(e => alive && setEpochs(e));
    return () => {
      alive = false;
    };
  }, [nodeAddress]);
  const [metric, setMetric] = useState<'neighbors' | 'sol'>('neighbors');
  const [all, setAll] = useState(false);

  // Oldest first for the chart; its builders by blocks, most first.
  const asc = useMemo(
    () => [...(epochs ?? [])].sort((a, b) => a.epoch - b.epoch),
    [epochs]
  );
  const keys = useMemo(() => {
    const n = new Map<string, number>();
    for (const e of asc)
      for (const b of e.builders)
        n.set(b.builder, (n.get(b.builder) ?? 0) + b.blocks);
    return [...n].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  }, [asc]);
  const names = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of asc)
      for (const b of e.builders) m.set(b.builder, nameOf(b));
    return m;
  }, [asc]);
  const split = asc.some(e => e.builders.length > 1);

  if (!epochs?.length) return null;

  const first = asc[0].epoch;
  const last = asc[asc.length - 1].epoch;
  const total = asc.reduce(
    (a, e) => a + e.builders.reduce((x, b) => x + b.blocks, 0),
    0
  );
  const info =
    'The block builders its blocks were built with, epoch by epoch - each block by the client its leader ran at the time (gossip, read every minute, so a block within a minute of a switch can land on the wrong side). Per builder: its blocks, their income per block (fees and tips; builder fees not taken out) and how they did against the other leaders’ blocks within 100 slots (1× = level with them; trimmed as on the Block Builders board where the API has it). One operator on two builders in the same epochs is the cleanest builder comparison there is: same stake, slots and network. Faded: fewer than 20 blocks.';

  // One builder throughout: a line, not a chart.
  if (!split && keys.length === 1) {
    const b0 = asc[asc.length - 1].builders[0];
    return (
      <SectionCard title="Block Builders" icon="layers" info={info}>
        <p className="fs-9 mb-0">
          <span
            className="d-inline-block rounded-circle me-2"
            style={{
              width: 8,
              height: 8,
              background: builderColor(colorKey(keys[0]), getThemeColor)
            }}
          />
          Every block built with{' '}
          <span className="fw-semibold">{names.get(keys[0])}</span>
          {clientsOf(b0) && (
            <span className="text-body-tertiary"> ({clientsOf(b0)})</span>
          )}{' '}
          in epochs {first}–{last}: {total.toLocaleString()} blocks.
        </p>
      </SectionCard>
    );
  }

  const valueOf = (b: Builder) =>
    metric === 'neighbors' ? vsNeighbors(b) : perBlock(b);
  const option = {
    animation: false,
    grid: { left: 4, right: 12, top: 8, bottom: 4, containLabel: true },
    tooltip: {
      trigger: 'axis',
      confine: true,
      backgroundColor: getThemeColor('body-highlight-bg'),
      borderColor: getThemeColor('border-color'),
      textStyle: { color: getThemeColor('body-color'), fontSize: 12 },
      formatter: (ps: Array<{ dataIndex: number }>) => {
        const e = asc[ps[0]?.dataIndex ?? 0];
        if (!e) return '';
        const rows = [...e.builders]
          .sort((a, b) => b.blocks - a.blocks)
          .map(
            b =>
              `<tr${b.blocks < THIN ? ' class="text-body-tertiary"' : ''}><td><span class="d-inline-block rounded-circle me-1" style="width:8px;height:8px;background:${builderColor(colorKey(b.builder), getThemeColor)}"></span>${nameOf(b)}</td><td class="text-end ps-3">${b.blocks.toLocaleString()}</td><td class="text-end ps-3">${sol(perBlock(b))}</td><td class="text-end ps-3 fw-semibold">${ratio(vsNeighbors(b))}</td><td class="text-end ps-3">${pct(b.neighbors?.beatShare)}</td><td class="text-end ps-3">${ratio(b.neighbors?.medianRatio)}</td></tr>`
          )
          .join('');
        return (
          `<div class="fw-bold mb-1">Epoch ${e.epoch}${e.complete ? '' : ' (so far)'}</div>` +
          `<table class="fs-10"><tr class="text-body-tertiary"><td></td><td class="text-end ps-3">blocks</td><td class="text-end ps-3">per block</td><td class="text-end ps-3">vs neighbors</td><td class="text-end ps-3">beats</td><td class="text-end ps-3">median</td></tr>${rows}</table>` +
          (e.unplacedBlocks
            ? `<div class="fs-10 text-body-tertiary mt-1">${e.unplacedBlocks} block${e.unplacedBlocks === 1 ? '' : 's'} at a switch, in no builder</div>`
            : '')
        );
      }
    },
    xAxis: {
      type: 'category',
      data: asc.map(e => String(e.epoch)),
      axisLabel: { color: getThemeColor('tertiary-color'), fontSize: 10 },
      axisTick: { show: false }
    },
    yAxis: {
      type: 'value',
      scale: true,
      axisLabel: {
        color: getThemeColor('tertiary-color'),
        fontSize: 10,
        formatter: (v: number) =>
          metric === 'neighbors' ? `${+v.toFixed(2)}×` : sol(v)
      },
      splitLine: { lineStyle: { color: getThemeColor('border-color') } }
    },
    series: keys.map(k => ({
      name: names.get(k),
      type: 'line',
      connectNulls: false,
      symbolSize: 6,
      color: builderColor(colorKey(k), getThemeColor),
      lineStyle: { width: 1.5 },
      data: asc.map(e => {
        const b = e.builders.find(x => x.builder === k);
        const v = b ? valueOf(b) : null;
        return {
          value: v,
          // A thin sample: the point faded.
          itemStyle: b && b.blocks < THIN ? { opacity: 0.3 } : undefined
        };
      }),
      ...(metric === 'neighbors' && k === keys[0]
        ? {
            markLine: {
              silent: true,
              symbol: 'none',
              label: { show: false },
              lineStyle: {
                color: getThemeColor('tertiary-color'),
                type: 'dashed'
              },
              data: [{ yAxis: 1 }]
            }
          }
        : {})
    }))
  };

  // The table: newest epoch first, its builders by blocks.
  const rows = [...asc]
    .reverse()
    .flatMap(e =>
      [...e.builders].sort((a, b) => b.blocks - a.blocks).map(b => ({ e, b }))
    );
  const shown = all ? rows : rows.slice(0, FIRST_ROWS);

  return (
    <SectionCard
      title="Block Builders"
      icon="layers"
      info={info}
      aside={
        <ButtonGroup size="sm">
          {(
            [
              ['neighbors', 'Vs neighbors'],
              ['sol', 'SOL per block']
            ] as const
          ).map(([k, l]) => (
            <ToggleButton
              key={k}
              id={`builder-split-${k}`}
              type="radio"
              name="builder-split"
              variant="soft-secondary"
              value={k}
              checked={metric === k}
              onChange={() => setMetric(k)}
            >
              {l}
            </ToggleButton>
          ))}
        </ButtonGroup>
      }
    >
      <div className="d-flex flex-wrap column-gap-3 fs-10 text-body-tertiary mb-1">
        {keys.map(k => (
          <span key={k} className="d-inline-flex align-items-center gap-1">
            <span
              className="d-inline-block rounded-circle"
              style={{
                width: 8,
                height: 8,
                background: builderColor(colorKey(k), getThemeColor)
              }}
            />
            {names.get(k)}
          </span>
        ))}
      </div>
      <ReactEChartsCore
        echarts={echarts}
        option={noPointer(option)}
        notMerge
        style={{ height: 220, width: '100%' }}
      />
      <Table
        size="sm"
        responsive
        className="data-table fs-9 mb-0 mt-2 text-nowrap"
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        <thead>
          <tr>
            <th>Epoch</th>
            <th>Builder</th>
            <th className="text-end">Blocks</th>
            <th className="text-end">Per block</th>
            <th className="text-end">Vs neighbors</th>
            <th className="text-end">Beats</th>
          </tr>
        </thead>
        <tbody>
          {shown.map(({ e, b }) => (
            <tr
              key={`${e.epoch}-${b.builder}`}
              className={b.blocks < THIN ? 'text-body-tertiary' : undefined}
            >
              <td>
                {e.epoch}
                {!e.complete && (
                  <span className="text-body-tertiary"> (so far)</span>
                )}
              </td>
              <td className="text-nowrap">
                <span
                  className="d-inline-block rounded-circle me-1"
                  style={{
                    width: 8,
                    height: 8,
                    background: builderColor(colorKey(b.builder), getThemeColor)
                  }}
                />
                {nameOf(b)}
                {clientsOf(b) && (
                  <span className="text-body-tertiary fs-10">
                    {' '}
                    {clientsOf(b)}
                  </span>
                )}
              </td>
              <td className="text-end">{b.blocks.toLocaleString()}</td>
              <td className="text-end font-monospace">{sol(perBlock(b))}</td>
              <td className="text-end">{ratio(vsNeighbors(b))}</td>
              <td className="text-end">{pct(b.neighbors?.beatShare)}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      {rows.length > FIRST_ROWS && (
        <button
          type="button"
          className="btn btn-link p-0 fs-10 mt-2"
          onClick={() => setAll(a => !a)}
        >
          {all ? 'Show fewer' : `Show all ${rows.length}`}
        </button>
      )}
    </SectionCard>
  );
};

export default BuilderSplitCard;
