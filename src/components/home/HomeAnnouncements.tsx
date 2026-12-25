import Badge from 'components/base/Badge';
import SectionCard from 'components/common/SectionCard';
import {
  announcementTitle,
  isSuperseded,
  postedWhen,
  summary
} from 'components/features/announcements';
import { featureName } from 'components/features/features';
import { proposalName } from 'components/governance/governance';
import { compareVersions } from 'components/changes/changes';
import useAnnouncements from 'hooks/useAnnouncements';
import useSfdpMinimums, { SfdpMinimum } from 'hooks/useSfdpMinimums';
import useCluster from 'hooks/useCluster';
import { useClusterHalt } from 'hooks/useIngestion';
import {
  FEATURES_KEY,
  GOVERNANCE_KEY,
  VortexDataContext
} from 'providers/VortexDataProvider';
import { Announcement } from 'providers/vortex-schemas';
import { ReactNode, useContext, useEffect, useMemo } from 'react';
import { Link } from 'react-router';

const SHOWN = 3;

/** One line of the card: what it is, where it links, why it's here. */
type Item = {
  key: string;
  /** Lower first: a restart, an urgent upgrade, a feature gate
   *  activating, a governance vote, any other upgrade. */
  priority: number;
  title: string;
  /** An internal path, or the post (external). */
  to: string;
  external?: boolean;
  /** The post, when the title links elsewhere (an upgrade's versions). */
  post?: string | null;
  urgent?: boolean;
  /** Unix s, for the right-hand date (and ordering within a priority). */
  at: number | null;
  detail: ReactNode;
  /** Right of the detail line, quiet (a release's SFDP deadline). */
  aside?: ReactNode;
  asideTitle?: string;
};

const CLIENT: Record<string, string> = {
  agave: 'Agave',
  firedancer: 'Firedancer',
  frankendancer: 'Frankendancer'
};
/** "Agave v4.5.2" / "Firedancer 26.11.5" (Firedancer's calendar versions
 *  go without the v). */
const releaseName = (m: SfdpMinimum) =>
  `${CLIENT[m.client] ?? m.client} ${m.client === 'agave' ? 'v' : ''}${m.version}`;
const whenUtc = (t: number) =>
  `${new Date(t * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' })} UTC`;

/**
 * What matters on the served cluster now, most pressing first, at most
 * SHOWN:
 *
 * 1. a restart post while the cluster is halted (or posted this epoch,
 *    not yet finished);
 * 2. a security post or an urgent upgrade or downgrade, posted this
 *    epoch or the last;
 * 3. a feature gate activating at the next epoch boundary, or activated
 *    this epoch (from the gates themselves, so it shows with or without
 *    a post);
 * 4. a governance vote in progress;
 * 5. any other upgrade or downgrade posted this epoch or the last.
 *
 * Nothing while none does.
 */
