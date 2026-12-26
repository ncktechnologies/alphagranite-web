/** Shapes of the /custom-reports API (SOW M7). */

export type ColumnType = 'text' | 'choice' | 'number' | 'money' | 'date' | 'yes_no';

export interface CatalogColumn {
  key: string;
  label: string;
  type: ColumnType;
  group: string;
  link: 'fab' | 'job' | null;
}

export interface CatalogDataset {
  key: string;
  label: string;
  description: string;
  default_columns: string[];
  columns: CatalogColumn[];
}

export interface Catalog {
  can_build: boolean;
  operators: Record<ColumnType, string[]>;
  roles: { id: number; name: string }[];
  datasets: CatalogDataset[];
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

export interface ReportDefinition {
  dataset: string;
  columns: string[];
  filters: ReportFilter[];
  sort: ReportSort | null;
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

export type ResultColumn = Pick<CatalogColumn, 'key' | 'label' | 'type' | 'link'>;
export type ResultValue = string | number | boolean | null;
export type ResultRow = Record<string, ResultValue>;

export interface RunResult {
  columns: ResultColumn[];
  hidden_columns: string[];
  rows: ResultRow[];
  total: number;
  page: number;
  page_size: number;
}

export interface Choice {
  value: string;
  label: string;
}
