"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

type PaginationProps = {
    currentPage: number;
    totalRecords: number;
    pageSize: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (pageSize: number) => void;
};

export function Pagination({
    currentPage,
    totalRecords,
    pageSize,
    onPageChange,
    onPageSizeChange,
}: PaginationProps) {
    const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));

    // Bound current page
    const page = Math.min(Math.max(1, currentPage), totalPages);

    const pageNumbers = (() => {
        const maxButtons = 5;
        let start = Math.max(1, page - Math.floor(maxButtons / 2));
        let end = Math.min(totalPages, start + maxButtons - 1);

        if (end - start + 1 < maxButtons) {
            start = Math.max(1, end - maxButtons + 1);
        }

        const nums: number[] = [];
        for (let i = start; i <= end; i += 1) {
            if (i >= 1) nums.push(i);
        }
        return nums;
    })();

    return (
        <div className="table-pagination">
            <div className="flex items-center gap-4 text-[13px] text-textMuted mr-auto">
                <div className="flex items-center gap-2">
                    <span>Rows per page:</span>
                    <select
                        className="pagination-select"
                        value={pageSize}
                        onChange={(e) => onPageSizeChange(Number(e.target.value))}
                    >
                        {[10, 25, 50, 100].map((num) => (
                            <option key={num} value={num}>
                                {num}
                            </option>
                        ))}
                    </select>
                </div>
                <div className="hidden sm:block">
                    Total: <span className="font-semibold text-textPrimary">{totalRecords}</span> records
                </div>
            </div>

            <div className="flex items-center gap-1.5">
                <div className="text-[13px] text-textMuted mr-2 hidden sm:block">
                    Page <span className="font-semibold text-textPrimary">{page}</span> of {totalPages}
                </div>

                <button
                    className="page-btn"
                    type="button"
                    onClick={() => onPageChange(page - 1)}
                    disabled={page <= 1}
                    aria-label="Previous Page"
                >
                    <ChevronLeft className="h-4 w-4" />
                </button>

                {pageNumbers.map((n) => (
                    <button
                        key={n}
                        className={`page-btn ${n === page ? "page-btn-active" : ""}`}
                        type="button"
                        onClick={() => onPageChange(n)}
                    >
                        {n}
                    </button>
                ))}

                <button
                    className="page-btn"
                    type="button"
                    onClick={() => onPageChange(page + 1)}
                    disabled={page >= totalPages}
                    aria-label="Next Page"
                >
                    <ChevronRight className="h-4 w-4" />
                </button>
            </div>
        </div>
    );
}
