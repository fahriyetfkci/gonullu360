import { useLayoutEffect, useRef } from 'react';

/** Telefonda her satırı karta dönen tablo. Sütun başlıkları kart içinde etiket olur; düzeni shell.css'tedir. */
export default function DataTable({ className = 'ws-table', tableClassName, children }) {
  const table = useRef(null);
  useLayoutEffect(() => {
    const labels = [...table.current.querySelectorAll('thead th')].map(th => th.querySelector('[hidden]') ? '' : th.textContent.replace(/[↕↑↓]/g, '').trim());
    table.current.querySelectorAll('tbody tr').forEach(row => [...row.cells].forEach((cell, index) => {
      if (cell.colSpan === 1 && labels[index]) cell.dataset.label = labels[index];
    }));
  });
  return <div className={`${className} data-table`}><table ref={table} className={tableClassName}>{children}</table></div>;
}
