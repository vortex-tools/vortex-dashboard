import PageSkeleton, { SKELETON } from 'components/common/PageSkeleton';
import SectionCard from 'components/common/SectionCard';
import { MAINNET_ACTIVATION_EPOCH } from 'helpers/alpenglowClient';
import { API_ENDPOINT } from 'helpers/apiEndpoint';
import {
  EpochRow,
  blockIncome,
  epochsSchema,
  skipRate
} from 'helpers/epochRow';
import { EPOCHS_PAGE } from 'helpers/pageMeta';
import { formatLamports } from 'helpers/utils';
import { VortexDataContext } from 'providers/VortexDataProvider';
import { useContext, useEffect, useState } from 'react';
import { Table } from 'react-bootstrap';
import { Link, useSearchParams } from 'react-router';

/** Epochs per page (the Worker's crawler summary pages by the same). */
const PAGE = EPOCHS_PAGE;

const sol = (l: number | null | undefined) =>
  l == null ? '—' : formatLamports(l, 0);

/** A row's figures, '—' where the API has none. */
const Figures = ({
  r,
  circulating
}: {
  r: EpochRow | undefined;
  /** The Circulating column shows (some row on the page has it). */
  circulating: boolean;
}) => {
  const skip = r ? skipRate(r) : null;
  return (
    <>
      <td className="text-end text-nowrap">{sol(r?.totalStake)}</td>
      <td className="text-end">
        {r?.stakedValidators?.toLocaleString() ?? '—'}
      </td>
      <td className="text-end">{r?.blocks?.toLocaleString() ?? '—'}</td>
      <td className="text-end">
        {skip == null ? '—' : `${(skip * 100).toFixed(2)}%`}
      </td>
      <td className="text-end text-nowrap">{sol(r ? blockIncome(r) : null)}</td>
      {circulating && (
        <>
          <td className="text-end text-nowrap">{sol(r?.circulatingSupply)}</td>
          <td className="text-end">
            {r?.circulatingSupply != null && r.capitalization
              ? `${((r.circulatingSupply / r.capitalization) * 100).toFixed(1)}%`
              : '—'}
          </td>
        </>
      )}
    </>
  );
};

/**
 * Every epoch (/epoch), newest first, each linking to its page
 * (/epoch/:epoch). Paged in the URL (?before=) so every page of the index
 * is a plain link too. Each row's figures (start, stake, validators,
 * blocks, skip rate, fees and tips) come from /epochs, one request a page;
 * without it the rows are just the links. Staging only for now.
 */
