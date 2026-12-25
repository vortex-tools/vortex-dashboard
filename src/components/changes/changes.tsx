import Badge from 'components/base/Badge';
import { clientBase, isKnownClient } from 'helpers/clients';
import { explorerAddress } from 'helpers/explorer';
import { formatLamports } from 'helpers/utils';
import { ActivityEvent, HostState } from 'providers/vortex-schemas';
import { ReactNode } from 'react';

/** Each kind of vote-account change: its label, and whether it touches
 *  what a leak would cost delegators (the withdrawer, withdrawals). */
export const CHANGE_KIND: Record<
  string,
  {
    label: string;
    bg: 'warning' | 'info' | 'secondary' | 'primary' | 'success';
  }
> = {
  withdrawer: { label: 'Withdrawer', bg: 'warning' },
  // Gray, unlike the withdrawer change (amber): a withdrawal is routine
  // (commission taken out), a new withdrawer is the key that matters.
  withdraw: { label: 'Withdrawal', bg: 'secondary' },
  // SOL or tokens sent from the identity account: mostly routine
  // payments; a large one, or one to a new recipient, stands out.
  identityWithdraw: { label: 'Identity withdrawal', bg: 'secondary' },
  voter: { label: 'Voter', bg: 'info' },
  identity: { label: 'Identity', bg: 'info' },
  inflationCommission: { label: 'Inflation commission', bg: 'primary' },
  blockRevenueCommission: { label: 'Block-reward commission', bg: 'primary' },
  inflationCollector: { label: 'Inflation collector', bg: 'secondary' },
  blockRevenueCollector: { label: 'Fee collector', bg: 'secondary' },
  create: { label: 'Created', bg: 'secondary' },
  // Host changes (where and what it runs).
  // A failover's move back reads Failback (paired on the Activity page).
  // Green: its own color, apart from the key changes' info.
  failover: { label: 'Failover', bg: 'success' },
  migration: { label: 'Migration', bg: 'primary' },
  software: { label: 'Software', bg: 'secondary' },
  // Jito-Solana connecting to BAM, or leaving it (same version).
  bam: { label: 'BAM', bg: 'info' }
};

/** The host-change kinds (no transaction, no signer). */
export const HOST_KINDS = new Set(['failover', 'migration', 'software', 'bam']);

/** A BAM event as what it did: "BAM connected" / "BAM disconnected". */
export const bamLabel = (e: { kind: string; bamChange?: string | null }) =>
  e.kind !== 'bam'
    ? null
    : e.bamChange === 'connected'
      ? 'BAM connected'
      : e.bamChange === 'disconnected'
        ? 'BAM disconnected'
        : null;

/** Versions compared by their numbers, then a release (no suffix) above
 *  its pre-releases: 4.3.2 < 4.4.0-rc.0 < 4.4.0-rc.1 < 4.4.0. */
export const compareVersions = (a: string, b: string) => {
  const parse = (v: string) => {
    const [core, pre] = v.replace(/^v/, '').split('-', 2);
    return { nums: core.split('.').map(Number), pre: pre ?? null };
  };
  const x = parse(a);
  const y = parse(b);
  for (let i = 0; i < Math.max(x.nums.length, y.nums.length); i++) {
    const d = (x.nums[i] ?? 0) - (y.nums[i] ?? 0);
    if (d) return d;
  }
  if (x.pre === y.pre) return 0;
  if (x.pre == null) return 1;
  if (y.pre == null) return -1;
  return x.pre.localeCompare(y.pre, undefined, { numeric: true });
};

/** A software change as what it was: a client switch (another base
 *  client), else an upgrade or downgrade of the version. */
export const softwareLabel = (e: ActivityEvent) => {
  const base = (id: string | null | undefined) =>
    id && isKnownClient(id) ? clientBase(id) : id;
  const from = e.before;
  const to = e.after;
  if (base(from?.clientId) !== base(to?.clientId)) return 'Client switch';
  if (from?.version && to?.version) {
    const c = compareVersions(to.version, from.version);
    if (c > 0) return 'Upgrade';
    if (c < 0) return 'Downgrade';
  }
  return null;
};

/** A voter event as what it was: under the same voter, a BLS key
 *  registered (the account's first), rotated or (unknown which) set; else
 *  the voter changed. null: older APIs (plain "Voter"). */
