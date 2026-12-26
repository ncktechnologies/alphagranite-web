import { useState } from 'react';
import { Table } from '@tanstack/react-table';
import { ChevronDown, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { downloadAllPagesCsv, type AllPagesExport } from '@/lib/download-export';
import { exportColumnsOf, exportTableToCSV } from '@/lib/exportToCsv';

interface DataGridExportMenuProps<TData extends object> {
  table: Table<TData>;
  /** File name without ".csv". */
  filename: string;
  /**
   * Where "All pages" gets every row matching the current filters and sort. Leave it
   * out for a table that already holds all of its rows: it then shows a single
   * Export CSV button that exports them.
   */
  allPages?: AllPagesExport;
  /**
   * For a table that shows one page of a list the browser already holds in full: every
   * record, in the order shown. "All pages" then exports these, with the table's columns.
   */
  allRows?: TData[];
  /** How many rows match the filters, shown next to "All pages". */
  totalRows?: number;
  /** What `totalRows` counts, when the file has more lines than that (e.g. a FAB and its plans). */
  rowNoun?: string;
  label?: string;
  className?: string;
}

/** Export CSV for a data grid: "Current page" or "All pages". */
function DataGridExportMenu<TData extends object>({
  table,
  filename,
  allPages,
  allRows,
  totalRows,
  rowNoun = 'row',
  label = 'Export CSV',
  className,
}: DataGridExportMenuProps<TData>) {
  const [isExporting, setIsExporting] = useState(false);
  // The CSV helpers read rows by column id, whatever the row type is.
  const rows = table as unknown as Table<Record<string, unknown>>;

  if (!allPages && !allRows) {
    return (
      <Button variant="outline" className={className} onClick={() => exportTableToCSV(rows, filename)}>
        {label}
      </Button>
    );
  }

  const exportAllPages = async () => {
    if (!allPages) {
      // The browser has every row: write the file here.
      exportTableToCSV(rows, filename, { data: allRows as Record<string, unknown>[] });
      return;
    }
    setIsExporting(true);
    try {
      await downloadAllPagesCsv(allPages, exportColumnsOf(rows), filename);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className={className} disabled={isExporting}>
          <Download className="size-4" />
          {isExporting ? 'Exporting…' : label}
          <ChevronDown className="size-3.5 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48">
        <DropdownMenuItem onSelect={() => exportTableToCSV(rows, filename, { currentPageOnly: true })}>
          Current page
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={exportAllPages}>
          All pages
          {typeof totalRows === 'number' && (
            <span className="ms-auto text-xs text-muted-foreground">
              {totalRows.toLocaleString('en-US')} {totalRows === 1 ? rowNoun : `${rowNoun}s`}
            </span>
          )}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export { DataGridExportMenu, type DataGridExportMenuProps };
