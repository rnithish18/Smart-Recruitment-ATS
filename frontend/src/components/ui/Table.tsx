import React from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';

export interface TableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right';
  sortable?: boolean;
  render: (row: T) => React.ReactNode;
}

export interface TableProps<T> {
  columns: TableColumn<T>[];
  data: T[];
  rowKey: (row: T) => string;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  onSort?: (key: string) => void;
  onRowClick?: (row: T) => void;
  ariaLabel?: string;
}

export function Table<T>({
  columns,
  data,
  rowKey,
  sortBy,
  sortDir,
  onSort,
  onRowClick,
  ariaLabel = 'Data table',
}: TableProps<T>) {
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={ariaLabel}
      className="w-full overflow-x-auto rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
      style={{ boxShadow: 'var(--shadow-card)' }}
    >
      <table className="w-full border-collapse text-left text-[14px]">
        <thead className="sticky top-0 z-10 bg-[var(--color-sunken)]">
          <tr className="border-b border-[var(--color-border)]">
            {columns.map((col) => {
              const isSorted = sortBy === col.key;
              return (
                <th
                  key={col.key}
                  scope="col"
                  className={`h-[44px] px-4 text-[12px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)] ${
                    col.align === 'right' ? 'text-right' : 'text-left'
                  }`}
                >
                  {col.sortable && onSort ? (
                    <button
                      type="button"
                      onClick={() => onSort(col.key)}
                      className={`inline-flex items-center gap-1 cursor-pointer hover:text-[var(--color-text)] ${
                        col.align === 'right' ? 'flex-row-reverse' : ''
                      }`}
                    >
                      <span>{col.header}</span>
                      {isSorted &&
                        (sortDir === 'asc' ? (
                          <ArrowUp className="h-3.5 w-3.5" />
                        ) : (
                          <ArrowDown className="h-3.5 w-3.5" />
                        ))}
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr
              key={rowKey(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={`h-[44px] border-b border-[var(--color-border)] last:border-b-0 ${
                onRowClick ? 'cursor-pointer hover:bg-[var(--color-canvas)]' : ''
              }`}
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`px-4 py-2 text-[var(--color-text)] ${
                    col.align === 'right' ? 'text-right tabular-nums' : 'text-left'
                  }`}
                >
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
