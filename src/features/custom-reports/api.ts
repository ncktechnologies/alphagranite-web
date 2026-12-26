/**
 * Endpoints of the customizable reports. Added to the existing report API, so the store
 * doesn't change and this folder can be deleted on its own.
 */
import { reportApi } from '@/store/api/report';
import type { Catalog, Choice, ReportBody, RunBody, RunResult, SavedReport } from './types';

const PATH = '/api/v1/custom-reports';
const LIST = { type: 'CustomReports' as const, id: 'LIST' };

const dataOf = <T,>(response: { data: T }): T => response.data;

export const customReportsApi = reportApi.enhanceEndpoints({ addTagTypes: ['CustomReports'] }).injectEndpoints({
  endpoints: (build) => ({
    getCustomReportsStatus: build.query<{ enabled: boolean }, void>({
      query: () => ({ url: `${PATH}/status`, method: 'get', skipToast: true }),
      transformResponse: dataOf<{ enabled: boolean }>,
      keepUnusedDataFor: 300,
    }),
    getCustomReportCatalog: build.query<Catalog, void>({
      query: () => ({ url: `${PATH}/catalog`, method: 'get' }),
      transformResponse: dataOf<Catalog>,
    }),
    getCustomReportChoices: build.query<Choice[], { dataset: string; column: string }>({
      query: ({ dataset, column }) => ({ url: `${PATH}/datasets/${dataset}/columns/${column}/choices`, method: 'get' }),
      transformResponse: dataOf<Choice[]>,
      keepUnusedDataFor: 60,
    }),
    runCustomReport: build.query<RunResult, { body: RunBody; page: number; pageSize: number }>({
      query: ({ body, page, pageSize }) => ({
        url: `${PATH}/run`,
        method: 'post',
        data: body,
        params: { page, page_size: pageSize },
        skipToast: true, // shown in place of the table
      }),
      transformResponse: dataOf<RunResult>,
    }),
    exportCustomReport: build.mutation<string, RunBody>({
      query: (data) => ({ url: `${PATH}/export`, method: 'post', data }),
    }),
    getCustomReports: build.query<SavedReport[], void>({
      query: () => ({ url: `${PATH}/reports`, method: 'get' }),
      transformResponse: dataOf<SavedReport[]>,
      providesTags: [LIST],
    }),
    getCustomReport: build.query<SavedReport, number>({
      query: (id) => ({ url: `${PATH}/reports/${id}`, method: 'get' }),
      transformResponse: dataOf<SavedReport>,
      providesTags: (_result, _error, id) => [{ type: 'CustomReports', id }],
    }),
    createCustomReport: build.mutation<SavedReport, ReportBody>({
      query: (data) => ({ url: `${PATH}/reports`, method: 'post', data }),
      transformResponse: dataOf<SavedReport>,
      invalidatesTags: [LIST],
    }),
    updateCustomReport: build.mutation<SavedReport, { id: number; body: ReportBody }>({
      query: ({ id, body }) => ({ url: `${PATH}/reports/${id}`, method: 'put', data: body }),
      transformResponse: dataOf<SavedReport>,
      invalidatesTags: (_result, _error, { id }) => [LIST, { type: 'CustomReports', id }],
    }),
    deleteCustomReport: build.mutation<unknown, number>({
      query: (id) => ({ url: `${PATH}/reports/${id}`, method: 'delete' }),
      invalidatesTags: [LIST],
    }),
  }),
});

export const {
  useGetCustomReportsStatusQuery,
  useGetCustomReportCatalogQuery,
  useGetCustomReportChoicesQuery,
  useRunCustomReportQuery,
  useExportCustomReportMutation,
  useGetCustomReportsQuery,
  useGetCustomReportQuery,
  useCreateCustomReportMutation,
  useUpdateCustomReportMutation,
  useDeleteCustomReportMutation,
} = customReportsApi;
