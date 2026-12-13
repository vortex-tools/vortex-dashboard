import { faSearch } from '@fortawesome/free-solid-svg-icons';
import FaIcon from 'components/base/FaIcon';
import { InputHTMLAttributes } from 'react';

/**
 * A search input that filters as you type. Enter just leaves the field
 * (there is nothing to submit; a form submit would reload the page).
 */
const SearchBox = ({
  placeholder = 'Search',
  className,
  ...input
}: InputHTMLAttributes<HTMLInputElement>) => (
  <div className={['search-field', className].filter(Boolean).join(' ')}>
    {/* The icon sits on the input, not the outer box: in a .row the box
        gets the gutter as padding, which moved the input but not the icon
        (it ended up 6px from the input's edge, far from the text). */}
    <div className="search-field-box">
      <FaIcon icon={faSearch} className="search-field-icon" />
      <input
        type="search"
        className="form-control form-control-sm"
        placeholder={placeholder}
        onKeyDown={e => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
        {...input}
      />
    </div>
  </div>
);

export default SearchBox;
