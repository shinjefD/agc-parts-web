import { GlassSelect } from "./GlassSelect";

export interface PaginationProps {
  page: number;
  pageCount: number;
  total: number;
  shown: number;
  pageSize?: number;
  pageSizeOptions?: number[];
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  itemLabel?: string;
  className?: string;
}

type PageItem = number | "ellipsis-start" | "ellipsis-end";

function buildPageItems(page: number, pageCount: number): PageItem[] {
  if (pageCount <= 7) {
    return Array.from({ length: pageCount }, (_, index) => index + 1);
  }
  const items: PageItem[] = [1];
  if (page > 4) items.push("ellipsis-start");
  const start = Math.max(2, page - 1);
  const end = Math.min(pageCount - 1, page + 1);
  for (let current = start; current <= end; current += 1) {
    items.push(current);
  }
  if (page < pageCount - 3) items.push("ellipsis-end");
  items.push(pageCount);
  return items;
}

export function Pagination({
  page,
  pageCount,
  total,
  shown,
  pageSize = 30,
  pageSizeOptions = [30, 50],
  onPageChange,
  onPageSizeChange,
  itemLabel = "items",
  className,
}: PaginationProps) {
  const safePageCount = Math.max(1, pageCount);
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = total === 0 ? 0 : Math.min(total, start + shown - 1);
  const pageItems = buildPageItems(page, safePageCount);

  return (
    <div
      className={["pagination", className].filter(Boolean).join(" ")}
      aria-label="Pagination"
    >
      <div className="pagination__info">
        <span>
          Showing {start}-{end} of {total.toLocaleString("en-PH")} {itemLabel}
        </span>
        {onPageSizeChange && (
          <GlassSelect
            className="pagination__size"
            aria-label="Rows per page"
            value={String(pageSize)}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
          >
            {pageSizeOptions.map((option) => (
              <option key={option} value={String(option)}>
                {option} / page
              </option>
            ))}
          </GlassSelect>
        )}
      </div>
      <div className="pagination__pages">
        <button
          type="button"
          className="pagination__btn"
          disabled={page <= 1}
          aria-label="Previous page"
          onClick={() => onPageChange(Math.max(1, page - 1))}
        >
          Prev
        </button>
        {pageItems.map((item) =>
          typeof item === "number" ? (
            <button
              key={item}
              type="button"
              className={[
                "pagination__btn",
                item === page && "pagination__btn--active",
              ]
                .filter(Boolean)
                .join(" ")}
              aria-current={item === page ? "page" : undefined}
              onClick={() => onPageChange(item)}
            >
              {item}
            </button>
          ) : (
            <span key={item} className="pagination__ellipsis" aria-hidden="true">
              ...
            </span>
          ),
        )}
        <button
          type="button"
          className="pagination__btn"
          disabled={page >= safePageCount}
          aria-label="Next page"
          onClick={() => onPageChange(Math.min(safePageCount, page + 1))}
        >
          Next
        </button>
      </div>
    </div>
  );
}
