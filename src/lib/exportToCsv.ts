import { Column, Row, Table } from "@tanstack/react-table";
import { toast } from "sonner";
import { UI_ONLY_COLUMN_IDS } from "@/lib/table-export";

type ValueFormatter<T> = (value: any, row: T) => string;

interface ExportOptions<T> {
  currentPageOnly?: boolean;
  /**
   * Export every row in the order the table shows them (the column sort the user picked).
   * For tables that hold their whole list in the browser; without it the rows come out
   * in the order they were loaded.
   */
  inShownOrder?: boolean;
  /**
   * Export these records instead of the table's own rows, with the table's columns and
   * formats. For a table that is given one page of a list the browser holds in full.
   */
  data?: T[];
  formatters?: Record<string, ValueFormatter<T>>;
}

// UI-only columns that never belong in an export.
const SKIPPED_COLUMN_IDS = UI_ONLY_COLUMN_IDS;

const defaultFormat = (value: any): string => {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (value === null || value === undefined) return "";
  // Convert to string and replace non‑breaking spaces with regular spaces
  return String(value).replace(/ /g, ' ');
};

const escapeCell = (value: unknown): string =>
  `"${String(value ?? "").replace(/"/g, '""')}"`;

// Column headers are usually render functions like
// ({ column }) => <DataGridColumnHeader title="Fab ID" column={column} />,
// so call them and read the title off the returned element. Returns "" when
// the header has no readable title (e.g. a select-all checkbox).
const extractHeaderTitle = <T,>(column: Column<T, unknown>, table: Table<T>): string => {
  const header = column.columnDef.header;
  if (typeof header === "string") return header;
  if (typeof header === "function") {
    try {
      const element: any = (header as any)({ column, table, header: undefined });
      if (typeof element === "string" && element) return element;
      if (typeof element?.props?.title === "string" && element.props.title) return element.props.title;
      if (typeof element?.props?.children === "string" && element.props.children) return element.props.children;
    } catch {
      // Header needs real render context; fall back to the column id.
    }
  }
  return "";
};

/**
 * The columns an export carries, in table order: every visible column with a heading,
 * without the UI-only ones. Used to ask the server for the same columns ("All pages").
 */
export function exportColumnsOf<T>(table: Table<T>): { id: string; header: string }[] {
  return table
    .getAllLeafColumns()
    .filter((col) => col.getIsVisible() && !SKIPPED_COLUMN_IDS.has(col.id))
    .map((col) => ({ id: col.id, header: extractHeaderTitle(col, table) }))
    .filter((col) => col.header !== "");
}

// Expandable tables (e.g. shop status plans under a fab) keep children in subRows.
const flattenRows = <T,>(rows: Row<T>[]): Row<T>[] =>
  rows.flatMap((row) => [row, ...flattenRows(row.subRows ?? [])]);

export function downloadCSV(headers: string[], rows: unknown[][], filename: string) {
  // ─── Add UTF‑8 BOM to fix Excel encoding ──────────────────────────────
  const BOM = "\uFEFF";
  const csvContent =
    BOM + [headers.map(escapeCell).join(","), ...rows.map((row) => row.map(escapeCell).join(","))].join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // Revoking synchronously can cancel the download in Safari/Firefox.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The rows an export writes: the page on screen, or every row that passes the filters. */
export function exportRowsOf<T>(
  table: Pick<Table<T>, "getRowModel" | "getFilteredRowModel" | "getPrePaginationRowModel">,
  { currentPageOnly = false, inShownOrder = false }: Pick<ExportOptions<T>, "currentPageOnly" | "inShownOrder"> = {},
): Row<T>[] {
  // Rows opened on screen are in the row model next to their parent: flattenRows adds them, so start from the parents.
  if (currentPageOnly) return flattenRows(table.getRowModel().rows.filter((row) => !row.depth));
  // Before paging the rows are filtered and sorted; the filtered model alone is not sorted.
  return flattenRows((inShownOrder ? table.getPrePaginationRowModel() : table.getFilteredRowModel()).rows);
}

type TableRecord = Record<string, any>;

/** One exported record: the row's data and how to read a column's value from it. */
interface ExportRecord<T> {
  original: T;
  valueOf: (column: Column<T, unknown>) => unknown;
}

function exportRecordsOf<T>(table: Table<T>, options?: ExportOptions<T>): ExportRecord<T>[] {
  if (options?.data) {
    return options.data.map((original, index) => ({
      original,
      valueOf: (column) => column.accessorFn?.(original, index),
    }));
  }
  return exportRowsOf(table, options).map((row) => ({
    original: row.original,
    valueOf: (column) => row.getValue(column.id),
  }));
}

/** The CSV a table exports: headings and one line of cells per row; null when there is nothing to export. */
export function tableCsv<T extends TableRecord>(
  table: Table<T>,
  options?: ExportOptions<T>
): { headers: string[]; rows: string[][] } | null {
  const { formatters = {} } = options || {};

  const rows = exportRecordsOf(table, options);

  if (!rows || rows.length === 0) return null;

  const visibleColumns = table
    .getAllLeafColumns()
    .filter((col) => col.getIsVisible() && !SKIPPED_COLUMN_IDS.has(col.id));

  const titles = visibleColumns.map((col) => extractHeaderTitle(col, table));

  const failedColumns = new Set<string>();
  const csvRows = rows.map((row) =>
    visibleColumns.map((col) => {
      let raw: unknown;
      try {
        raw = row.valueOf(col);
        const metaFormat = col.columnDef.meta?.format as ValueFormatter<T> | undefined;
        if (metaFormat) return metaFormat(raw, row.original);
        if (formatters[col.id]) return formatters[col.id](raw, row.original);
        return defaultFormat(raw);
      } catch (error) {
        // One bad value must not abort the whole export; keep the raw value.
        if (!failedColumns.has(col.id)) console.warn(`CSV export: formatter for "${col.id}" failed`, error);
        failedColumns.add(col.id);
        return defaultFormat(raw);
      }
    })
  );

  // Drop untitled columns that export nothing (checkbox columns with other ids).
  const keep = visibleColumns.map((_, i) => titles[i] !== "" || csvRows.some((cells) => cells[i] !== ""));
  const headers = visibleColumns.map((col, i) => titles[i] || col.id.toUpperCase()).filter((_, i) => keep[i]);

  return { headers, rows: csvRows.map((cells) => cells.filter((_, i) => keep[i])) };
}

export function exportTableToCSV<T extends TableRecord>(
  table: Table<T>,
  filename: string,
  options?: ExportOptions<T>
) {
  const csv = tableCsv(table, options);
  if (!csv) {
    toast.warning("No data to export");
    return;
  }
  downloadCSV(csv.headers, csv.rows, filename);
}
