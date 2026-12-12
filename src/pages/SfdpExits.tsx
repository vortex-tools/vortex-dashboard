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

const SHOWN: Record<Shown, { label: string; bg: BadgeBg; meaning: string }> = {
  out: {
    label: 'Not delegated',
    bg: 'secondary',
    meaning:
      'Approved, eligible, no SFDP stake now; a published exit rule fits (term ended, or graduation). A fit, not a verdict: SFDP has delegated again to validators it dropped'
  },
  unfit: {
    label: 'Not delegated',
    bg: 'warning',
    meaning:
      'Approved, eligible, no SFDP stake now, and no published exit rule fits'
  },
  ineligible: {
    label: 'Ineligible',
    bg: 'warning',
    meaning: 'Fails a measured criterion now (sfdpEligible false)'
  },
  removed: {
    label: 'Not listed',
    bg: 'info',
    meaning:
      "Not in the Foundation's participant list right now (no SFDP state). The list drops validators briefly at times (Gotas was back as Approved two days later), so not necessarily removed"
  },
  back: {
    label: 'Back',
    bg: 'primary',
    meaning: 'SFDP delegates to it again after the exit'
  }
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
      <span title="The epoch SFDP's stake on it was gone (over 50 SOL the epoch before, none in this one); earlier drops on hover">
        Dropped
      </span>
    ),
    accessorFn: e => e.drops[e.drops.length - 1],
    cell: ({ row: { original: e } }) => (
      <span
        title={
          e.drops.length > 1 || e.readds.length
            ? `Dropped in ${e.drops.join(', ')}${e.readds.length ? `; delegated to again in ${e.readds.join(', ')}` : ''}`
            : undefined
        }
      >
        Epoch {e.drops[e.drops.length - 1]}
        {e.drops.length > 1 && (
          <span className="text-body-tertiary"> · {e.drops.length}×</span>
        )}
        {/* Delegated to again since its last drop. */}
        {backSince(e) != null && (
          <span className="d-block fs-10 text-body-tertiary">
            back in epoch {backSince(e)}
          </span>
        )}
      </span>
    ),
    meta: NOWRAP
  },
  {
    id: 'stakePrev',
    header: () => (
      <span title="SFDP's stake on it the epoch before it was dropped">
        SFDP stake before
      </span>
    ),
    accessorFn: e => e.stakePrev ?? -1,
    cell: ({ row: { original: e } }) =>
      e.stakePrev != null ? compactSol(e.stakePrev) : '—',
    meta: END
  },
  {
    id: 'stakeNow',
    header: () => (
      <span title="SFDP's stake on it now (effective this epoch): 0 while it isn't delegated to">
        SFDP stake now
      </span>
    ),
    accessorFn: e => e.now?.sfdpStake ?? -1,
    cell: ({ row: { original: e } }) =>
      e.now?.sfdpStake != null ? (
        e.now.sfdpStake > 0 ? (
          compactSol(e.now.sfdpStake)
        ) : (
          <span className="text-body-tertiary">◎0</span>
        )
      ) : (
        '—'
      ),
    meta: END
  },
  {
    id: 'shown',
    header: () => (
      <span title="What the dashboard calls it today, from the API's fields (on hover)">
        Shown as
      </span>
    ),
    accessorFn: e => e.shown,
    cell: ({ row: { original: e } }) => {
      const m = SHOWN[e.shown];
      return (
        <Badge bg={m.bg} title={m.meaning}>
          {m.label}
        </Badge>
      );
    },
    meta: NOWRAP
  },
  {
    id: 'why',
    header: () => (
      <span title="The API's fields behind it: participant state, the exit rules that fit (sfdpExitFits), eligibility and the failing criteria">
        API says
      </span>
    ),
    accessorFn: e =>
      [e.now?.sfdpState, ...(e.now?.sfdpExitFits ?? [])]
        .filter(Boolean)
        .join(' '),
    cell: ({ row: { original: e } }) => {
      const s = e.now;
      if (!s)
        return <span className="text-body-tertiary">not in the summary</span>;
      if (!s.sfdpState)
        return (
          <span className="fs-10">
            not in the participant list now (may be brief)
          </span>
        );
      const bits = [
        s.sfdpState,
        s.sfdpExitFits && exitFitsText(s.sfdpExitFits),
        s.sfdpEligible === false
          ? s.sfdpFailing?.length
            ? `fails ${s.sfdpFailing.join(', ')}`
            : 'not eligible'
          : s.sfdpEligible
            ? 'eligible'
            : null
      ].filter(Boolean);
      return <span className="fs-10">{bits.join(' · ')}</span>;
    },
    meta: NOWRAP
  },
  {
    id: 'term',
    header: () => (
      <span title="Its onboarding epoch and when its 12-month term ends, as the API has them (est.: the onboarding epoch's start isn't recorded; over by the API's 340-epoch fallback)">
        Term
      </span>
    ),
    accessorFn: e => e.now?.sfdpTermEndsAt ?? -1,
    cell: ({ row: { original: e } }) => {
      const s = e.now;
      if (s?.sfdpOnboardingEpoch == null && s?.sfdpTermEndsAt == null)
        return <span className="text-body-tertiary">—</span>;
      return (
        <span className="fs-10">
          {s.sfdpOnboardingEpoch != null && `from ${s.sfdpOnboardingEpoch}`}
          {s.sfdpTermEndsAt != null
            ? ` · ${s.sfdpTermEndsAt * 1000 < Date.now() ? 'ended' : 'ends'} ${date(s.sfdpTermEndsAt)}`
            : // No start recorded for its onboarding epoch: over by
              // the API's fallback (340+ epochs, more than a year).
              s.sfdpTermEstimated && ' · over (est.)'}
        </span>
      );
    },
    meta: NOWRAP
  }
];

