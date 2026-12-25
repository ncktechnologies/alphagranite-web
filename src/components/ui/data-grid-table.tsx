import * as React from 'react';
import { CSSProperties, Fragment, ReactNode } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { useDataGrid } from '@/components/ui/data-grid';
import { Cell, Column, flexRender, Header, HeaderGroup, Row } from '@tanstack/react-table';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { formatCalendarDate, formatUsDate } from '@/utils/date-utils';
import {
  type DateGroup,
  dateGroupLabel,
  groupCountLabel,
  groupLabelSpan,
  groupRowsByDate,
  groupRowsByMonth,
  sumColumns,
} from '@/lib/date-groups';
import { Inbox } from 'lucide-react';

/** Columns whose total is shown in a date group row. */
const GROUP_TOTAL_COLUMNS = [
  'total_sq_ft',
  'wl_ln_ft',
  'sl_ln_ft',
  'edging_ln_ft',
  'cnc_ln_ft',
  'milter_ln_ft',
  'cost_of_stone',
  'revenue',
  'gp',
];

const headerCellSpacingVariants = cva('', {
  variants: {
    size: {
      dense: 'px-2.5 h-8',
      default: 'px-4',
    },
  },
  defaultVariants: {
    size: 'default',
  },
});

const bodyCellSpacingVariants = cva('', {
  variants: {
    size: {
      dense: 'px-1.5 py-0.5',
      default: 'px-2 py-1',
    },
  },
  defaultVariants: {
    size: 'default',
  },
});

function getPinningStyles<TData>(column: Column<TData>): CSSProperties {
  const isPinned = column.getIsPinned();

  return {
    left: isPinned === 'left' ? `${column.getStart('left')}px` : undefined,
    right: isPinned === 'right' ? `${column.getAfter('right')}px` : undefined,
    position: isPinned ? 'sticky' : 'relative',
    width: column.getSize(),
    zIndex: isPinned ? 1 : 0,
  };
}

// Keeps a Locked (pinned) column in view in cells DataGridTable doesn't render itself:
// group header rows, and tables that draw their own <th>/<td>. Spread onto the cell and
// pass any existing inline style through. Backgrounds and the edge divider come from
// styles.css ([data-pinned], [data-locked-edge]).
function getLockedCellProps<TData>(column: Column<TData>, style?: CSSProperties) {
  const isPinned = column.getIsPinned();
  const isEdge =
    (isPinned === 'left' && column.getIsLastColumn('left')) ||
    (isPinned === 'right' && column.getIsFirstColumn('right'));

  return {
    'data-pinned': isPinned || undefined,
    'data-locked-edge': isEdge ? isPinned : undefined,
    style: isPinned ? { ...style, ...getPinningStyles(column) } : style,
  };
}

function DataGridTableBase({ children }: { children: ReactNode }) {
  const { props } = useDataGrid();

  return (
    <table
      data-slot="data-grid-table"
      data-dense={props.tableLayout?.dense || undefined}
      className={cn(
        'w-full align-middle caption-bottom text-left rtl:text-right text-text font-normal text-[16px] leading-[15px]',
        !props.tableLayout?.columnsDraggable && 'border-separate border-spacing-0',
        props.tableLayout?.width === 'fixed' ? 'table-fixed' : 'table-auto',
        props.tableClassNames?.base,
      )}
    >
      {children}
    </table>
  );
}

function DataGridTableHead({ children, sticky }: { children: ReactNode; sticky?: boolean }) {
  const { props } = useDataGrid();

  return (
    <thead
      data-sticky={sticky || undefined}
      className={cn(
        props.tableClassNames?.header,
        props.tableLayout?.headerSticky && props.tableClassNames?.headerSticky,
        // Date-grouped tables: the one header stays at the top of the scroll area.
        sticky && 'sticky top-0 z-10 bg-background',
      )}
    >
      {children}
    </thead>
  );
}

function DataGridTableHeadRow<TData>({
  children,
  headerGroup,
}: {
  children: ReactNode;
  headerGroup: HeaderGroup<TData>;
}) {
  const { props } = useDataGrid();

  return (
    <tr
      key={headerGroup.id}
      className={cn(
        'bg-muted',
        props.tableLayout?.headerBorder && '[&>th]:border-b [&>th]:border-border/80',
        props.tableLayout?.cellBorder && '[&_>:last-child]:border-e-0',
        props.tableLayout?.stripped && 'bg-transparent',
        props.tableLayout?.headerBackground === false && 'bg-transparent',
        props.tableClassNames?.headerRow,
      )}
    >
      {children}
    </tr>
  );
}

