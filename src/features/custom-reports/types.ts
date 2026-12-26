/** Shapes of the /custom-reports API (SOW M7). */

export type ColumnType = 'text' | 'choice' | 'number' | 'money' | 'percent' | 'date' | 'yes_no';

export interface CatalogColumn {
  key: string;
  label: string;
  type: ColumnType;
  group: string;
  link: 'fab' | 'job' | null;
  /** A total of the column means something. */
  adds_up: boolean;
}

export interface CatalogDataset {
  key: string;
  label: string;
  description: string;
  group: string;
  default_columns: string[];
  default_filters: ReportFilter[];
  /** The date column that has to be limited: the figures are worked out for a period. */
  period_column: string | null;
  columns: CatalogColumn[];
}

export interface Catalog {
  can_build: boolean;
  operators: Record<ColumnType, string[]>;
  roles: { id: number; name: string }[];
  datasets: CatalogDataset[];
  templates: ReportTemplate[];
}

/** A current report, or one of its tables, as a starting point. */
export interface ReportTemplate {
  key: string;
  /** The current report's name. */
  report: string;
  name: string;
  description: string;
  /** Where the current report is. */
  path: string;
  definition: ReportDefinition;
}

export type FilterValue = string | number | string[] | null;

export interface ReportFilter {
  column: string;
  operator: string;
  value?: FilterValue;
  value_to?: string | number | null;
}

export interface ReportSort {
  column: string;
  direction: 'asc' | 'desc';
}

export type Period = 'day' | 'week' | 'month' | 'quarter' | 'year';

export interface ReportGroup {
  key: string;
  column: string;
  by: Period | null;
}

export type MeasureFunction = 'count' | 'count_distinct' | 'sum' | 'avg' | 'min' | 'max';

export interface ReportMeasure {
  key: string;
  function: MeasureFunction;
  /** Null counts the rows. */
  column: string | null;
  where: ReportFilter | null;
  label: string | null;
}

export type CalculationOperator = 'add' | 'subtract' | 'multiply' | 'divide' | 'percent';

export interface ReportCalculation {
  key: string;
  label: string;
  /** A column's key, or a number. */
  left: string | number;
  operator: CalculationOperator;
  right: string | number;
  format: 'number' | 'money' | 'percent';
}

export interface ReportChartChoice {
  type: 'bar' | 'stacked-bar' | 'line';
  values: string[];
}

/** A list of rows (columns), or a summary (group_by and measures). */
export interface ReportDefinition {
  dataset: string;
  columns: string[];
  filters: ReportFilter[];
  sort: ReportSort | null;
  group_by: ReportGroup[];
  measures: ReportMeasure[];
  calculations: ReportCalculation[];
  totals: boolean;
  chart: ReportChartChoice | null;
}

export interface SavedReport {
  id: number;
  name: string;
  description: string | null;
  definition: ReportDefinition;
  /** Display text of coded filter values, by column key. */
  value_labels: Record<string, Record<string, string>>;
  dataset_label: string | null;
  shared_role_ids: number[];
  owner_name: string | null;
  is_mine: boolean;
  can_edit: boolean;
  updated_at: string | null;
}

export interface ReportBody {
  name: string;
  description: string | null;
  definition: ReportDefinition;
  shared_role_ids: number[];
}

/** A saved report, or a definition that isn't saved. */
export interface RunBody {
  report_id?: number;
  definition?: ReportDefinition;
  sort?: ReportSort | null;
}

export type ResultColumn = Pick<CatalogColumn, 'key' | 'label' | 'type' | 'link'> & { by?: Period | null };
export type ResultValue = string | number | boolean | null;
export type ResultRow = Record<string, ResultValue>;

export interface RunResult {
  columns: ResultColumn[];
  hidden_columns: string[];
  rows: ResultRow[];
  totals: ResultRow | null;
  total: number;
  page: number;
  page_size: number;
}

export interface Choice {
  value: string;
  label: string;
}
