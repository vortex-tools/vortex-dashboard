import BackLink from 'components/common/BackLink';
import StakeLookup from 'components/stake/StakeLookup';
import { ReactNode } from 'react';

/**
 * The Stake explorer pages' header, laid out as a validator page's
 * (ValidatorPageHeader): the title (and its badge) with the subtitle
 * beside it, then - at the right on desktop, under it full width on a
 * phone - "← Stake Explorer" and the lookup, side by side.
 */
const StakeHeader = ({
  title,
  subtitle,
  extra
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  /** A control under the title (the authority page's role switch). */
  extra?: ReactNode;
}) => (
  <div className="page-header validator-title d-flex flex-wrap align-items-center justify-content-between gap-2">
    <div className="d-flex flex-wrap align-items-center column-gap-3 row-gap-1 min-w-0">
      <h1 className="h3 mb-0 d-flex align-items-center gap-2 min-w-0">
        {title}
      </h1>
      {subtitle && <p className="text-body-tertiary lh-sm mb-0">{subtitle}</p>}
      {extra}
    </div>
    <div
      className="d-flex align-items-stretch gap-2"
      style={{ width: '30rem', maxWidth: '100%' }}
    >
      <BackLink to="/stake" label="Stake Explorer" stretch />
      <div className="flex-grow-1 min-w-0">
        <StakeLookup compact />
      </div>
    </div>
  </div>
);

export default StakeHeader;
