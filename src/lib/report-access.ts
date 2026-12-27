/**
 * The reports on the Reports and Performance pages, and the permission that opens each one.
 * The API checks the same codes (service/report_access.py).
 */
export interface ReportLink {
  title: string;
  path: string;
  permissionKey: string;
}

export const REPORTS: ReportLink[] = [
  { title: 'Completion Report', path: '/report/daily-completion', permissionKey: 'completion_report' },
  // Department selector (CAD, CNC, SlabSmith, Final Programming)
  { title: 'Completed Work by Department', path: '/report/completed-work', permissionKey: 'completed_work_report' },
  { title: 'Install Completion', path: '/report/daily-install-completion', permissionKey: 'install_completion' },
  { title: 'Install Performance', path: '/report/install-performance', permissionKey: 'install_performance' },
  { title: 'Shop Cut Completion - Monthly', path: '/report/monthly-cut-completion', permissionKey: 'shop_cut_completion_monthly' },
  { title: 'Install Completion - Monthly', path: '/report/monthly-install-completion', permissionKey: 'install_completion_monthly' },
  { title: 'Redo Analysis', path: '/report/redo-analysis', permissionKey: 'redo_analysis' },
  { title: 'Revision Analysis', path: '/report/report-revision', permissionKey: 'revision_analysis' },
  { title: 'Service Level', path: '/report/service-level', permissionKey: 'service_level' },
  // Reporting v2: time per FAB (Job side / Shop side) and where SLA delays were
  { title: 'Time in Stage', path: '/report/time-in-stage', permissionKey: 'time_in_stage' },
  { title: 'SLA Delays', path: '/report/sla-delays', permissionKey: 'sla_delays' },
  { title: 'Shop Production Summary', path: '/report/shop-production-summary', permissionKey: 'shop_production_summary' },
  { title: 'Stage Status', path: '/report/owner-overview', permissionKey: 'stage_status' },
  { title: 'Install & Template Trends', path: '/report/weekly-trends', permissionKey: 'install_template_trends' },
  { title: 'Turnaround Times', path: '/report/turnaround-times', permissionKey: 'turnaround_times' },
  { title: 'Shop Labor Costs - Weekly', path: '/report/weekly-fabrication-cost', permissionKey: 'shop_labor_costs_weekly' },
  { title: 'Installer Labor Costs - Weekly - Alpha Granite', path: '/report/weekly-installer-cost', permissionKey: 'installer_labor_costs_weekly' },
  // Subs and Combined use the installer labor cost report permission.
  { title: 'Installer Labor Costs - Weekly - Subs', path: '/report/weekly-installer-cost-subs', permissionKey: 'installer_labor_costs_weekly' },
  { title: 'Installer Labor Costs - Weekly - Combined', path: '/report/weekly-installer-cost-combined', permissionKey: 'installer_labor_costs_weekly' },
];

export const PERFORMANCE_REPORTS: ReportLink[] = [
  { title: 'Installation & Template', path: '/performance/installation-template', permissionKey: 'installation_template' },
  { title: 'Redos', path: '/performance/redos', permissionKey: 'redos' },
  { title: 'SLA Settings', path: '/performance/sla-settings', permissionKey: 'sla_settings' },
  // Settings-style inputs: same permission as SLA Settings.
  { title: 'Static Data', path: '/performance/static-data', permissionKey: 'sla_settings' },
  { title: 'Sub Contractor Labor', path: '/performance/subcontractor-labor', permissionKey: 'sla_settings' },
];

/** Pages that no menu links to, but that open by address. */
const UNLISTED: Record<string, string> = {
  '/report/shop-status': 'shop_status',
  '/report/template-card': 'installation_template',
  '/report/installer-rates': 'installer_labor_costs_weekly',
};

/** Permission that opens a report page; undefined for pages that check access themselves. */
export const reportPermissionKey = (pathname: string): string | undefined => {
  const path = pathname.replace(/\/+$/, '');
  return UNLISTED[path] ?? [...REPORTS, ...PERFORMANCE_REPORTS].find((report) => report.path === path)?.permissionKey;
};