export const voterLabel = (e: ActivityEvent) => {
  if (e.kind !== 'voter' || e.voterChanged == null) return null;
  if (e.voterChanged) return 'Voter changed';
  if (e.blsKeyChanged == null) return 'BLS key set';
  if (!e.blsKeyChanged) return 'Voter re-authorized';
  return e.oldBlsPubkey ? 'BLS key rotated' : 'BLS key registered';
};

/** A voter event that gave the account a new BLS key (with or without a
 *  new voter); older APIs' same-voter events count. */
export const isBlsChange = (e: ActivityEvent) =>
  e.kind === 'voter' &&
  (e.blsKeyChanged === true ||
    (e.voterChanged === false && e.blsKeyChanged == null));

/** The Activity filter's BLS option (voter events with a new BLS key). */
export const BLS_FILTER = 'bls';

/** A change that set something to what it already was (a commission
 *  re-sent at its rate, a collector or authority re-set, the voter
 *  re-authorized with the same BLS key): not listed. */
export const isNoopChange = (e: ActivityEvent) => {
  if (e.kind === 'voter')
    return e.voterChanged === false && e.blsKeyChanged === false;
  if (
    HOST_KINDS.has(e.kind) ||
    e.kind === 'withdraw' ||
    e.kind === 'create' ||
    e.kind === 'identityWithdraw'
  )
    return false;
  return e.oldValue != null && e.oldValue === e.newValue;
};

/** A voter event that only touched the BLS key (same voter). */
const blsOnly = (e: ActivityEvent) =>
  e.kind === 'voter' && e.voterChanged === false;

export const ChangeBadge = ({
  kind,
  label,
  shade = false
}: {
  kind: string;
  /** In place of the kind's label (a software change's "Upgrade"). */
  label?: string | null;
  /** A slightly different shade of the kind's color (a failback beside
   *  its failover). */
  shade?: boolean;
}) => {
  const k = CHANGE_KIND[kind];
  return (
    <Badge
      bg={k?.bg ?? 'secondary'}
      className={`text-nowrap${shade ? ' badge-soft-shade' : ''}`}
    >
      {label ?? k?.label ?? kind}
    </Badge>
  );
};

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

/** An address as a short monospace link to Explorer, its whole on hover. */
export const ShortAddress = ({
  address,
  isTestnet
}: {
  address: string;
  isTestnet: boolean;
}) => (
  <a
    href={explorerAddress(address, isTestnet)}
    target="_blank"
    rel="noreferrer"
    className="font-monospace"
    title={address}
  >
    {short(address)}
  </a>
);

const bpsPct = (v: unknown) =>
  typeof v === 'number' ? `${(v / 100).toLocaleString()}%` : null;

/** Where a host is ("Frankfurt, DE · OVH SAS") and, for a software
 *  change, what it runs ("Agave 4.3.2"). */
const placeOf = (h: HostState | null | undefined) =>
  [
    [h?.geo?.city, h?.geo?.countryCode].filter(Boolean).join(', '),
    h?.geo?.asnOrganization
  ]
    .filter(Boolean)
    .join(' · ');
const hostText = (
  h: HostState | null | undefined,
  other: HostState | null | undefined,
  software: boolean
) => {
  if (!h) return null;
  // The base client and its version ("Agave 4.3.2"): which fork it builds
  // blocks with (Jito, BAM, Harmonic) is left out.
  const client =
    h.clientId && isKnownClient(h.clientId)
      ? clientBase(h.clientId)
      : h.clientId;
  const run = [client, h.version].filter(Boolean).join(' ');
  if (software) return run || null;
  const place = placeOf(h);
  const host = h.host != null ? `host ${h.host}` : null;
  // Two hosts in the same place (a failover within a data center): which.
  if (place && host && place === placeOf(other)) return `${place} (${host})`;
  return place || host;
};

/** A change's value (new or old) as the UI shows it: an address linked,
 *  a commission as a percent, a withdrawal's amount and recipient, a
 *  creation's commissions, a host's place (or what it runs). null: nothing to show. */