const FILTERS: Array<[Shown | 'all', string]> = [
  ['all', 'All'],
  ['out', 'Not delegated'],
  ['unfit', 'No rule fits'],
  ['ineligible', 'Ineligible'],
  ['removed', 'Not listed'],
  ['back', 'Back']
];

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

  const [filter, setFilter] = useState<Shown | 'all'>('all');
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: exits?.length ?? 0 };
    for (const e of exits ?? []) c[e.shown] = (c[e.shown] ?? 0) + 1;
    return c;
  }, [exits]);
  const shown = useMemo(
    () => (exits ?? []).filter(e => filter === 'all' || e.shown === filter),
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
  const first = history?.[0]?.epoch;
  const last = history?.[history.length - 1]?.epoch;

  return (
    <div className="mb-9">
      <div className="page-header row g-3 align-items-start justify-content-between">
        <div className="col-auto">
          <h1 className="h3">SFDP Exits</h1>
          <p className="text-body-tertiary lh-sm mb-0 mt-1">
            Every validator the Solana Foundation Delegation Program stopped
            delegating to
            {first != null && last != null ? ` in epochs ${first}–${last}` : ''}
            , and what the API says about it now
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
                label="Validators Dropped"
                value={counts.all.toLocaleString()}
                sublabel={`${exits.reduce((a, e) => a + e.drops.length, 0).toLocaleString()} drops in ${EPOCHS} epochs`}
              />
            </div>
            <div className="col-6 col-lg-3">
              <StatCard
                label="Not Delegated Now"
                value={(
                  (counts.out ?? 0) + (counts.unfit ?? 0)
                ).toLocaleString()}
                sublabel="eligible, no SFDP stake"
              />
            </div>
            <div className="col-6 col-lg-3">
              <StatCard
                label="Back"
                value={(counts.back ?? 0).toLocaleString()}
                sublabel="SFDP delegates to them again"
              />
            </div>
            <div className="col-6 col-lg-3">
              <StatCard
                label="No Rule Fits"
                value={(counts.unfit ?? 0).toLocaleString()}
                sublabel="neither term nor graduation"
              />
            </div>
          </div>
          <SectionCard
            title="Dropped Validators"
            icon="log-out"
            info={`Each validator SFDP stopped delegating to in its last ${EPOCHS} epochs (from /pool SFDP's history: over 50 SOL one epoch, none the next), its latest drop first, with today's fields from /validators/status/summary and what the dashboard shows for them. Hover a badge for its rule.`}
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
