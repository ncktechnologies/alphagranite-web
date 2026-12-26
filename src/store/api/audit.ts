import { createApi } from '@reduxjs/toolkit/query/react';
import { axiosBaseQuery } from '@/services/axiosBaseQuery';
import type { AuditChange } from '@/lib/audit-log';
import type { FabActivityEvent } from '@/lib/fab-activity';

const baseUrl = `${(import.meta as any).env?.VITE_ALPHA_GRANITE_BASE_URL || ''}`;

export interface AuditTrail {
  audit_id: number;
  timestamp: string;
  operation: string | null;
  resource_type: string | null;
  table: string | null;
  message: string | null;
  request: {
    method: string | null;
    path: string | null;
    status_code: number | null;
    device_id: string | null;
    ip_address: string | null;
    browser: string | null;
  };
  actor: {
    id: number;
    username: string;
    employee_id: string;
    first_name: string;
    last_name: string;
    full_name: string;
    email: string;
    department: number;
  };
  linked_employee: any | null;
  linked_fab: any | null;
  linked_job: {
    id: number;
    name: string;
    job_number: string;
    status_id: number;
    account_id: number;
  } | null;
  manipulated_data: {
    record_id: number | null;
    changed_fields: any;
    old_values: any;
    new_values: any;
  };
  summary: {
    performed_by: string;
    did_what: string;
    where: string | null;
  };
  /** 'change' = a recorded change with before/after values; 'request' = the raw request log. */
  entry_type?: 'change' | 'request';
  user_name?: string | null;
  /** The department the person was in when they made the change. */
  department?: string | null;
  /** True when no department was stored with the entry and the person's current one is shown. */
  department_is_current?: boolean;
  role?: string | null;
  record_id?: number | null;
  fab_id?: number | null;
  changes?: AuditChange[];
  context?: Record<string, unknown>;
  /** Readable text for context values that are ids or codes. */
  context_text?: Record<string, string>;
}

export interface AuditFilterOptions {
  operations: string[];
  tables: string[];
  departments: string[];
  sortable: string[];
}

export interface FabActivityResponse {
  fab_id: number;
  total: number;
  offset: number;
  limit: number;
  order: 'asc' | 'desc';
  /** Old and new values are only sent to people who may see the Audit Log. */
  can_see_values: boolean;
  types: string[];
  counts: Record<string, number>;
  events: FabActivityEvent[];
}

export const auditApi = createApi({
  reducerPath: 'auditApi',
  baseQuery: axiosBaseQuery({ baseUrl }),
  tagTypes: ['Audit', 'FabActivity'],
  endpoints: (builder) => ({
    getAuditTrails: builder.query<{
      records: AuditTrail[];
      pagination: { page: number; page_size: number; total: number; total_pages: number };
      filters_applied: any;
    }, {
      page?: number | string;
      page_size?: number | string;
      user_id?: number | string;
      operation?: string;
      resource_type?: string;
      job_id?: number | string;
      fab_id?: number | string;
      start_date?: string;
      end_date?: string;
      search?: string;
      department?: string;
      operations?: string;
      table?: string;
      record_id?: number | string;
      entry_type?: string;
      sort_by?: string;
      sort_dir?: string;
    }>({
      query: (params) => {
        const searchParams = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
          if (value !== undefined && value !== null && value !== '') searchParams.append(key, String(value));
        });
        const queryString = searchParams.toString();
        return {
          url: `/api/v1/audit-trails${queryString ? `?${queryString}` : ''}`,
          method: 'GET',
          skipToast: true, // the page shows its own message (e.g. no access)
        };
      },
      transformResponse: (response: any) => {
        return response.data || { records: [], pagination: { page: 1, page_size: 25, total: 0, total_pages: 0 } };
      },
      providesTags: ['Audit'],
    }),
    getAuditSummary: builder.query<{
      window: { last_hours: number; since: string; until: string };
      total_events: number;
      top_operations: { operation: string | null; count: number }[];
      top_resources: { resource_type: string | null; count: number }[];
      top_users: { user_id: number; count: number; username: string; full_name: string; employee_id: string }[];
    }, { last_hours?: number }>({
      query: (params) => ({
        url: `/api/v1/audit-trails/summary${params?.last_hours ? `?last_hours=${params.last_hours}` : ''}`,
        method: 'GET',
      }),
      transformResponse: (response: any) => response.data || {},
      providesTags: ['Audit'],
    }),
    getAuditById: builder.query<AuditTrail, { audit_id: number }>({
      query: ({ audit_id }) => ({
        url: `/api/v1/audit-trails/${audit_id}`,
        method: 'GET',
      }),
      transformResponse: (response: any) => response.data || null,
      providesTags: ['Audit'],
    }),
    getAuditOptions: builder.query<AuditFilterOptions, void>({
      query: () => ({ url: '/api/v1/audit-trails/options', method: 'GET', skipToast: true }),
      transformResponse: (response: { data?: AuditFilterOptions }) =>
        response.data || { operations: [], tables: [], departments: [], sortable: [] },
      providesTags: ['Audit'],
    }),
    getFabActivity: builder.query<
      FabActivityResponse,
      { fab_id: number; types?: string; order?: 'asc' | 'desc'; offset?: number; limit?: number }
    >({
      query: ({ fab_id, ...params }) => ({
        url: `/api/v1/fabs/${fab_id}/activity`,
        method: 'GET',
        params,
      }),
      transformResponse: (response: { data: FabActivityResponse }) => response.data,
      providesTags: (_result, _error, { fab_id }) => [{ type: 'FabActivity', id: fab_id }],
    }),
  }),
});

export const {
  useGetAuditTrailsQuery,
  useGetAuditSummaryQuery,
  useGetAuditByIdQuery,
  useGetAuditOptionsQuery,
  useGetFabActivityQuery,
} = auditApi;
