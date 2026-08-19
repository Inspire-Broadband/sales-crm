"use client";

import {
  columnFilteringFeature,
  createColumnHelper,
  createFilteredRowModel,
  createSortedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { cn } from "./cn";
import { SearchIcon } from "./icons";

/**
 * The app's one table (Task 13). Every list page built in Tasks 6-11
 * hand-wrote its own `<table className="w-full min-w-[900px] ...">` with a
 * slightly different header colour, padding and hover rule; all of them now
 * render through here, so they are identical by construction and gain
 * click-to-sort headers plus a client-side "filter these rows" box.
 *
 * ## Why the row shape is `ReactNode[]` rather than a typed record
 *
 * The list pages are Server Components: they hold the Prisma rows, the
 * `UserContext`, and the permission checks that decide whether a Delete
 * button is even rendered. `@tanstack/react-table` needs a Client
 * Component, and a column definition's `cell` renderer is a *function* —
 * which cannot cross the server/client boundary.
 *
 * So the split is: the server renders each cell (badges, links, bound
 * `<form>` delete buttons — all legal to pass across the boundary as
 * `ReactNode` props) and hands over a flat `sortValues` array of primitives
 * for the table to actually sort and filter on. The client half owns
 * interaction; the server half keeps owning data access and authorization.
 * That also means no page had to be converted into a Client Component, and
 * no query result had to be reshaped into something serialisable.
 *
 * `sortValues[i]` is what column `i` sorts by (a number for money/counts, a
 * `YYYY-MM-DD` string for dates so lexical order equals chronological
 * order); `searchText` is what the filter box matches against.
 */
const features = tableFeatures({
  columnFilteringFeature,
  globalFilteringFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  filterFns: { includesString: filterFn_includesString },
  sortFns: { alphanumeric: sortFn_alphanumeric },
});

export type DataTableAlign = "left" | "right" | "center";

export interface DataTableColumn {
  /** Stable id, also used as the column's React key. */
  id: string;
  header: ReactNode;
  align?: DataTableAlign;
  /** Defaults to `true`; set `false` for an actions column. */
  sortable?: boolean;
  headerClassName?: string;
  cellClassName?: string;
}

export interface DataTableRow {
  id: string;
  /** One entry per column, same order as `columns`. */
  cells: ReactNode[];
  /** One entry per column — the primitive the column sorts by. */
  sortValues?: Array<string | number | null | undefined>;
  /** Free text the filter box matches against. Falls back to `sortValues`. */
  searchText?: string;
  /** Extra classes for this row (e.g. an "unassigned" italic summary row). */
  className?: string;
}

export interface DataTableProps {
  columns: DataTableColumn[];
  rows: DataTableRow[];
  /** Shown instead of the table when `rows` is empty. */
  emptyMessage: ReactNode;
  /** Shown when the filter box empties the table out. */
  noMatchMessage?: ReactNode;
  /** Renders the filter box when set. */
  filterPlaceholder?: string;
  /** Horizontal-scroll floor, e.g. `"900px"`. */
  minWidth?: string;
  /** Column id to sort by on first render. */
  initialSort?: { id: string; desc?: boolean };
  className?: string;
}

const ALIGN_CLASSES: Record<DataTableAlign, string> = {
  left: "text-left",
  right: "text-right",
  center: "text-center",
};

interface TableRowDatum extends DataTableRow {
  __search: string;
}

const columnHelper = createColumnHelper<typeof features, TableRowDatum>();

export function DataTable({
  columns,
  rows,
  emptyMessage,
  noMatchMessage = "এই filter-এ কোনো row মেলেনি",
  filterPlaceholder,
  minWidth,
  initialSort,
  className,
}: DataTableProps) {
  const [globalFilter, setGlobalFilter] = useState("");

  const data = useMemo<TableRowDatum[]>(
    () =>
      rows.map((row) => ({
        ...row,
        __search: (row.searchText ?? (row.sortValues ?? []).join(" ")).toLowerCase(),
      })),
    [rows],
  );

  const columnDefs = useMemo(
    () =>
      columns.map((column, index) =>
        columnHelper.accessor((row): unknown => row.sortValues?.[index] ?? "", {
          id: column.id,
          enableSorting: column.sortable !== false,
          sortFn: "alphanumeric",
          cell: ({ row }) => row.original.cells[index],
        }),
      ),
    [columns],
  );

  const table = useTable({
    features,
    data,
    columns: columnDefs,
    initialState: initialSort
      ? { sorting: [{ id: initialSort.id, desc: initialSort.desc ?? false }] }
      : undefined,
    state: { globalFilter },
    onGlobalFilterChange: setGlobalFilter,
    globalFilterFn: (row, _columnId, filterValue) =>
      row.original.__search.includes(String(filterValue).toLowerCase()),
  });

  const visibleRows = table.getRowModel().rows;
  const headers = table.getHeaderGroups()[0]?.headers ?? [];

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {filterPlaceholder ? (
        <div className="relative max-w-xs">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={globalFilter}
            onChange={(event) => setGlobalFilter(event.target.value)}
            placeholder={filterPlaceholder}
            aria-label={filterPlaceholder}
            className="w-full rounded-lg border border-line bg-card py-1.5 pl-9 pr-3 text-sm text-ink placeholder:text-muted focus:border-signal"
          />
        </div>
      ) : null}

      <div className="overflow-x-auto rounded border border-line bg-card">
        {rows.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-muted">{emptyMessage}</p>
        ) : visibleRows.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-muted">{noMatchMessage}</p>
        ) : (
          <table className="w-full text-left text-sm" style={minWidth ? { minWidth } : undefined}>
            <thead>
              <tr className="border-b border-line bg-[#F7F5EE]">
                {headers.map((header, index) => {
                  const column = columns[index];
                  const sortable = column.sortable !== false;
                  const direction = header.column.getIsSorted();
                  return (
                    <th
                      key={column.id}
                      scope="col"
                      aria-sort={
                        !sortable || !direction
                          ? undefined
                          : direction === "desc"
                            ? "descending"
                            : "ascending"
                      }
                      className={cn(
                        "px-3.5 py-3 text-xs font-semibold uppercase tracking-[0.03em] text-muted",
                        ALIGN_CLASSES[column.align ?? "left"],
                        column.headerClassName,
                      )}
                    >
                      {sortable ? (
                        <button
                          type="button"
                          onClick={() => header.column.toggleSorting()}
                          className={cn(
                            "inline-flex cursor-pointer items-center gap-1 uppercase tracking-[0.03em] transition-colors hover:text-ink",
                            direction && "text-ink",
                          )}
                        >
                          {column.header}
                          <SortArrow direction={direction} />
                        </button>
                      ) : (
                        column.header
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => (
                <tr
                  key={row.id}
                  className={cn(
                    "border-b border-line transition-colors last:border-0 hover:bg-[#FBFAF5]",
                    row.original.className,
                  )}
                >
                  {row.getAllCells().map((cell, index) => (
                    <td
                      key={columns[index].id}
                      className={cn(
                        "px-3.5 py-3 align-middle",
                        ALIGN_CLASSES[columns[index].align ?? "left"],
                        columns[index].cellClassName,
                      )}
                    >
                      <table.FlexRender cell={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function SortArrow({ direction }: { direction: false | "asc" | "desc" }) {
  return (
    <span
      aria-hidden="true"
      className={cn("text-[9px] leading-none", direction ? "text-signal" : "text-line")}
    >
      {direction === "desc" ? "▼" : direction === "asc" ? "▲" : "⇅"}
    </span>
  );
}