function DataGridTableHeadRowCell<TData>({
  children,
  header,
  dndRef,
  dndStyle,
}: {
  children: ReactNode;
  header: Header<TData, unknown>;
  dndRef?: React.Ref<HTMLTableCellElement>;
  dndStyle?: CSSProperties;
}) {
  const { props } = useDataGrid();
  const { column } = header;
  const isPinned = column.getIsPinned();
  const isLastLeftPinned = isPinned === 'left' && column.getIsLastColumn('left');
  const isFirstRightPinned = isPinned === 'right' && column.getIsFirstColumn('right');
  const headerCellSpacing = headerCellSpacingVariants({
    size: props.tableLayout?.dense ? 'dense' : 'default',
  });

  // Fixed layouts pin each column to its configured size, which can be narrower than a
  // single header word (e.g. "REVISED?"). Widen the column just enough to fit it rather
  // than splitting the word across lines.
  const isFixed = props.tableLayout?.width === 'fixed';
  const thRef = React.useRef<HTMLTableCellElement | null>(null);
  const [fitWidth, setFitWidth] = React.useState(0);
  const width = Math.max(header.getSize(), fitWidth);

  const setThRef = React.useCallback(
    (node: HTMLTableCellElement | null) => {
      thRef.current = node;
      if (typeof dndRef === 'function') dndRef(node);
      else if (dndRef) (dndRef as React.MutableRefObject<HTMLTableCellElement | null>).current = node;
    },
    [dndRef],
  );

  React.useLayoutEffect(() => {
    const th = thRef.current;
    if (!isFixed || !th) return;
    let deficit = 0;
    th.querySelectorAll<HTMLElement>('[data-slot="column-header-title"]').forEach((el) => {
      deficit = Math.max(deficit, el.scrollWidth - el.clientWidth);
    });
    if (deficit > 0) setFitWidth(Math.ceil(th.getBoundingClientRect().width + deficit));
  });

  return (
    <th
      key={header.id}
      ref={setThRef}
      style={{
        ...(isFixed && {
          width: `${width}px`,
          minWidth: `${width}px`,
          maxWidth: `${width}px`,
        }),
        ...(props.tableLayout?.columnsPinnable && column.getCanPin() && getPinningStyles(column)),
        ...(dndStyle ? dndStyle : null),
      }}
      data-pinned={isPinned || undefined}
      data-last-col={isLastLeftPinned ? 'left' : isFirstRightPinned ? 'right' : undefined}
      className={cn(
        'relative min-h-6 text-left rtl:text-right align-middle text-xs font-medium tracking-[0.01em] text-muted-foreground [&:has([role=checkbox])]:pe-0 break-normal whitespace-normal',
        headerCellSpacing,
        props.tableLayout?.cellBorder && 'border-e',
        props.tableLayout?.columnsPinnable &&
        column.getCanPin() &&
        '[&:not([data-pinned]):has(+[data-pinned])_div.cursor-col-resize:last-child]:opacity-0 [&[data-last-col=left]_div.cursor-col-resize:last-child]:opacity-0 [&[data-pinned=left][data-last-col=left]]:border-e! [&[data-pinned=right]:last-child_div.cursor-col-resize:last-child]:opacity-0 [&[data-pinned=right][data-last-col=right]]:border-s! [&[data-pinned][data-last-col]]:border-border data-pinned:bg-muted',
        header.column.columnDef.meta?.headerClassName,
        column.getIndex() === 0 || column.getIndex() === header.headerGroup.headers.length - 1
          ? props.tableClassNames?.edgeCell
          : '',
      )}
    >
      {children}
    </th>
  );
}

function DataGridTableHeadRowCellResize<TData>({ header }: { header: Header<TData, unknown> }) {
  const { column } = header;

  return (
    <div
      {...{
        onDoubleClick: () => column.resetSize(),
        onMouseDown: header.getResizeHandler(),
        onTouchStart: header.getResizeHandler(),
        className:
          'absolute top-0 h-full w-4 cursor-col-resize user-select-none touch-none -end-2 z-10 flex justify-center before:absolute before:w-px before:inset-y-0 before:bg-border before:-translate-x-px',
      }}
    />
  );
}

