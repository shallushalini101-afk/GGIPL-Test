"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Pagination } from "./Pagination";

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

  const paged = useMemo(() => {
    if (!paginate) return sortedData;
    const start = (page - 1) * internalPageSize;
    return sortedData.slice(start, start + internalPageSize);
  }, [sortedData, page, internalPageSize, paginate]);

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortKey(key);
      setSortOrder("asc");
    }
  };

  return (
    <div className={`space-y-0 ${stackOnSmall ? "table-stack" : ""}`}>
      <div className="table-responsive">
        <table className="table">
          <thead>
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`${col.className || ""} ${col.sortable ? "cursor-pointer select-none hover:bg-black/5 transition-colors" : ""}`}
                  onClick={() => col.sortable && toggleSort(col.key)}
                >
                  <div className={`flex items-center gap-1 ${col.className?.includes("text-center") ? "justify-center" : ""} ${col.className?.includes("text-right") ? "justify-end" : ""}`}>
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
            {paged.map((row, idxInPage) => {
              const globalIdx = paginate ? (page - 1) * internalPageSize + (idxInPage + 1) : idxInPage + 1;
              return (
                <tr key={idxInPage}>
                  {columns.map((col) => {
                    const label = col.label ?? (typeof col.header === "string" ? col.header : "");
                    return (
                      <td key={col.key} className={col.className || ""} data-label={label}>
                        {col.render(row, globalIdx)}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {paginate && (
        <Pagination
          currentPage={page}
          totalRecords={data.length}
          pageSize={internalPageSize}
          onPageChange={setPage}
          onPageSizeChange={(newSize) => {
            setInternalPageSize(newSize);
            setPage(1);
          }}
        />
      )}
    </div>
  );
}