export const changeValue = (
  e: ActivityEvent,
  which: 'new' | 'old',
  isTestnet: boolean
): ReactNode => {
  if (HOST_KINDS.has(e.kind))
    return hostText(
      which === 'new' ? e.after : e.before,
      which === 'new' ? e.before : e.after,
      e.kind === 'software' || e.kind === 'bam'
    );
  if (e.kind === 'identityWithdraw') {
    if (which === 'old') return null;
    const to = e.recipientOwner ?? e.recipient;
    return (
      <>
        <WithdrawalAmount e={e} />
        {to && (
          <>
            {' to '}
            <ShortAddress address={to} isTestnet={isTestnet} />
          </>
        )}
        {e.newRecipient && (
          <Badge bg="danger" className="ms-2 text-nowrap">
            New recipient
          </Badge>
        )}
      </>
    );
  }
  const v = which === 'new' ? e.newValue : e.oldValue;
  if (e.kind === 'inflationCommission' || e.kind === 'blockRevenueCommission')
    return bpsPct(v);
  if (e.kind === 'create') {
    if (which === 'old' || !v || typeof v !== 'object') return null;
    const c = v as Record<string, unknown>;
    const parts = [
      bpsPct(c.inflationCommissionBps) &&
        `${bpsPct(c.inflationCommissionBps)} inflation`,
      bpsPct(c.blockRevenueCommissionBps) &&
        `${bpsPct(c.blockRevenueCommissionBps)} block rewards`
    ].filter(Boolean);
    return parts.length ? parts.join(' · ') : 'new vote account';
  }
  if (e.kind === 'withdraw') {
    if (which === 'old') return null;
    return (
      <>
        {e.lamports != null && (
          <span className="font-monospace">
            {formatLamports(e.lamports, 2)}
          </span>
        )}
        {typeof v === 'string' && (
          <>
            {' to '}
            <ShortAddress address={v} isTestnet={isTestnet} />
          </>
        )}
      </>
    );
  }
  // Same voter, new BLS key: the keys are the BLS ones (not linkable).
  if (blsOnly(e)) {
    const k = which === 'new' ? e.blsPubkey : e.oldBlsPubkey;
    return k ? (
      <span className="font-monospace" title={`BLS key ${k}`}>
        {`${k.slice(0, 4)}…${k.slice(-4)}`}
      </span>
    ) : null;
  }
  if (typeof v !== 'string') return null;
  const bls = which === 'new' ? e.blsPubkey : e.oldBlsPubkey;
  return (
    <>
      <ShortAddress address={v} isTestnet={isTestnet} />
      {e.kind === 'voter' && bls && (
        <span className="text-body-tertiary" title={`BLS key ${bls}`}>
          {' '}
          + BLS key
        </span>
      )}
    </>
  );
};

/** An identity withdrawal's size in SOL (tokens: null). */
export const withdrawalSol = (e: ActivityEvent) =>
  e.kind === 'identityWithdraw' && !e.token && e.lamports != null
    ? e.lamports / 1e9
    : null;
/** "◎0.0072" or "1,250 USDC": the SOL, or the token amount and its
 *  symbol (its mint, shortened, where the API has no symbol). */
const WithdrawalAmount = ({ e }: { e: ActivityEvent }) => {
  if (e.token) {
    const raw = e.token.amount;
    const d = e.token.decimals;
    const whole = raw.length > d ? raw.slice(0, raw.length - d) : '0';
    const frac = raw
      .padStart(d + 1, '0')
      .slice(-d)
      .replace(/0+$/, '');
    const amount = `${BigInt(whole).toLocaleString('en-US')}${frac ? `.${frac.slice(0, 4)}` : ''}`;
    return (
      <span className="font-monospace" title={`Token ${e.token.mint}`}>
        {amount}{' '}
        {e.token.symbol ? (
          e.token.symbol
        ) : (
          <span className="text-body-tertiary">{short(e.token.mint)}</span>
        )}
      </span>
    );
  }
  const sol = withdrawalSol(e);
  if (sol == null) return null;
  return (
    <span className="font-monospace">
      {formatLamports(e.lamports!, sol >= 1 ? 2 : 4)}
    </span>
  );
};

/** When an event happened (unix s): its block's time, or when a host
 *  change was first seen. */
export const eventTime = (e: ActivityEvent) =>
  e.blockTime ?? e.observedAt ?? e.time ?? null;

/** "12 min ago" / "3 h ago" / "Oct 27": when a change landed. */
export const whenText = (unixS: number | null) => {
  if (unixS == null) return null;
  const secs = Date.now() / 1000 - unixS;
  if (secs < 3600) return `${Math.max(1, Math.round(secs / 60))} min ago`;
  if (secs < 86_400) return `${Math.round(secs / 3600)} h ago`;
  return new Date(unixS * 1000).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric'
  });
};