const HomeAnnouncements = () => {
  const context = useContext(VortexDataContext);
  const announcements = useAnnouncements();
  const { cluster, isTestnet } = useCluster();
  const halt = useClusterHalt();
  const epoch = context?.currentEpochState.epoch ?? null;
  const progress = context?.currentEpochState.progress;
  // When this epoch began (unix s), from its elapsed slots.
  const epochStartedAt =
    progress?.slotIndex != null && progress.slotSeconds
      ? Date.now() / 1000 - progress.slotIndex * progress.slotSeconds
      : null;
  const epochSecs =
    progress?.slotsInEpoch && progress.slotSeconds
      ? progress.slotsInEpoch * progress.slotSeconds
      : null;

  const fetchFeatures = context?.featuresState.fetchData;
  useEffect(() => {
    fetchFeatures?.(FEATURES_KEY);
  }, [fetchFeatures]);
  const features = context?.featuresState.data.get(FEATURES_KEY)?.features;
  // Governance is mainnet's (testnet has none).
  const fetchProposals = context?.governanceProposalsState.fetchData;
  useEffect(() => {
    if (!isTestnet) fetchProposals?.(GOVERNANCE_KEY);
  }, [isTestnet, fetchProposals]);
  const proposals =
    context?.governanceProposalsState.data.get(GOVERNANCE_KEY)?.proposals;
  // Releases and their adoption: the SFDP's minimum versions (mainnet's
  // schedule) and who runs what (Home already reads /cluster/versions).
  const minimums = useSfdpMinimums(!isTestnet)?.minimums;
  const versions = context?.clusterVersionsState.data.get(10)?.epochs;
  const latestVersions = versions?.[versions.length - 1];

  const items = useMemo(() => {
    if (!cluster || epoch == null) return [];
    const postedThisEpoch = (a: Announcement) =>
      epochStartedAt != null && a.postedAt >= epochStartedAt;
    const postedSinceLastEpoch = (a: Announcement) =>
      epochStartedAt != null &&
      epochSecs != null &&
      a.postedAt >= epochStartedAt - epochSecs;
    const post = (a: Announcement, priority: number): Item => ({
      key: `post-${a.id}`,
      priority,
      title: announcementTitle(a),
      to: a.url ?? '/status',
      external: !!a.url,
      urgent: a.urgent,
      at: a.postedAt,
      detail: summary(a)
    });
    const out: Item[] = [];
    // A release per SFDP minimum change that is upcoming or took effect
    // this epoch or the last (several clients at one epoch: one item),
    // with its adoption: the share of all stake on a qualifying version
    // and the validators not yet on one. Its post, when there is one,
    // beside the title (and not listed again on its own).
    const releasePosts = new Set<string>();
    const changes = new Map<number, SfdpMinimum[]>();
    for (const m of minimums ?? []) {
      if (m.notAllowed || !m.version || m.fromEpoch == null) continue;
      if (m.inEffect && m.fromEpoch < epoch - 1) continue;
      changes.set(m.fromEpoch, [...(changes.get(m.fromEpoch) ?? []), m]);
    }
    for (const [from, ms] of changes) {
      const qualifies = (family: string | null, v: string | null) => {
        const m = ms.find(x => x.client === family);
        return !!m && !!v && compareVersions(v, m.version!) >= 0;
      };
      let ready = 0;
      let behind = 0;
      for (const v of latestVersions?.versions ?? [])
        if (qualifies(v.family, v.version)) ready += v.stake;
        else behind += v.validators;
      const share = latestVersions?.stake ? ready / latestVersions.stake : null;
      const names = ms.map(m => m.version!);
      // Its post: an upgrade post naming its epoch, else one sharing a
      // version (minimums included: "at least Agave 4.5.2"); each post
      // goes with one release only.
      const shares = (a: Announcement) =>
        [...a.versions, ...a.minVersions].some(v =>
          names.includes(v.replace(/^v/, ''))
        );
      const candidates = (announcements ?? []).filter(
        a =>
          a.cluster === cluster &&
          a.kind === 'upgrade' &&
          !releasePosts.has(a.id) &&
          (a.epochs.includes(from) || shares(a))
      );
      const post =
        candidates.find(a => a.epochs.includes(from)) ??
        candidates.find(
          a => !(a.epochs.length && changes.has(a.epochs[0])) && shares(a)
        );
      if (post) releasePosts.add(post.id);
      const check = ms.find(m => m.likelyCheckAt != null);
      out.push({
        key: `release-${from}`,
        priority: 4,
        // What to do: "Upgrade to Agave v4.5.2" (Justin, 2026-12-25).
        title: `Upgrade to ${ms.map(releaseName).join(' · ')}`,
        to: '/client-versions',
        post: post?.url ?? null,
        at: post?.postedAt ?? null,
        detail:
          share != null ? (
            <span className="d-inline-flex align-items-center text-nowrap">
              <span
                className="d-inline-block rounded-pill bg-body-secondary me-2"
                style={{ width: 64, height: 5, overflow: 'hidden' }}
              >
                <span
                  className={`d-block h-100 ${share >= 0.67 ? 'bg-success' : 'bg-warning'}`}
                  style={{ width: `${Math.round(share * 100)}%` }}
                />
              </span>
              <span className="font-monospace fw-semibold text-body-emphasis me-1">
                {(share * 100).toFixed(1)}%
              </span>
              upgraded · {behind.toLocaleString()} validators to go
            </span>
          ) : (
            '-'
          ),
        aside: `SFDP minimum from epoch ${from}`,
        asideTitle:
          check?.likelyCheckAt != null
            ? `Likely checked ~${whenUtc(check.likelyCheckAt)} - our estimate from past removals; the Foundation doesn't publish it`
            : undefined
      });
    }
    for (const a of announcements ?? []) {
      if (releasePosts.has(a.id)) continue;
      if (a.cluster !== cluster) continue;
      // Expired as a notice (the API's rules): history, not listed here.
      if (a.active === false) continue;
      // A restart the cluster has finished is history, halt or not.
      if (a.kind === 'restart') {
        if (a.restart?.finished !== true && (!!halt || postedThisEpoch(a)))
          out.push(post(a, 0));
      } else if (a.kind === 'security') {
        // A vulnerability to patch: right after a restart.
        if (postedSinceLastEpoch(a)) out.push(post(a, 1));
      } else if (
        (a.kind === 'upgrade' || a.kind === 'downgrade') &&
        // Replaced by a later post for the same client.
        !isSuperseded(a, announcements ?? [])
      ) {
        // Its title opens the Versions page (who has moved yet); the
        // post beside it. Testnet has no Versions page: the post.
        // A test run (everyone switching lines as an exercise) is still
        // something to do, but last.
        const rank = a.urgent && !a.testRun ? 1 : a.testRun ? 5 : 4;
        if (postedSinceLastEpoch(a))
          out.push(
            isTestnet
              ? post(a, rank)
              : {
                  ...post(a, rank),
                  to: '/client-versions',
                  external: false,
                  post: a.url
                }
          );
      }
    }
    // Feature gates queued for the next boundary or activated this epoch.
    for (const f of features ?? []) {
      const s = f.clusters[cluster];
      const queued = s?.status === 'queued';
      const activated = s?.status === 'active' && s.epoch === epoch;
      if (!queued && !activated) continue;
      out.push({
        key: `gate-${f.id}`,
        priority: 2,
        // The epoch in the title: a queued gate takes effect as the next
        // epoch starts.
        title: queued
          ? `Feature gate activating in epoch ${(epoch + 1).toLocaleString()}`
          : `Feature gate activated in epoch ${epoch.toLocaleString()}`,
        to: `/feature/${f.id}`,
        at: null,
        detail: featureName(f)
      });
    }
    // Governance votes open now.
    for (const p of proposals ?? []) {
      if (p.phase !== 'voting') continue;
      out.push({
        key: `gov-${p.address}`,
        priority: 3,
        title: 'Governance vote open',
        to: `/governance/${p.address}`,
        at: null,
        detail: `${proposalName(p)}${p.endEpoch != null ? ` · closes epoch ${p.endEpoch.toLocaleString()}` : ''}`
      });
    }
    return out.sort(
      (a, b) => a.priority - b.priority || (b.at ?? 0) - (a.at ?? 0)
    );
  }, [
    minimums,
    latestVersions,
    announcements,
    cluster,
    epoch,
    features,
    proposals,
    halt,
    isTestnet,
    epochStartedAt,
    epochSecs
  ]);

  if (!items.length) return null;
  return (
    <div className="mb-3">
      <SectionCard
        title="Announcements"
        icon="volume-2"
        info="What matters now, most pressing first: a restart, an urgent upgrade, a feature gate activating, a governance vote, a client release. A release shows its adoption - the share of all stake on that version or later, and the validators not yet on it - and when the SFDP requires it. Every post is on Cluster Status."
      >
        <ul className="list-unstyled mb-0 d-flex flex-column gap-2 fs-9">
          {items.slice(0, SHOWN).map(it => (
            <li key={it.key}>
              <div className="d-flex align-items-baseline gap-2">
                {it.external ? (
                  <a
                    href={it.to}
                    target="_blank"
                    rel="noreferrer"
                    className="fw-semibold"
                  >
                    {it.title}
                  </a>
                ) : (
                  <Link to={it.to} className="fw-semibold">
                    {it.title}
                  </Link>
                )}
                {it.urgent && <Badge bg="danger">Urgent</Badge>}
                {it.post && (
                  <a
                    href={it.post}
                    target="_blank"
                    rel="noreferrer"
                    className="fs-10 text-body-tertiary text-nowrap"
                  >
                    post ↗
                  </a>
                )}
                {it.at != null && (
                  <span className="text-body-tertiary fs-10 ms-auto text-nowrap">
                    {postedWhen(it.at)}
                  </span>
                )}
              </div>
              {(it.detail || it.aside) && (
                <div className="d-flex align-items-baseline column-gap-3 flex-wrap text-body-tertiary fs-10">
                  {it.detail}
                  {it.aside && (
                    <span className="ms-auto text-nowrap" title={it.asideTitle}>
                      {it.aside}
                    </span>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </SectionCard>
    </div>
  );
};

export default HomeAnnouncements;
