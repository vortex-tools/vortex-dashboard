import Badge, { BadgeBg } from 'components/base/Badge';
import SteadyTable from 'components/base/SteadyTable';
import SectionCard from 'components/common/SectionCard';
import { explorerAddress } from 'helpers/explorer';
import { formatLamports, timeAgo } from 'helpers/utils';
import { PoolHolders as Holders } from 'providers/vortex-schemas';
import useCluster from 'hooks/useCluster';
import { useState } from 'react';
import { bpsPct } from './pools';

/** Rows shown before "Show all" (a list in a card). */
const FIRST_ROWS = 10;

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

const pct = (v: number | null | undefined, digits = 1) =>
  v == null ? '—' : `${(v * 100).toFixed(digits)}%`;

const KIND: Record<string, { bg: BadgeBg; label: string; meaning: string }> = {
  wallet: {
    bg: 'secondary',
    label: 'Wallet',
    meaning: 'A wallet holds it directly'
  },
  program: {
    bg: 'info',
    label: 'Program',
    meaning:
      'A program holds it (a lending market, a DEX pool, a vault): the owner is an address the program controls'
  },
  unknown: {
    bg: 'warning',
    label: 'Unknown',
    meaning: 'Its owner could not be classified'
  }
};

/** The API's program categories, as shown. */
const CATEGORY: Record<string, string> = {
  lending: 'lending',
  dex: 'DEX',
  lstPool: 'LST pool',
  lstProgram: 'LST program',
  restaking: 'restaking',
  yield: 'yield',
  vault: 'vault',
  lock: 'token lock',
  bridge: 'bridge',
  limitOrder: 'limit orders'
};

/** The program's name, where it says something: not for a token
 *  account that owns itself (its deriving program isn't known). */
const programName = (h: Holders['top'][number]) =>
  h.programCategory === 'tokenAccount' ? null : h.programLabel;

const END = { className: 'text-end text-nowrap' };

/**
 * Who holds the pool's token: its largest owners by share (addresses
 * only, never named), what each earned in the epoch and the fee it paid
 * the pool on that. Staging only, for Justin to judge.
 */
const PoolHolders = ({
  holders,
  symbol
}: {
  holders: Holders;
  symbol: string;
}) => {
  const { isTestnet } = useCluster();
  const [all, setAll] = useState(false);
  const { top } = holders;
  const shown = all ? top : top.slice(0, FIRST_ROWS);
  const max = top[0]?.share ?? 0;
  const anyReward = top.some(h => h.epochReward != null);
  return (
    <SectionCard
      title="Top Holders"
      icon="users"
      info={`Who holds ${symbol}: the token's ${top.length} largest owners (all of each owner's token accounts together), by share of the supply, as read at the epoch's last read. Owners are addresses only; where one is a program's (a lending market, a DEX pool, a vault), the program is named. Epoch reward: its share of the pool's yield over the epoch, after the pool's fee; Fee paid: the pool's fee on that reward.`}
    >
      <p className="fs-9 mb-2">
        {holders.topShare != null && (
          <>
            The top {top.length} hold{' '}
            <span className="fw-semibold">{pct(holders.topShare)}</span> of{' '}
            {symbol}
            {holders.othersShare != null &&
              `; everyone else ${pct(holders.othersShare)}`}
            .{' '}
          </>
        )}
        <span className="text-body-tertiary">
          Epoch {holders.epoch.toLocaleString()}
          {holders.epochYield != null &&
            ` · yield ${pct(holders.epochYield, 3)} after its ${bpsPct(holders.epochFeeBps)} fee`}
          {holders.apyEstimate != null &&
            ` (≈${pct(holders.apyEstimate, 2)} a year, est.)`}
          {holders.readAt != null && ` · read ${timeAgo(holders.readAt)}`}
        </span>
      </p>
      <SteadyTable
        size="sm"
        responsive
        className="data-table fs-9 mb-0"
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        <thead>
          <tr>
            <th>#</th>
            <th>Owner</th>
            <th>Held by</th>
            <th style={{ minWidth: 140 }}>Share</th>
            <th {...END}>SOL</th>
            {anyReward && <th {...END}>Epoch reward</th>}
            {anyReward && <th {...END}>Fee paid</th>}
          </tr>
        </thead>
        <tbody>
          {shown.map((h, i) => {
            // A pda is a program's too: one Program badge, named when
            // the program is known.
            const kind =
              KIND[h.kind === 'pda' ? 'program' : h.kind] ?? KIND.unknown;
            const label = programName(h);
            return (
              <tr key={h.owner}>
                <td className="text-body-tertiary">{i + 1}</td>
                <td className="text-nowrap">
                  <a
                    href={explorerAddress(h.owner, isTestnet)}
                    target="_blank"
                    rel="noreferrer"
                    className="font-monospace"
                    title={
                      h.tokenAccounts > 1
                        ? `${h.owner} (${h.tokenAccounts} token accounts)`
                        : h.owner
                    }
                  >
                    {short(h.owner)}
                  </a>
                </td>
                <td className="text-nowrap">
                  <Badge
                    bg={kind.bg}
                    title={
                      label && h.program
                        ? `${kind.meaning}. Program ${h.program}`
                        : kind === KIND.program
                          ? `${kind.meaning}. Which program isn't identified.`
                          : kind.meaning
                    }
                  >
                    {kind.label}
                  </Badge>
                  {/* The program, named where the API knows it. */}
                  {label && h.program && (
                    <a
                      href={explorerAddress(h.program, isTestnet)}
                      target="_blank"
                      rel="noreferrer"
                      className="ms-2"
                      title={`Program ${h.program}`}
                    >
                      {label}
                    </a>
                  )}
                  {label && h.programCategory && (
                    <span className="ms-1 text-body-tertiary fs-10">
                      {CATEGORY[h.programCategory] ?? h.programCategory}
                    </span>
                  )}
                </td>
                <td>
                  <div className="d-flex align-items-center gap-2">
                    <div
                      className="flex-grow-1 bg-body-secondary rounded-pill"
                      style={{ height: 6 }}
                    >
                      <div
                        className="bg-primary rounded-pill h-100"
                        style={{ width: `${max ? (h.share / max) * 100 : 0}%` }}
                      />
                    </div>
                    <span className="text-nowrap" style={{ minWidth: 44 }}>
                      {pct(h.share)}
                    </span>
                  </div>
                </td>
                <td {...END}>{formatLamports(h.lamports, 0)}</td>
                {anyReward && (
                  <td {...END}>
                    {h.epochReward == null
                      ? '—'
                      : formatLamports(h.epochReward, 2)}
                  </td>
                )}
                {anyReward && (
                  <td {...END}>
                    {h.epochFeePaid == null
                      ? '—'
                      : formatLamports(h.epochFeePaid, 2)}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </SteadyTable>
      {top.length > FIRST_ROWS && (
        <button
          type="button"
          className="btn btn-link p-0 fs-10 mt-2"
          onClick={() => setAll(a => !a)}
        >
          {all ? 'Show fewer' : `Show all ${top.length}`}
        </button>
      )}
    </SectionCard>
  );
};

export default PoolHolders;
