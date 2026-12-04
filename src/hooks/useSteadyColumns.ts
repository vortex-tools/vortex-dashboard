import { RefObject, useEffect, useLayoutEffect, useRef } from 'react';

/**
 * Steady column widths for a table that pages, filters or changes epoch:
 * each column keeps the widest width it has had (a header cell's
 * min-width), so the next page's shorter numbers don't pull the columns
 * in and the layout doesn't jump. Widths start over when the columns
 * change (their headers) or the window is resized.
 *
 * `ref` is the table or an element around it (the first table inside is
 * used); its header's last row holds the leaf columns.
 */
const useSteadyColumns = (ref: RefObject<HTMLElement | null>) => {
  const widths = useRef<number[]>([]);
  const signature = useRef('');

  useEffect(() => {
    const reset = () => {
      widths.current = [];
      const table = tableOf(ref.current);
      table
        ?.querySelectorAll<HTMLTableCellElement>('thead tr:last-child th')
        .forEach(th => (th.style.minWidth = ''));
    };
    window.addEventListener('resize', reset);
    return () => window.removeEventListener('resize', reset);
  }, [ref]);

  // After every render: measure, keep the widest, pin it.
  useLayoutEffect(() => {
    const table = tableOf(ref.current);
    if (!table) return;
    const ths = [
      ...table.querySelectorAll<HTMLTableCellElement>('thead tr:last-child th')
    ];
    const sig = ths.map(th => th.textContent ?? '').join('|');
    if (sig !== signature.current) {
      signature.current = sig;
      widths.current = [];
      ths.forEach(th => (th.style.minWidth = ''));
    }
    ths.forEach((th, i) => {
      const w = th.getBoundingClientRect().width;
      if (w > (widths.current[i] ?? 0)) widths.current[i] = w;
      const px = `${Math.ceil(widths.current[i])}px`;
      if (th.style.minWidth !== px) th.style.minWidth = px;
    });
  });
};

const tableOf = (el: HTMLElement | null) =>
  !el ? null : el instanceof HTMLTableElement ? el : el.querySelector('table');

export default useSteadyColumns;
