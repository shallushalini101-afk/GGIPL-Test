"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

type Column<T> = {
  key: string;
  header: ReactNode;
  render: (row: T, index: number) => ReactNode;
  className?: string;
  label?: string;
  sortable?: boolean;
  sortBy?: (row: T) => string | number | null | undefined;
};

type DataTableProps<T> = {
  columns: Column<T>[];
  data: T[];
  pageSize?: number;
  paginate?: boolean;
  stackOnSmall?: boolean;
};

export function DataTable<T>({ columns, data, pageSize = 25, paginate = true, stackOnSmall = false }: DataTableProps<T>) {
  const [internalPageSize, setInternalPageSize] = useState(pageSize);
  const [page, setPage] = useState(1);
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");

  useEffect(() => {
    setInternalPageSize(pageSize);
  }, [pageSize]);

  const sortedData = useMemo(() => {
    if (!sortKey) return data;
    const col = columns.find(c => c.key === sortKey);
    if (!col || !col.sortable) return data;

    return [...data].sort((a, b) => {
      const valA = col.sortBy ? col.sortBy(a) : (a as any)[sortKey];
      const valB = col.sortBy ? col.sortBy(b) : (b as any)[sortKey];

      if (valA === valB) return 0;
      if (valA == null) return 1;
      if (valB == null) return -1;

      const factor = sortOrder === "asc" ? 1 : -1;
      if (typeof valA === "string" && typeof valB === "string") {
        return valA.localeCompare(valB) * factor;
      }
      return ((valA as any) - (valB as any)) * factor;
    });
  }, [data, sortKey, sortOrder, columns]);

  const totalPages = Math.max(1, Math.ceil(sortedData.length / internalPageSize));

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
    if (page < 1) {
      setPage(1);
    }
  }, [page, totalPages]);

  const paged = useMemo(() => {
    if (!paginate) return sortedData;
    const start = (page - 1) * internalPageSize;
    return sortedData.slice(start, start + internalPageSize);
  }, [sortedData, page, internalPageSize, paginate]);

  const pageNumbers = useMemo(() => {
    if (!paginate) return [];
    const maxButtons = 5;
    let start = Math.max(1, page - Math.floor(maxButtons / 2));
    let end = Math.min(totalPages, start + maxButtons - 1);
    if (end - start + 1 < maxButtons) {
      start = Math.max(1, end - maxButtons + 1);
    }
    const nums: number[] = [];
    for (let i = start; i <= end; i += 1) nums.push(i);
    return nums;
  }, [page, totalPages, paginate]);

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortKey(key);
      setSortOrder("asc");
    }
  };

  return (
    <div className={`space-y-2 ${stackOnSmall ? "table-stack" : ""}`}>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`${col.className || ""} ${col.sortable ? "cursor-pointer select-none hover:bg-black/5 transition-colors" : ""}`}
                  onClick={() => col.sortable && toggleSort(col.key)}
                >
                  <div className="flex items-center gap-1">
                    {col.header}
                    {col.sortable && (
                      <span className="text-xs opacity-50">
                        {sortKey === col.key ? (sortOrder === "asc" ? "↑" : "↓") : "⇅"}
                      </span>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {paged.map((row, idx) => (
              <tr key={idx}>
                {columns.map((col) => {
                  const label = col.label ?? (typeof col.header === "string" ? col.header : "");
                  // Ensure align-middle is present, but don't duplicate if already in classname
                  const className = col.className?.includes("align-") ? col.className : `${col.className || ""} align-middle`;
                  return (
                    <td key={col.key} className={className} data-label={label}>
                      {col.render(row, idx)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {paginate && (
        <div className="table-pagination">
          <div className="flex items-center gap-2 text-sm text-textMuted mr-auto">
            <span>Rows per page:</span>
            <select
              className="pagination-select"
              value={internalPageSize}
              onChange={(e) => {
                setInternalPageSize(Number(e.target.value));
                setPage(1);
              }}
            >
              {[10, 25, 50, 100].map(num => (
                <option key={num} value={num}>{num}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button
              className="page-btn"
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              aria-label="Previous Page"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            {pageNumbers.map((n) => (
              <button
                key={n}
                className={`page-btn ${n === page ? "page-btn-active" : ""}`}
                type="button"
                onClick={() => setPage(n)}
              >
                {n}
              </button>
            ))}
            <button
              className="page-btn"
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              aria-label="Next Page"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
