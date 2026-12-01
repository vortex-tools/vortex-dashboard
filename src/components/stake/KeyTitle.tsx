import FeatherIcon from 'components/base/FeatherIcon';
import { CopyButton } from 'components/common/AddressLine';

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

/** An address as a page's title: a key chip - a key icon, the short
 *  address in monospace and a copy button in a bordered pill - so it
 *  reads as an address, not a name. */
const KeyTitle = ({ address, label }: { address: string; label: string }) => (
  <span
    className="d-inline-flex align-items-center gap-2 border rounded-pill px-3 py-1"
    title={address}
  >
    <FeatherIcon icon="key" size={14} className="text-body-tertiary" />
    <span className="font-monospace fs-7 fw-bold lh-1">{short(address)}</span>
    <CopyButton value={address} label={label} />
  </span>
);

export default KeyTitle;
