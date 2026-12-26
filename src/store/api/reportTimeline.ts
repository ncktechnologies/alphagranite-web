/**
 * Reporting v2 endpoints: Time in Stage and SLA Delays.
 * Added to the existing report API so nothing in report.ts has to change.
 */
import { reportApi } from './report';
import { cleanParams } from '@/lib/time-in-stage';
import type { DrillDetails, FigureDrills } from '@/lib/report-drill';
import type {
  AvgDaysByStagePoint,
  BreachesByStagePoint,
  FabStageTimeline,
  OnTimeByWeekPoint,
  ReportDrill,
  SlaLevel,
  StageInfo,
  StageSide,
  TimeInStageRow,
} from '@/lib/time-in-stage';

export const TIME_IN_STAGE_PATH = '/api/v1/reports/time-in-stage';
export const REPORT_DRILL_PATH = '/api/v1/reports/drill';
export const SLA_DELAYS_PATH = '/api/v1/reports/sla-delays';

/** Filters both reports share. Dates are yyyy-MM-dd. */
export interface FabTimeFilters {
  start_date?: string;
  end_date?: string;
  date_basis?: 'created' | 'shop_completion';
  account_id?: number;
  job_id?: number;
  job_number?: string;
  fab_id?: number;
  fab_type?: string;
  stage?: string;
  side?: StageSide;
}

export interface TimeInStageParams extends FabTimeFilters {
  limit?: number;
}

export interface TimeInStageSummary {
  fab_count: number;
  in_progress_count: number;
  on_hold_now_count: number;
  fabs_with_job_days: number;
  fabs_with_shop_days: number;
  avg_job_days: number | null;
  avg_shop_days: number | null;
  avg_total_days: number | null;
  total_on_hold_days: number;
  fabs_over_target: number;
}

export interface TimeInStageReport {
  title: string;
  day_rule: string;
  stages: StageInfo[];
  summary: TimeInStageSummary;
  summary_drills?: FigureDrills;
  series: { avg_days_by_stage: AvgDaysByStagePoint[] };
  total: number;
  truncated: boolean;
  rows: TimeInStageRow[];
}

export interface SlaDelaysParams extends FabTimeFilters {
  level: SlaLevel;
  exclude_hold_days?: boolean;
  /** Job and account levels: also list the ones with no stage over SLA. */
  include_on_time?: boolean;
  limit?: number;
}

export interface SlaDelaysSummary {
  fabs_measured: number;
  fabs_breached: number;
  fabs_on_time: number;
  on_time_percent: number | null;
  stages_checked: number;
  breached_stages: number;
  at_risk_stages: number;
  total_delay_days: number;
  worst_stage: string | null;
  worst_stage_label: string | null;
  worst_stage_delay_days: number;
  worst_stage_breaches: number;
}

/** A row of the SLA Delays report; which fields are present depends on the level. */
export interface SlaDelayRow {
  account_id: number | null;
  account_name: string | null;
  job_id?: number | null;
  job_number?: string | null;
  job_name?: string | null;
  // account and job levels
  jobs_measured?: number;
  jobs_breached?: number;
  fabs_measured?: number;
  fabs_breached?: number;
  stages_checked?: number;
  breached_stages?: number;
  total_delay_days?: number;
  worst_stage?: string | null;
  worst_stage_label?: string | null;
  worst_stage_delay_days?: number;
  worst_stage_breaches?: number;
  // FAB level: one breached stage
  fab_id?: number;
  fab_type?: string | null;
  stage?: string;
  stage_label?: string;
  side?: StageSide;
  target_days?: number;
  at_risk_days?: number;
  actual_days?: number;
  delay_days?: number;
  on_hold_days?: number;
  entered_at?: string | null;
  exited_at?: string | null;
  is_open?: boolean;
  drill?: ReportDrill;
}

export interface SlaDelaysReport {
  title: string;
  level: SlaLevel;
  day_rule: string;
  stages: StageInfo[];
  stages_without_target: string[];
  summary: SlaDelaysSummary;
  summary_drills?: FigureDrills;
  series: { breaches_by_stage: BreachesByStagePoint[]; on_time_by_week: OnTimeByWeekPoint[] };
  total: number;
  truncated: boolean;
  rows: SlaDelayRow[];
}

const data = <T,>(response: { data: T }): T => response.data;

export const reportTimelineApi = reportApi.injectEndpoints({
  endpoints: (build) => ({
    getTimeInStageReport: build.query<TimeInStageReport, TimeInStageParams>({
      query: (params) => ({ url: TIME_IN_STAGE_PATH, method: 'get', params: cleanParams({ limit: 5000, ...params }) }),
      transformResponse: data<TimeInStageReport>,
    }),
    getFabStageTimeline: build.query<FabStageTimeline, number>({
      query: (fabId) => ({ url: `${TIME_IN_STAGE_PATH}/fabs/${fabId}`, method: 'get' }),
      transformResponse: data<FabStageTimeline>,
    }),
    getSlaDelaysReport: build.query<SlaDelaysReport, SlaDelaysParams>({
      query: (params) => ({ url: SLA_DELAYS_PATH, method: 'get', params: cleanParams({ limit: 5000, ...params }) }),
      transformResponse: data<SlaDelaysReport>,
    }),
    /** The FABs behind a report figure; limit 0 for the counts only. */
    getReportDrill: build.query<DrillDetails, { drill: string; limit?: number }>({
      query: (params) => ({ url: REPORT_DRILL_PATH, method: 'get', params }),
      transformResponse: data<DrillDetails>,
      keepUnusedDataFor: 0,
    }),
  }),
});

export const {
  useGetTimeInStageReportQuery, useGetFabStageTimelineQuery, useGetSlaDelaysReportQuery, useGetReportDrillQuery,
} = reportTimelineApi;