function DataGridTableRowSpacer() {
  return <tbody aria-hidden="true" className="h-2"></tbody>;
}

function DataGridTableBody({ children }: { children: ReactNode }) {
  const { props } = useDataGrid();

  return (
    <tbody
      className={cn(
        '[&_tr:last-child]:border-0',
        props.tableLayout?.rowRounded && '[&_td:first-child]:rounded-s-lg [&_td:last-child]:rounded-e-lg ',
        props.tableClassNames?.body,
      )}
    >
      {children}
    </tbody>
  );
}

function DataGridTableBodyRowSkeleton({ children }: { children: ReactNode }) {
  const { table, props } = useDataGrid();

  return (
    <tr
      className={cn(
        'hover:bg-transparent data-[state=selected]:bg-transparent',
        props.onRowClick && 'cursor-pointer',
        !props.tableLayout?.stripped &&
        props.tableLayout?.rowBorder &&
        'border-b border-border [&:not(:last-child)>td]:border-b',
        props.tableLayout?.cellBorder && '[&_>:last-child]:border-e-0',
        props.tableLayout?.stripped && 'odd:bg-muted/90 hover:bg-transparent odd:hover:bg-transparent',
        table.options.enableRowSelection && '[&_>:first-child]:relative',
        props.tableClassNames?.bodyRow,
      )}
    >
      {children}
    </tr>
  );
}

function DataGridTableBodyRowSkeletonCell<TData>({ children, column }: { children: ReactNode; column: Column<TData> }) {
  const { props, table } = useDataGrid();
  const bodyCellSpacing = bodyCellSpacingVariants({
    size: props.tableLayout?.dense ? 'dense' : 'default',
  });

  return (
    <td
      className={cn(
        'align-middle break-words whitespace-normal',
        bodyCellSpacing,
        props.tableLayout?.cellBorder && 'border-e',
        props.tableLayout?.columnsResizable && column.getCanResize() && 'break-words',
        column.columnDef.meta?.cellClassName,
        props.tableLayout?.columnsPinnable &&
        column.getCanPin() &&
        '[&[data-pinned=left][data-last-col=left]]:border-e! [&[data-pinned=right][data-last-col=right]]:border-s! [&[data-pinned][data-last-col]]:border-border data-pinned:bg-background',
        column.getIndex() === 0 || column.getIndex() === table.getVisibleFlatColumns().length - 1
          ? props.tableClassNames?.edgeCell
          : '',
      )}
    >
      {children}
    </td>
  );
}

function DataGridTableBodyRow<TData>({
  children,
  row,
  dndRef,
  dndStyle,
}: {
  children: ReactNode;
  row: Row<TData>;
  dndRef?: React.Ref<HTMLTableRowElement>;
  dndStyle?: CSSProperties;
}) {
  const { props, table } = useDataGrid();
  
  // Get custom row attributes from table meta
  const customRowAttributes = (table.options.meta as any)?.['getRowAttributes'] ? 
    (table.options.meta as any)['getRowAttributes'](row) : {};

  return (
    <tr
      ref={dndRef}
      style={{ ...(dndStyle ? dndStyle : null) }}
      data-state={table.options.enableRowSelection && row.getIsSelected() ? 'selected' : undefined}
      onClick={() => props.onRowClick && props.onRowClick(row.original)}
      {...customRowAttributes}
      className={cn(
        ' data-[state=selected]:bg-transparent h-8',
        props.onRowClick && 'cursor-pointer',
        !props.tableLayout?.stripped &&
        props.tableLayout?.rowBorder &&
        'border-b border-border [&:not(:last-child)>td]:border-b',
        props.tableLayout?.cellBorder && '[&_:last-child]:border-e-0',
        props.tableLayout?.stripped && 'odd:bg-muted/90 hover:bg-transparent odd:hover:bg-transparent',
        table.options.enableRowSelection && '[&_:first-child]:relative',
        props.tableClassNames?.bodyRow,
      )}
    >
      {children}
    </tr>
  );
}