const Epochs = () => {
  const context = useContext(VortexDataContext);
  const current = context?.currentEpochState.epoch ?? null;
  const [params] = useSearchParams();
  const asked = params.get('before');
  const before =
    current == null
      ? null
      : asked && /^\d+$/.test(asked)
        ? Math.min(Number(asked), current + 1)
        : current + 1;

  // The page shown and its rows from /epochs. The last page stays on
  // screen (dimmed) while the next loads, then the table switches at
  // once - no blank table, no columns coming and going.
  const [shown, setShown] = useState<{
    before: number;
    rows: Map<number, EpochRow>;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  // What the API serves, decided once and kept for the visit: the figure
  // columns, and circulating supply's (the field present, null for an
  // epoch not loaded yet).
  const [served, setServed] = useState({
    figures: false,
    circulating: false
  });
  useEffect(() => {
    if (before == null) return;
    let alive = true;
    setLoading(true);
    fetch(`${API_ENDPOINT}/epochs?limit=${PAGE}&before=${before}`)
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(j => epochsSchema.parse(j))
      .then(
        d => {
          if (!alive) return;
          const rows = new Map(d.epochs.map(r => [r.epoch, r]));
          setShown({ before, rows });
          setServed(s => ({
            figures: s.figures || rows.size > 0,
            circulating:
              s.circulating ||
              d.epochs.some(r => r.circulatingSupply !== undefined)
          }));
        },
        () => alive && setShown({ before, rows: new Map() })
      )
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [before]);

  const header = (
    <div className="page-header row g-3 align-items-start">
      <div className="col-auto">
        <h1 className="h3">Epochs</h1>
        <p className="text-body-tertiary lh-sm mb-0 mt-1">
          Every Solana mainnet epoch, each with its own page
        </p>
      </div>
    </div>
  );
  if (current == null || before == null || (!shown && loading))
    return (
      <div className="mb-9">
        {header}
        <PageSkeleton rows={SKELETON.epochs} />
      </div>
    );

  const { figures, circulating } = served;
  // The rows on screen: the page last loaded (the next one swaps in when
  // its data arrives).
  const at = shown?.before ?? before;
  const rows = shown?.rows ?? null;
  const epochs = Array.from(
    { length: Math.min(PAGE, at) },
    (_, i) => at - 1 - i
  );
  const page = Math.floor((current + 1 - at) / PAGE);
  const pages = Math.ceil((current + 1) / PAGE);
  const href = (p: number) =>
    p <= 0 ? '/epochs' : `/epochs?before=${current + 1 - p * PAGE}`;

  return (
    <div className="mb-9">
      {header}
      <SectionCard title="All Epochs" icon="calendar">
        <Table
          responsive
          size="sm"
          className="data-table fs-9 mb-0"
          // Fixed column widths: every page lays out the same, whatever
          // its figures (a Tower page's numbers vs an Alpenglow page's).
          style={{
            tableLayout: 'fixed',
            minWidth: figures ? (circulating ? 1000 : 820) : undefined,
            opacity: loading ? 0.55 : 1,
            transition: 'opacity 0.15s'
          }}
        >
          <colgroup>
            <col style={{ width: '7.5rem' }} />
            <col style={{ width: '7rem' }} />
            <col style={{ width: '6.5rem' }} />
            {figures && (
              <>
                <col style={{ width: '9rem' }} />
                <col style={{ width: '5.5rem' }} />
                <col style={{ width: '6rem' }} />
                <col style={{ width: '5.5rem' }} />
                <col style={{ width: '7rem' }} />
                {circulating && (
                  <>
                    <col style={{ width: '9rem' }} />
                    <col style={{ width: '6.5rem' }} />
                  </>
                )}
              </>
            )}
            <col style={{ width: '7rem' }} />
          </colgroup>
          <thead>
            <tr className="text-nowrap">
              <th>Epoch</th>
              <th>Started</th>
              <th>Consensus</th>
              {figures && (
                <>
                  <th className="text-end">Stake</th>
                  <th className="text-end">Validators</th>
                  <th className="text-end">Blocks</th>
                  <th className="text-end">Skip Rate</th>
                  <th className="text-end">Fees and Tips</th>
                  {circulating && (
                    <>
                      <th className="text-end">Circulating</th>
                      <th className="text-end">Circulating %</th>
                    </>
                  )}
                </>
              )}
              <th />
            </tr>
          </thead>
          <tbody>
            {epochs.map(e => (
              <tr key={e}>
                <td className="fw-semibold">
                  <Link to={`/epoch/${e}`}>Epoch {e}</Link>
                </td>
                <td className="text-nowrap text-body-secondary">
                  {rows?.get(e)?.startTime
                    ? new Date(
                        rows.get(e)!.startTime! * 1000
                      ).toLocaleDateString('en-US', {
                        dateStyle: 'medium',
                        timeZone: 'UTC'
                      })
                    : '—'}
                </td>
                <td className="text-body-secondary">
                  {e >= MAINNET_ACTIVATION_EPOCH ? 'Alpenglow' : 'TowerBFT'}
                </td>
                {figures && (
                  <Figures r={rows?.get(e)} circulating={circulating} />
                )}
                <td className="text-end">
                  {e === current && (
                    <span className="badge badge-soft badge-soft-warning">
                      In progress
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
        {/* Plain links (not buttons) so every index page can be followed. */}
        <nav
          aria-label="Epoch pages"
          className="d-flex justify-content-between mt-2 fs-9"
        >
          {page > 0 ? <Link to={href(page - 1)}>← Newer</Link> : <span />}
          <span className="text-body-tertiary">
            Page {page + 1} of {pages}
          </span>
          {page < pages - 1 ? (
            <Link to={href(page + 1)}>Older →</Link>
          ) : (
            <span />
          )}
        </nav>
      </SectionCard>
    </div>
  );
};

export default Epochs;
