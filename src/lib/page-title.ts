/**
 * Browser tab titles: `<Record> – <Page> | Odyssey`.
 *
 * Examples: `FAB 15961 · Smith Kitchen – Drafting | Odyssey`,
 * `Job 21076 · Smith Kitchen – Job Details | Odyssey`, `Shop Planning | Odyssey`.
 *
 * The record comes first so it is still readable when the tab is narrow.
 */

export const APP_TITLE = 'Odyssey';

export interface PageTitleParts {
  /** What is open, e.g. `FAB 15961 · Smith Kitchen`. */
  record?: string | null;
  /** The page name, e.g. `Drafting`. */
  page?: string | null;
}

const clean = (value?: string | number | null) =>
  value === null || value === undefined ? '' : String(value).replace(/\s+/g, ' ').trim();

export function formatPageTitle({ record, page }: PageTitleParts = {}): string {
  const head = [clean(record), clean(page)].filter(Boolean).join(' – ');
  return head ? `${head} | ${APP_TITLE}` : APP_TITLE;
}

export type RecordKind = 'fab' | 'job';

/** `FAB 15961 · Smith Kitchen`; the name is left out when it is unknown. */
export function recordLabel(
  kind: RecordKind,
  number?: string | number | null,
  name?: string | null,
): string {
  const prefix = kind === 'fab' ? 'FAB' : 'Job';
  const id = clean(number);
  const label = clean(name);
  if (!id && !label) return '';
  return [id ? `${prefix} ${id}` : prefix, label].filter(Boolean).join(' · ');
}

export interface RouteTitleRule {
  /** Route pattern as written in `app-routing-setup.tsx`. */
  path: string;
  /** Page name shown after the record. */
  page: string;
  /** The record the page shows, with the route param that holds its id. */
  record?: { kind: RecordKind; param: string };
}

const fab = (param = 'id') => ({ kind: 'fab' as const, param });
const job = (param = 'job_id') => ({ kind: 'job' as const, param });

