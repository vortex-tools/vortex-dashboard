import useSteadyColumns from 'hooks/useSteadyColumns';
import { useRef } from 'react';
import { Table, TableProps } from 'react-bootstrap';

/** A react-bootstrap Table whose columns keep their widest width across
 *  pages, sorts and epochs (useSteadyColumns): for hand-built paged
 *  tables (AdvanceTable does it itself). */
const SteadyTable = (props: TableProps) => {
  const ref = useRef<HTMLTableElement>(null);
  useSteadyColumns(ref);
  return <Table ref={ref} {...props} />;
};

export default SteadyTable;
