import type { SfdpProgram } from 'providers/vortex-schemas';

/**
 * Solana Foundation Delegation Program helpers, shared by the validators
 * table and the validator page so both agree on who counts as "in SFDP".
 */

// States that mean "in the program". Rejected / Retired / no record are not
// SFDP validators: their SFDP version verdicts don't apply and aren't shown.
const SFDP_ACTIVE_STATES = new Set(['Approved', 'Pending', 'TestnetOnboarded']);

export const isSfdpState = (state: string | null | undefined): boolean =>
  !!state && SFDP_ACTIVE_STATES.has(state);

/** True for the SFDP version check ids (sfdp_version_mainnet / _testnet). */
export const isSfdpCheck = (id: string): boolean => id.startsWith('sfdp_');

/**
 * Where an SFDP validator's delegation stands against the program's rule.
 *
 * The program delegates in two layers: a flat residual to every validator
 * meeting the baseline criteria, plus a matching layer (for a 5-epoch skip
 * rate within 5 points of the cluster average) proportional to stake from
 * outside the program, capped. The Foundation publishes it in words only;
 * the api-server fits it to the live delegations (SfdpProgram):
 *   expected = min(cap, baseline + matchRate * externalStake)
 * and serves the shortfall below it - 0 while the delegation is in its
 * rebalance transition, and 0 (expected 0) when a criterion it can measure
 * fails (stake limit, commission, version).
 *
 *   uncapped   - at the rule (within the fit's noise), below the cap: more
 *                outside stake earns more matching
 *   capped     - at the rule, and the rule is at its cap
 *   transition - a rebalance under way: SFDP's activating + deactivating
 *                stake is over 5% of its effective (adding or removing;
 *                the notice says which)
 *   withheld   - clearly below the rule, settled and eligible: matching
 *                layer withheld (skip rate) - or a criterion the API can't
 *                measure (vote credits, MEV commission, concentration...)
 *   pulled     - eligible but no delegation: the residual is gone too, so
 *                an unmeasured baseline criterion is failing
 *   ineligible - fails a measurable criterion; no delegation is due
 *   retiring   - leaving the program: graduated (outside stake over the
 *                line) or retired under the 2026 rules
 *   out        - not delegated now (approved, no SFDP stake): with the
 *                published exit rules that fit (term, graduation), or
 *                none - a fit, never a verdict: SFDP re-delegates to
 *                validators it dropped. One that fails a criterion stays
 *                ineligible, with the fits as context
 * Only Approved validators get a delegation, so only they get a status.
 */
export type SfdpMatchKind =
  | 'uncapped'
  | 'capped'
  | 'transition'
  | 'retiring'
  | 'out'
  | 'withheld'
  | 'pulled'
  | 'ineligible';

export interface SfdpMatch {
  kind: SfdpMatchKind;
  /** A transition's direction, from its activating / deactivating stake
   *  (when known): adding, removing, or both. */
  change?: 'adding' | 'removing' | 'rebalancing';
  /** Retiring: why - 'graduated' (outside stake over the line) or
   *  'newRules' (the 2026 rules: its whole delegation leaving). */
  retiring?: string;
  /** Not delegated now (out, or ineligible): the exit rules that fit
   *  ('graduation', 'term'), [] for none. */
  exitFits?: string[];
  effective: number;
  externalStake: number;
  /** min(cap, baseline + matchRate * externalStake); 0 if ineligible;
   *  null without a rule. */
  expected: number | null;
  /** expected - effective, >= 0 (as served). */
  shortfall: number;
}

/**
 * A shortfall worth flagging: clearly outside the fit's own noise (10x its
 * median residual), and at least 1,000 SOL.
 */
const isClearShortfall = (
  shortfall: number,
  program: SfdpProgram | null | undefined
) =>
  shortfall >= Math.max(10 * (program?.fitResidualP50 ?? 0), 1_000_000_000_000);

export const sfdpMatch = (
  state: string | null | undefined,
  stake: {
    effective: number | null | undefined;
    externalStake: number | null | undefined;
    shortfall: number | null | undefined;
    inTransition?: boolean | null;
    eligible?: boolean | null;
    activating?: number | null;
    deactivating?: number | null;
    retiring?: string | null;
    exitFits?: string[] | null;
  },
  program: SfdpProgram | null | undefined
): SfdpMatch | null => {
  const { effective, externalStake } = stake;
  if (state !== 'Approved' || effective == null || externalStake == null)
    return null;
  const expected = program
    ? Math.min(
        program.cap,
        program.baseline + program.matchRate * externalStake
      )
    : null;
  const shortfall = stake.shortfall ?? 0;
  const base = { effective, externalStake, expected, shortfall };
  // Leaving the program (graduated, or the 2026 rules): its own status,
  // before anything its stake moving would suggest.
  if (stake.retiring)
    return {
      ...base,
      kind: 'retiring',
      retiring: stake.retiring,
      shortfall: 0
    };
  const exitFits = stake.exitFits ?? undefined;
  if (stake.eligible === false)
    return {
      ...base,
      kind: 'ineligible',
      expected: 0,
      shortfall: 0,
      exitFits
    };
  // Not delegated now, with what fits (the API says it once SFDP's stake
  // is gone): not 'pulled', and not final either.
  if (exitFits) return { ...base, kind: 'out', exitFits, shortfall: 0 };
  if (stake.inTransition) {
    const a = stake.activating ?? 0;
    const d = stake.deactivating ?? 0;
    const change =
      a > 0 && d > 0
        ? 'rebalancing'
        : a > 0
          ? 'adding'
          : d > 0
            ? 'removing'
            : undefined;
    return { ...base, kind: 'transition', change };
  }
  // Below a hundredth of the residual = nothing delegated.
  if (program && effective < program.baseline / 100)
    return { ...base, kind: 'pulled' };
  if (isClearShortfall(shortfall, program))
    return { ...base, kind: 'withheld' };
  return {
    ...base,
    kind: program && expected === program.cap ? 'capped' : 'uncapped'
  };
};

/** The exit rules that fit, worded as a fit: 'fits: term ended',
 *  'fits: graduation', or 'no published rule fits'. */
export const exitFitsText = (fits: string[]) =>
  fits.length
    ? `fits: ${fits.map(f => (f === 'term' ? 'term ended' : f)).join(', ')}`
    : 'no published rule fits';