/** One entry per route of the app. `page-title.test.ts` fails when a route is missing here. */
export const ROUTE_TITLES: RouteTitleRule[] = [
  { path: '/', page: 'Dashboard' },

  // Settings
  { path: '/settings/profile', page: 'Profile' },
  { path: '/settings/roles', page: 'Roles & Permissions' },
  { path: '/settings/notifications', page: 'Notifications' },
  { path: '/settings/permissions', page: 'Permissions' },
  { path: '/settings/stone-types', page: 'Stone Types & Colors' },

  // Workspace
  { path: '/accounts', page: 'Accounts' },
  { path: '/employees', page: 'Employees' },
  { path: '/departments', page: 'Departments' },
  { path: '/departments/:id', page: 'Department' },

  // Jobs
  { path: '/job', page: 'Job Widgets' },
  { path: '/create-jobs', page: 'Manage Jobs' },
  { path: '/job/details/:job_id', page: 'Job Details', record: job() },
  { path: '/status-job-report', page: 'Job Status' },
  { path: '/need-to-invoice', page: 'Need to Invoice' },
  { path: '/sales', page: 'View All Fabs' },
  { path: '/sales/new-fab-id', page: 'New FAB' },
  { path: '/sales/:id', page: 'FAB Details', record: fab() },
  { path: '/sales/edit/:id', page: 'Edit FAB', record: fab() },

  // Stage widgets
  { path: '/job/templating', page: 'Template Scheduling' },
  { path: '/job/templating/:id', page: 'Template Scheduling', record: fab() },
  { path: '/job/templating-technician', page: 'Templating' },
  { path: '/job/templating-details/:id', page: 'Templating', record: fab() },
  { path: '/job/predraft', page: 'Pre-Draft Review' },
  { path: '/job/predraft/:id', page: 'Pre-Draft Review', record: fab() },
  { path: '/job/draft', page: 'Drafting' },
  { path: '/job/draft/:id', page: 'Drafting', record: fab() },
  { path: '/job/draft-review', page: 'SCT' },
  { path: '/job/draft-review/:id', page: 'SCT', record: fab() },
  { path: '/job/revision', page: 'Revisions' },
  { path: '/job/revision/:id', page: 'Revisions', record: fab() },
  { path: '/job/slab-smith', page: 'SlabSmith' },
  { path: '/job/slab-smith/:id', page: 'SlabSmith', record: fab() },
  { path: '/job/cost-of-stone', page: 'Cost of Stone' },
  { path: '/job/final-programming', page: 'Final Programming' },
  { path: '/job/final-programming/:id', page: 'Final Programming', record: fab() },
  { path: '/job/cnc', page: 'CNC Programming' },
  { path: '/job/cnc/:id', page: 'CNC Programming', record: fab() },
  { path: '/job/cut-list', page: 'Cut List' },
  { path: '/job/cut-list/:id', page: 'Cut List', record: fab() },
  { path: '/job/resurfacing', page: 'Resurfacing' },
  { path: '/job/resurfacing/:id', page: 'Resurfacing', record: fab() },
  { path: '/job/install-to-schedule', page: 'Install To Schedule' },
  { path: '/job/install-to-schedule/:id', page: 'Install To Schedule', record: fab() },
  { path: '/job/install-scheduled', page: 'Install Scheduled' },
  { path: '/job/install-scheduled/:id', page: 'Install Scheduled', record: fab() },

  // Shop
  { path: '/shop', page: 'Shop Planning' },
  { path: '/shop/settings', page: 'Shop Settings' },
  { path: '/shop/calendar', page: 'Shop Plan' },
  { path: '/shop/create-plan', page: 'Create Cut Plan' },
  { path: '/shop/auto-schedule', page: 'Auto Schedule' },
  { path: '/planning-status', page: 'Shop Status' },
  { path: '/shop/fab/:fabId', page: 'Shop Status', record: fab('fabId') },
  { path: '/revision', page: 'Shop Revision' },
  { path: '/revision/:fabId', page: 'Shop Revision', record: fab('fabId') },
  { path: '/resurfacing-status', page: 'Resurfacing Status' },
  { path: '/resurfacing-status/:id', page: 'Resurfacing Status', record: fab() },

  // Reports
  { path: '/report', page: 'Reports' },
  { path: '/report/custom', page: 'Custom Reports' }, // custom reports (M7)
  { path: '/report/custom/help', page: 'Custom Reports Help' }, // custom reports (M7)
  { path: '/report/custom/start', page: 'New Custom Report' }, // custom reports (M7)
  { path: '/report/custom/new', page: 'New Custom Report' }, // custom reports (M7)
  { path: '/report/custom/:reportId', page: 'Custom Report' }, // custom reports (M7)
  { path: '/report/custom/:reportId/edit', page: 'Edit Custom Report' }, // custom reports (M7)
  { path: '/report/installer-rates', page: 'Installer Rates' },
  { path: '/report/completed-work', page: 'Completed Work by Department' },
  { path: '/report/weekly-fabrication-cost', page: 'Shop Labor Costs - Weekly' },
  { path: '/report/weekly-installer-cost', page: 'Installer Labor Costs - Weekly - Alpha Granite' },
  { path: '/report/weekly-installer-cost-subs', page: 'Installer Labor Costs - Weekly - Subs' },
  { path: '/report/weekly-installer-cost-combined', page: 'Installer Labor Costs - Weekly - Combined' },
  { path: '/report/install-performance', page: 'Install Performance' },
  { path: '/report/shop-status', page: 'Shop Status Report' },
  { path: '/report/turnaround-times', page: 'Turnaround Times' },
  { path: '/report/time-in-stage', page: 'Time in Stage' },
  { path: '/report/sla-delays', page: 'SLA Delays' },
  { path: '/report/monthly-cut-completion', page: 'Shop Cut Completion - Monthly' },
  { path: '/report/daily-install-completion', page: 'Install Completion' },
  { path: '/report/monthly-install-completion', page: 'Install Completion - Monthly' },
  { path: '/report/weekly-trends', page: 'Install & Template Trends' },
  { path: '/report/template-card', page: 'Employee Productivity Report' },
  { path: '/report/owner-overview', page: 'Stage Status' },
  { path: '/report/redo-analysis', page: 'Redo Analysis' },
  { path: '/report/service-level', page: 'Service Level' },
  { path: '/report/shop-production-summary', page: 'Shop Production Summary' },
  { path: '/report/daily-completion', page: 'Completion Report' },
  { path: '/report/report-revision', page: 'Revision Analysis' },

  // Performance
  { path: '/performance', page: 'Performance' },
  { path: '/performance/redos', page: 'Redos' },
  { path: '/performance/installation-template', page: 'Installation & Template' },
  { path: '/performance/sla-settings', page: 'SLA Settings' },
  { path: '/performance/static-data', page: 'Static Data' },
  { path: '/performance/subcontractor-labor', page: 'Sub Contractor Labor' },

  // Operators, templaters, installers
  { path: '/operator/dashboard', page: 'Operator Dashboard' },
  { path: '/operator/task/:jobId', page: 'Operator Task' },
  { path: '/jobs/:job_id/templater/timer', page: 'Templater Timer', record: job() },
  { path: '/jobs/:job_id/installer/timer', page: 'Installer Timer', record: job() },

  { path: '/audit', page: 'Audit Logs' },

  // Signed-out and error pages
  { path: '/auth/signin', page: 'Sign in' },
  { path: '/auth/signup', page: 'Sign up' },
  { path: '/auth/reset-password', page: 'Reset password' },
  { path: '/auth/forgot-password', page: 'Forgot password' },
  { path: '/auth/update-profile', page: 'Complete your profile' },
  { path: '/auth/otp-verify', page: 'Verify code' },
  { path: '/error/404', page: 'Page not found' },
  { path: '/error/500', page: 'Something went wrong' },
];

