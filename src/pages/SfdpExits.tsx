import { ColumnDef } from '@tanstack/react-table';
import AdvanceTable from 'components/base/AdvanceTable';
import AdvanceTableFooter from 'components/base/AdvanceTableFooter';
import Badge, { BadgeBg } from 'components/base/Badge';
import BackLink from 'components/common/BackLink';
import PageSkeleton, { SKELETON } from 'components/common/PageSkeleton';
import SearchBox from 'components/common/SearchBox';
import SectionCard from 'components/common/SectionCard';
import StatCard from 'components/common/StatCard';
import UntrackedState from 'components/common/UntrackedState';
import { compactSol } from 'components/pools/pools';
import { exitFitsText } from 'helpers/sfdp';
import { API_ENDPOINT } from 'helpers/apiEndpoint';
import { getJson } from 'helpers/http';
import useAdvanceTable from 'hooks/useAdvanceTable';
import AdvanceTableProvider from 'providers/AdvanceTableProvider';
import {
  VALIDATOR_STATUS_SUMMARY_KEY,
  VortexDataContext
} from 'providers/VortexDataProvider';
import { ValidatorStatusSummaryRow } from 'providers/vortex-schemas';
import { useContext, useEffect, useMemo, useState } from 'react';
import { ButtonGroup, ToggleButton } from 'react-bootstrap';
import { Link } from 'react-router';
import { z } from 'zod';

/** Epochs of SFDP history read (the API's most). */
const EPOCHS = 50;

const refSchema = z.object({
  voteKey: z.string(),
  identity: z.string().nullable().catch(null),
  name: z.string().nullable().catch(null),
  stakePrev: z.number().nullable().optional().catch(null)
});
const historySchema = z.object({
  history: z.array(
    z.object({
      epoch: z.number(),
      added: z.array(refSchema).catch([]),
      dropped: z.array(refSchema).catch([])
    })
  )
});
type History = z.infer<typeof historySchema>['history'];

// One read per session: SFDP's last 50 epochs of adds and drops.
let historyRequest: Promise<History> | null = null;
const loadHistory = () =>
  (historyRequest ??= getJson(`${API_ENDPOINT}/pool`, {
    name: 'SFDP',
    limit: EPOCHS
  })
    .then(j => historySchema.parse(j).history)
    .catch(err => {
      historyRequest = null;
      throw err;
    }));

/** What the dashboard calls the validator today. */
type Shown = 'out' | 'unfit' | 'ineligible' | 'removed' | 'back';

const SHOWN: Record<Shown, { label: string; bg: BadgeBg }> = {
  out: { label: 'Not delegated', bg: 'secondary' },
  unfit: { label: 'Not delegated', bg: 'secondary' },
  ineligible: { label: 'Ineligible', bg: 'warning' },
  removed: { label: 'Not listed', bg: 'info' },
  back: { label: 'Back', bg: 'primary' }
};

/** The published criteria a validator fails now (sfdpFailing), in words. */
const FAILING: Record<string, string> = {
  approved: 'not approved',
  belowGraduation: 'graduated (300K+ SOL)',
  versionMeetsMinimum: 'old version',
  commissionWithinLimit: 'commission over 5%',
  mevCommissionWithinLimit: 'MEV commission over 10%',
  asnWithinLimit: 'too much stake on its network (ASN)',
  dataCenterWithinLimit: 'too much stake in its data center',
  clientAllowed: 'client not allowed',
  externalStakeWithinLimit: 'too much other stake'
};
/** An exit rule that fits it (sfdpExitFits), in words. */
const FITS: Record<string, string> = {
  term: 'term ended',
  graduation: 'graduated',
  asn: 'too much stake on its network (ASN)'
};

/** Why it's out, as far as the published rules tell: a criterion it
 *  fails now, else the exit rule that fits; '-' when none does (or it's
 *  back). */