function DataGridTableBodyRowExpandded<TData>({ row }: { row: Row<TData> }) {
  const { props, table } = useDataGrid();

  return (
    <tr className={cn(props.tableLayout?.rowBorder && '[&:not(:last-child)>td]:border-b')}>
      <td colSpan={row.getVisibleCells().length}>
        {table
          .getAllColumns()
          .find((column) => column.columnDef.meta?.expandedContent)
          ?.columnDef.meta?.expandedContent?.(row.original)}
      </td>
    </tr>
  );
}

function DataGridTableBodyRowCell<TData>({
  children,
  cell,
  dndRef,
  dndStyle,
}: {
  children: ReactNode;
  cell: Cell<TData, unknown>;
  dndRef?: React.Ref<HTMLTableCellElement>;
  dndStyle?: CSSProperties;
}) {
  const { props } = useDataGrid();

  const { column, row } = cell;
  const isPinned = column.getIsPinned();
  const isLastLeftPinned = isPinned === 'left' && column.getIsLastColumn('left');
  const isFirstRightPinned = isPinned === 'right' && column.getIsFirstColumn('right');
  const bodyCellSpacing = bodyCellSpacingVariants({
    size: props.tableLayout?.dense ? 'dense' : 'default',
  });

  return (
    <td
      key={cell.id}
      ref={dndRef}
      {...(props.tableLayout?.columnsDraggable && !isPinned ? { cell } : {})}
      style={{
        ...(props.tableLayout?.columnsPinnable && column.getCanPin() && getPinningStyles(column)),
        ...(dndStyle ? dndStyle : null),
      }}
      data-pinned={isPinned || undefined}
      data-last-col={isLastLeftPinned ? 'left' : isFirstRightPinned ? 'right' : undefined}
      className={cn(
        'align-middle break-words whitespace-normal',
        bodyCellSpacing,
        props.tableLayout?.cellBorder && 'border-e',
        props.tableLayout?.columnsResizable && column.getCanResize() && 'break-words',
        cell.column.columnDef.meta?.cellClassName,
        props.tableLayout?.columnsPinnable &&
        column.getCanPin() &&
        '[&[data-pinned=left][data-last-col=left]]:border-e! [&[data-pinned=right][data-last-col=right]]:border-s! [&[data-pinned][data-last-col]]:border-border data-pinned:bg-background',
        column.getIndex() === 0 || column.getIndex() === row.getVisibleCells().length - 1
          ? props.tableClassNames?.edgeCell
          : '',
      )}
    >
      {children}
    </td>
  );
}

function DataGridTableEmpty() {
  const { table, props } = useDataGrid();
  const totalColumns = table.getAllColumns().length;

  return (
    <tr>
      <td colSpan={totalColumns} className="text-center py-12">
        <div className="flex flex-col items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-full bg-muted ring-1 ring-border">
            <Inbox className="size-5 text-muted-foreground" />
          </div>
          <div className="text-sm font-medium text-text">{props.emptyMessage || 'No data available'}</div>
        </div>
      </td>
    </tr>
  );
}

function DataGridTableLoader() {
  const { props } = useDataGrid();

  return (
    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
      <div className="text-muted-foreground bg-card flex items-center gap-2 px-4 py-2.5 font-medium leading-none text-sm border shadow-popover rounded-full">
        <svg
          className="animate-spin -ml-1 h-4 w-4 text-primary"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3"></circle>
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          ></path>
        </svg>
        {props.loadingMessage || 'Loading...'}
      </div>
    </div>
  );
}

function DataGridTableRowSelect<TData>({ row, size }: { row: Row<TData>; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <>
      <div
        className={cn('hidden absolute top-0 bottom-0 start-0 w-[2px] bg-primary', row.getIsSelected() && 'block')}
      ></div>
      <Checkbox
        checked={row.getIsSelected()}
        onCheckedChange={(value) => row.toggleSelected(!!value)}
        aria-label="Select row"
        size={size ?? 'sm'}
        className="align-[inherit]"
      />
    </>
  );
}