const normalizePath = (path: string) => {
  const withSlash = path.startsWith('/') ? path : `/${path}`;
  const trimmed = withSlash.replace(/\/+$/, '');
  return trimmed || '/';
};

const segmentsOf = (path: string) => normalizePath(path).split('/').filter(Boolean);

export interface ResolvedRouteTitle {
  page: string;
  record?: { kind: RecordKind; id: string };
}

/**
 * Finds the title rule for a URL path. A fixed route (`/sales/new-fab-id`) wins over
 * a route with a parameter (`/sales/:id`), the same way the router picks them.
 */
export function resolveRouteTitle(
  pathname: string,
  rules: RouteTitleRule[] = ROUTE_TITLES,
): ResolvedRouteTitle | null {
  const target = segmentsOf(pathname);
  let best: { rule: RouteTitleRule; params: Record<string, string>; fixed: number } | null = null;

  for (const rule of rules) {
    const pattern = segmentsOf(rule.path);
    if (pattern.length !== target.length) continue;
    const params: Record<string, string> = {};
    let fixed = 0;
    const matches = pattern.every((segment, index) => {
      if (segment.startsWith(':')) {
        params[segment.slice(1)] = decodeURIComponent(target[index]);
        return true;
      }
      fixed += 1;
      return segment === target[index];
    });
    if (matches && (!best || fixed > best.fixed)) best = { rule, params, fixed };
  }

  if (!best) return null;
  const { rule, params } = best;
  const id = rule.record ? params[rule.record.param] : undefined;
  return {
    page: rule.page,
    ...(rule.record && id ? { record: { kind: rule.record.kind, id } } : {}),
  };
}

export interface RouteRecordData {
  /** Number people know the record by: the FAB ID, or the job number. */
  number?: string | number | null;
  /** Job name, which is how staff recognise the job (customer, address). */
  name?: string | null;
}

/**
 * The full tab title for a URL. `data` is what has been loaded about the record so far;
 * until then a FAB shows its id from the URL, and a job shows the page name only
 * (the id in a job URL is not the job number).
 */
export function pageTitleForRoute(
  pathname: string,
  data?: RouteRecordData | null,
  override?: PageTitleParts | null,
): string {
  const resolved = resolveRouteTitle(pathname);
  let record = '';
  if (resolved?.record) {
    const { kind, id } = resolved.record;
    const number = data?.number ?? (kind === 'fab' ? id : null);
    record = recordLabel(kind, number, data?.name);
  }
  return formatPageTitle({
    record: override?.record ?? record,
    page: override?.page ?? resolved?.page,
  });
}