const whyOf = (e: Exit): string => {
  const s = e.now;
  if (e.shown === 'back') return '-';
  if (e.shown === 'removed') return 'not in the participant list';
  if (s?.sfdpEligible === false && s.sfdpFailing?.length)
    return s.sfdpFailing.map(f => FAILING[f] ?? f).join(', ');
  if (s?.sfdpExitFits?.length)
    return s.sfdpExitFits.map(f => FITS[f] ?? f).join(', ');
  return '-';
};

const shownOf = (s: ValidatorStatusSummaryRow | undefined): Shown => {
  if (!s?.sfdpState) return 'removed';
  if ((s.sfdpStake ?? 0) > 0) return 'back';
  if (s.sfdpEligible === false) return 'ineligible';
  return s.sfdpExitFits?.length ? 'out' : 'unfit';
};

type Exit = {
  voteKey: string;
  identity: string | null;
  name: string | null;
  /** Every epoch SFDP dropped it in (oldest first), and re-added it in. */
  drops: number[];
  readds: number[];
  /** Its SFDP stake the epoch before the last drop. */
  stakePrev: number | null;
  now: ValidatorStatusSummaryRow | undefined;
  shown: Shown;
};

/** The first epoch SFDP delegated to it again after its last drop. */
const backSince = (e: Exit) =>
  e.readds.find(r => r > e.drops[e.drops.length - 1]) ?? null;

const date = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);

const NOWRAP = {
  headerProps: { className: 'text-nowrap' },
  cellProps: { className: 'text-nowrap' }
};
const END = {
  headerProps: { className: 'text-end text-nowrap' },
  cellProps: { className: 'text-end text-nowrap font-monospace' }
};

const columns: ColumnDef<Exit>[] = [
  {
    id: 'validator',
    header: 'Validator',
    accessorFn: e => e.name ?? e.voteKey,
    cell: ({ row: { original: e } }) => (
      <Link
        to={`/validator/${e.identity ?? e.voteKey}`}
        className="d-inline-block text-truncate align-bottom"
        style={{ maxWidth: 220 }}
        title={e.voteKey}
      >
        {e.name ?? `${e.voteKey.slice(0, 4)}…${e.voteKey.slice(-4)}`}
      </Link>
    ),
    meta: NOWRAP
  },
  {
    id: 'exit',
    header: () => (
      <span title="The epoch SFDP's stake on it was gone; earlier drops on hover">
        Dropped
      </span>
    ),
    accessorFn: e => e.drops[e.drops.length - 1],
    cell: ({ row: { original: e } }) => (
      <span
        title={
          e.drops.length > 1
            ? `Dropped in ${e.drops.join(', ')}${e.readds.length ? `; delegated to again in ${e.readds.join(', ')}` : ''}`
            : undefined
        }
      >
        {e.drops[e.drops.length - 1]}
        {e.drops.length > 1 && (
          <span className="text-body-tertiary"> · {e.drops.length}×</span>
        )}
      </span>
    ),
    meta: END
  },
  {
    id: 'stakePrev',
    header: () => (
      <span title="SFDP's stake on it the epoch before it was dropped">
        Stake before
      </span>
    ),
    accessorFn: e => e.stakePrev ?? -1,
    cell: ({ row: { original: e } }) =>
      e.stakePrev != null ? compactSol(e.stakePrev) : '-',
    meta: END
  },
  {
    id: 'stakeNow',
    header: () => <span title="SFDP's stake on it this epoch">Stake now</span>,
    accessorFn: e => e.now?.sfdpStake ?? -1,
    cell: ({ row: { original: e } }) =>
      e.now?.sfdpStake ? compactSol(e.now.sfdpStake) : '-',
    meta: END
  },
  {
    id: 'shown',
    header: 'Status',
    accessorFn: e => e.shown,
    cell: ({ row: { original: e } }) => {
      const m = SHOWN[e.shown];
      const since = e.shown === 'back' ? backSince(e) : null;
      return (
        <>
          <Badge bg={m.bg}>{m.label}</Badge>
          {since != null && (
            <span className="text-body-tertiary ms-1">since {since}</span>
          )}
        </>
      );
    },
    meta: NOWRAP
  },
  {
    id: 'why',
    header: () => (
      <span title="The published criterion it fails now, else the exit rule that fits it. Inferred: the Foundation publishes neither its decisions nor reasons">
        Why (inferred)
      </span>
    ),
    accessorFn: e => whyOf(e),
    meta: NOWRAP
  },
  {
    id: 'term',
    header: () => (
      <span title="When its 12-month term ends (or ended)">Term ends</span>
    ),
    accessorFn: e => e.now?.sfdpTermEndsAt ?? -1,
    cell: ({ row: { original: e } }) =>
      e.now?.sfdpTermEndsAt != null ? date(e.now.sfdpTermEndsAt) : '-',
    meta: NOWRAP
  }
];