function DataGridTableRowSelectAll({ size }: { size?: 'sm' | 'md' | 'lg' }) {
  const { table, recordCount, isLoading } = useDataGrid();

  return (
    <Checkbox
      checked={table.getIsAllPageRowsSelected() || (table.getIsSomePageRowsSelected() && 'indeterminate')}
      disabled={isLoading || recordCount === 0}
      onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
      aria-label="Select all"
      size={size}
      className="align-[inherit]"
    />
  );
}


function DataGridTable<TData extends object>() {
  const { table, isLoading, props } = useDataGrid();
  const pagination = table.getState().pagination;
  const tableRows = table.getRowModel().rows;
  const skeletonRowCount = pagination?.pageSize ?? (tableRows.length || 5);
  const showSkeleton = props.loadingMode === 'skeleton' && isLoading && skeletonRowCount > 0;
  const showSpinner = props.loadingMode === 'spinner' && isLoading;

  // Date grouping: one table, one header that stays in view, and a group row per date.
  const groupByDate = props.groupByDate;
  const dateKey = props.dateKey as string | undefined;
  const dateGrouping = props.dateGrouping || 'date';
  const isGrouped = !!groupByDate && !!dateKey;

  const toDateKey = (row: Row<TData>) => {
    const dateValue = (row.original as Record<string, unknown>)[dateKey as string];
    if (!dateValue) return null;
    return formatCalendarDate(dateValue as string | Date);
  };

  const renderTableHead = (sticky = false) => (
    <DataGridTableHead sticky={sticky}>
      {props.summaryRow && (
        <tr className="border-b bg-muted/50 font-semibold">
          {table.getVisibleLeafColumns().map((column) => (
            <th
              key={column.id}
              style={{
                width: column.getSize(),
                ...(props.tableLayout?.columnsPinnable && column.getCanPin() ? getPinningStyles(column) : {}),
              }}
              className={cn(
                'px-2 py-2 text-left text-xs font-semibold',
                props.tableLayout?.cellBorder && 'border-e',
                column.columnDef.meta?.headerClassName,
              )}
            >
              {props.summaryRow?.[column.id] ?? null}
            </th>
          ))}
        </tr>
      )}
      {table.getHeaderGroups().map((headerGroup: HeaderGroup<TData>) => (
        <DataGridTableHeadRow headerGroup={headerGroup} key={headerGroup.id}>
          {headerGroup.headers.map((header) => {
            const { column } = header;

            return (
              <DataGridTableHeadRowCell header={header} key={header.id}>
                {header.isPlaceholder
                  ? null
                  : flexRender(header.column.columnDef.header, header.getContext())}
                {props.tableLayout?.columnsResizable && column.getCanResize() && (
                  <DataGridTableHeadRowCellResize header={header} />
                )}
              </DataGridTableHeadRowCell>
            );
          })}
        </DataGridTableHeadRow>
      ))}
    </DataGridTableHead>
  );

  const renderSkeletonRows = () =>
    Array.from({ length: skeletonRowCount }).map((_, rowIndex) => (
      <DataGridTableBodyRowSkeleton key={`skeleton-${rowIndex}`}>
        {table.getVisibleFlatColumns().map((column) => (
          <DataGridTableBodyRowSkeletonCell column={column} key={`skeleton-cell-${column.id}`}>
            {column.columnDef.meta?.skeleton || <Skeleton className="h-4 w-full" />}
          </DataGridTableBodyRowSkeletonCell>
        ))}
      </DataGridTableBodyRowSkeleton>
    ));

  const renderRows = (rows: Row<TData>[]) =>
    rows.map((row) => (
      <Fragment key={row.id}>
        <DataGridTableBodyRow row={row}>
          {row.getVisibleCells().map((cell) => (
            <DataGridTableBodyRowCell cell={cell} key={cell.id}>
              {flexRender(cell.column.columnDef.cell, cell.getContext())}
            </DataGridTableBodyRowCell>
          ))}
        </DataGridTableBodyRow>
        {row.getIsExpanded() && <DataGridTableBodyRowExpandded row={row} />}
      </Fragment>
    ));

  if (showSkeleton) {
    return (
      <div className="relative">
        <DataGridTableBase>
          {renderTableHead()}
          {(props.tableLayout?.stripped || !props.tableLayout?.rowBorder) && <DataGridTableRowSpacer />}
          <DataGridTableBody>{renderSkeletonRows()}</DataGridTableBody>
        </DataGridTableBase>
      </div>
    );
  }

  // If not grouping by date, render normal table
  if (!isGrouped) {
    return (
      <div className="relative">
        <DataGridTableBase>
          {renderTableHead()}
          {(props.tableLayout?.stripped || !props.tableLayout?.rowBorder) && <DataGridTableRowSpacer />}
          <DataGridTableBody>
            {tableRows.length ? renderRows(tableRows) : <DataGridTableEmpty />}
          </DataGridTableBody>
        </DataGridTableBase>
        {showSpinner && <DataGridTableLoader />}
      </div>
    );
  }

  // Grouped by date (or month, then date): the column headings appear once, at the top,
  // and each date is a group row inside the same table so every column stays lined up.
  const visibleColumns = table.getVisibleLeafColumns();
  const labelSpan = groupLabelSpan(
    visibleColumns.map((column) => column.id),
    GROUP_TOTAL_COLUMNS,
  );

  const renderGroupRow = (level: 'month' | 'date', key: string, label: string, rows: Row<TData>[]) => {
    const totals = sumColumns(rows, GROUP_TOTAL_COLUMNS, (row, columnId) =>
      (row.original as Record<string, unknown>)[columnId],
    );

    return (
      <tr key={`${level}-${key}`} data-group-row={level}>
        <td colSpan={labelSpan} className="px-2 py-1.5 border-y border-border">
          {/* Sticky inside the cell, so the date stays in view when scrolling sideways. */}
          <div
            className={cn(
              'sticky start-2 inline-flex items-baseline gap-2 whitespace-nowrap text-text',
              level === 'date' && dateGrouping === 'month' && 'ps-4',
            )}
          >
            <span className={cn(level === 'month' ? 'text-[15px] font-semibold' : 'text-[14px] font-medium')}>
              {label}
            </span>
            <span className="text-xs font-normal text-muted-foreground">
              {groupCountLabel(rows.length, props.groupCountNoun)}
            </span>
          </div>
        </td>
        {visibleColumns.slice(labelSpan).map((column) => (
          <td
            key={column.id}
            {...getLockedCellProps(column)}
            className={cn(
              'px-2 py-1.5 border-y border-border text-[13px] font-medium text-text',
              column.columnDef.meta?.cellClassName,
            )}
          >
            {GROUP_TOTAL_COLUMNS.includes(column.id) ? totals[column.id]?.toFixed(2) : null}
          </td>
        ))}
      </tr>
    );
  };

  const renderDateGroup = (group: DateGroup<Row<TData>>, scope = '') => (
    <Fragment key={`${scope}${group.key}`}>
      {renderGroupRow('date', `${scope}${group.key}`, dateGroupLabel(group.key, formatUsDate), group.rows)}
      {renderRows(group.rows)}
    </Fragment>
  );

  return (
    <div className="relative">
      <DataGridTableBase>
        {renderTableHead(true)}
        <DataGridTableBody>
          {!tableRows.length ? (
            <DataGridTableEmpty />
          ) : dateGrouping === 'month' ? (
            groupRowsByMonth(tableRows, toDateKey).map((month) => (
              <Fragment key={month.key}>
                {renderGroupRow('month', month.key, month.key, month.rows)}
                {month.dates.map((group) => renderDateGroup(group, `${month.key}:`))}
              </Fragment>
            ))
          ) : (
            groupRowsByDate(tableRows, toDateKey).map((group) => renderDateGroup(group))
          )}
        </DataGridTableBody>
      </DataGridTableBase>
      {showSpinner && <DataGridTableLoader />}
    </div>
  );
}


export {
  DataGridTable,
  DataGridTableBase,
  DataGridTableBody,
  DataGridTableBodyRow,
  DataGridTableBodyRowCell,
  DataGridTableBodyRowExpandded,
  DataGridTableBodyRowSkeleton,
  DataGridTableBodyRowSkeletonCell,
  DataGridTableEmpty,
  DataGridTableHead,
  DataGridTableHeadRow,
  DataGridTableHeadRowCell,
  DataGridTableHeadRowCellResize,
  DataGridTableLoader,
  DataGridTableRowSelect,
  DataGridTableRowSelectAll,
  DataGridTableRowSpacer,
  getLockedCellProps,
  getPinningStyles,
};