type Filter = 'outNow' | 'back' | 'all';
const FILTERS: Array<[Filter, string]> = [
  ['outNow', 'Out now'],
  ['back', 'Back'],
  ['all', 'All']
];
const inFilter = (e: Exit, f: Filter) =>
  f === 'all' || (f === 'back' ? e.shown === 'back' : e.shown !== 'back');

/**
 * Every validator SFDP stopped delegating to in its last 50 epochs, and
 * what the API (and so the dashboard) says about it now - for checking
 * that an exit reads as a fit (term ended, graduation), never as final. Staging only.
 */
const SfdpExits = () => {
  const context = useContext(VortexDataContext);
  const fetchSummary = context?.validatorStatusSummaryState.fetchData;
  useEffect(() => {
    fetchSummary?.(VALIDATOR_STATUS_SUMMARY_KEY);
  }, [fetchSummary]);
  const summary = context?.validatorStatusSummaryState.data.get(
    VALIDATOR_STATUS_SUMMARY_KEY
  );
  const [history, setHistory] = useState<History | null | undefined>();
  useEffect(() => {
    let alive = true;
    loadHistory().then(
      h => alive && setHistory(h),
      () => alive && setHistory(null)
    );
    return () => {
      alive = false;
    };
  }, []);

  const exits = useMemo(() => {
    if (!history || !summary) return null;
    const byVote = new Map(summary.validators.map(v => [v.voteAccount, v]));
    const m = new Map<string, Omit<Exit, 'now' | 'shown'>>();
    for (const e of history) {
      for (const d of e.dropped) {
        const x = m.get(d.voteKey) ?? {
          voteKey: d.voteKey,
          identity: d.identity,
          name: d.name,
          drops: [],
          readds: [],
          stakePrev: null
        };
        x.drops.push(e.epoch);
        x.stakePrev = d.stakePrev ?? null;
        x.name ??= d.name;
        x.identity ??= d.identity;
        m.set(d.voteKey, x);
      }
      for (const a of e.added) {
        const x = m.get(a.voteKey);
        if (x) x.readds.push(e.epoch);
      }
    }
    return [...m.values()].map(x => {
      const now = byVote.get(x.voteKey);
      return {
        ...x,
        name: now?.name ?? x.name,
        identity: now?.identity ?? x.identity,
        now,
        shown: shownOf(now)
      };
    });
  }, [history, summary]);

  // Opens on the ones still out: most dropped validators come back.
  const [filter, setFilter] = useState<Filter>('outNow');
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: exits?.length ?? 0 };
    for (const e of exits ?? []) c[e.shown] = (c[e.shown] ?? 0) + 1;
    c.outNow = c.all - (c.back ?? 0);
    return c;
  }, [exits]);
  const shown = useMemo(
    () => (exits ?? []).filter(e => inFilter(e, filter)),
    [exits, filter]
  );
  const table = useAdvanceTable({
    columns,
    data: shown,
    sortable: true,
    pagination: true,
    pageSize: 25,
    getRowId: e => e.voteKey,
    resetPageKey: filter,
    initialState: { sorting: [{ id: 'exit', desc: true }] }
  });
  // Stake now is 0 for every validator still out: shown with Back / All.
  const { setColumnVisibility } = table;
  useEffect(() => {
    setColumnVisibility({ stakeNow: filter !== 'outNow' });
  }, [filter, setColumnVisibility]);
  const first = history?.[0]?.epoch;
  const last = history?.[history.length - 1]?.epoch;

  return (
    <div className="mb-9">
      <div className="page-header row g-3 align-items-start justify-content-between">
        <div className="col-auto">
          <h1 className="h3">SFDP Exits</h1>
          <p className="text-body-tertiary lh-sm mb-0 mt-1">
            Validators the Solana Foundation Delegation Program stopped
            delegating to
            {first != null && last != null ? ` in epochs ${first}–${last}` : ''}
          </p>
        </div>
        <div className="col-auto">
          <BackLink to="/pool/SFDP" label="SFDP" />
        </div>
      </div>
      {!exits ? (
        history === null || context?.validatorStatusSummaryState.error ? (
          <UntrackedState>
            SFDP&apos;s history isn&apos;t available right now.
          </UntrackedState>
        ) : (
          <PageSkeleton rows={SKELETON.sfdpExits} />
        )
      ) : (
        <div className="d-flex flex-column gap-3">
          <div className="row g-3">
            <div className="col-6 col-lg-3">
              <StatCard
                label="Dropped"
                value={counts.all.toLocaleString()}
                sublabel={`${exits.reduce((a, e) => a + e.drops.length, 0).toLocaleString()} drops in ${EPOCHS} epochs`}
              />
            </div>
            <div className="col-6 col-lg-3">
              <StatCard
                label="Out Now"
                value={(counts.outNow ?? 0).toLocaleString()}
                sublabel="no SFDP stake"
              />
            </div>
            <div className="col-6 col-lg-3">
              <StatCard
                label="Back"
                value={(counts.back ?? 0).toLocaleString()}
                sublabel="delegated to again"
              />
            </div>
            <div className="col-6 col-lg-3">
              <StatCard
                label="Not Listed"
                value={(counts.removed ?? 0).toLocaleString()}
                sublabel="not in the participant list"
              />
            </div>
          </div>
          <SectionCard
            title="Dropped Validators"
            icon="log-out"
            info={`Each validator SFDP stopped delegating to in its last ${EPOCHS} epochs (over 50 SOL one epoch, none the next), latest drop first. Why: the published criterion it fails now, else the exit rule that fits - inferred, the Foundation publishes neither.`}
          >
            <AdvanceTableProvider {...table}>
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                <SearchBox
                  placeholder="Search validators"
                  onChange={e =>
                    table.setGlobalFilter(e.target.value || undefined)
                  }
                />
                <ButtonGroup size="sm" className="flex-wrap">
                  {FILTERS.map(([k, label]) => (
                    <ToggleButton
                      key={k}
                      id={`sfdp-exits-${k}`}
                      type="radio"
                      name="sfdp-exits"
                      variant="soft-secondary"
                      value={k}
                      checked={filter === k}
                      onChange={() => setFilter(k)}
                    >
                      {label}{' '}
                      <span className="text-body-tertiary fw-normal">
                        {(counts[k] ?? 0).toLocaleString()}
                      </span>
                    </ToggleButton>
                  ))}
                </ButtonGroup>
              </div>
              <AdvanceTable
                tableProps={{ size: 'sm', className: 'data-table fs-9 mb-0' }}
              />
              <AdvanceTableFooter viewAll={false} />
            </AdvanceTableProvider>
          </SectionCard>
        </div>
      )}
    </div>
  );
};

export default SfdpExits;
