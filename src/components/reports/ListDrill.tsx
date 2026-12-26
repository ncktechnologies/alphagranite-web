import { ReactNode, useMemo } from 'react';
import { Filter, X } from 'lucide-react';
import { useLocation, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { ListDrill, ListDrillContext, useListDrill } from '@/hooks/use-list-drill';
import { SessionStateScope } from '@/hooks/use-session-state';
import { DrillList, drillNotes } from '@/lib/report-drill';
import { countLabel } from '@/lib/time-in-stage';
import { useGetReportDrillQuery } from '@/store/api/reportTimeline';

const SCOPE = 'drill';

/** Each new visit from a report starts with no other filter; Back and a refresh keep the ones chosen since. */
function startVisit(visit: string) {
  try {
    if (sessionStorage.getItem(`${SCOPE}-visit`) === visit) return;
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(`${SCOPE}:`) || /^table-(state|search)-.*-drill$/.test(key)) sessionStorage.removeItem(key);
    }
    sessionStorage.setItem(`${SCOPE}-visit`, visit);
  } catch {
    // Storage unavailable: nothing was kept, so there is nothing to clear.
  }
}

/** Put around a list page's route: with ?drill= in the address the page shows only that figure's records. */
export function ListDrillScope({ children }: { children: ReactNode }) {
  const [searchParams] = useSearchParams();
  const key = searchParams.get('drill');
  return key ? <DrilledList key={key} drillKey={key}>{children}</DrilledList> : <>{children}</>;
}

function DrilledList({ drillKey, children }: { drillKey: string; children: ReactNode }) {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const count = searchParams.get('count');
  const visit = `${location.key} ${drillKey}`;
  useMemo(() => startVisit(visit), [visit]);
  const drill = useMemo<ListDrill>(
    () => ({ key: drillKey, clicked: count && Number.isFinite(Number(count)) ? Number(count) : null, clear: () => setSearchParams({}) }),
    [drillKey, count, setSearchParams],
  );
  return (
    <ListDrillContext.Provider value={drill}>
      <SessionStateScope.Provider value={SCOPE}>{children}</SessionStateScope.Provider>
    </ListDrillContext.Provider>
  );
}

/** Says that the list is limited to a report figure, why the counts differ if they do, and how to get out. */
export function ListDrillBanner({ list }: { list: DrillList }) {
  const drill = useListDrill();
  const { data: details, isError } = useGetReportDrillQuery({ drill: drill?.key ?? '', limit: 0 }, { skip: !drill });
  if (!drill) return null;
  const shown = details && (list === 'jobs' ? countLabel(details.job_count, 'job') : countLabel(details.fab_count, 'FAB'));
  return (
    <div role="status" data-testid="list-drill" className="mb-4 flex flex-wrap items-start gap-3 rounded-md border border-primary/40 bg-primary/5 px-4 py-3 text-sm text-secondary-foreground">
      <Filter className="mt-0.5 size-4 shrink-0 text-primary" />
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="font-medium">
          {details ? `Only the ${shown} behind: ${details.label}` : isError ? "This report figure can't be opened" : 'Only the records behind a report figure'}
        </p>
        {details && <p className="text-xs text-muted-foreground">From the {details.report} report. {details.period}.</p>}
        {details && drillNotes(details, list, drill.clicked).map((note) => <p key={note} className="text-xs">{note}</p>)}
      </div>
      <Button variant="outline" size="sm" onClick={drill.clear}>
        <X /> Show all {list === 'jobs' ? 'jobs' : 'FABs'}
      </Button>
    </div>
  );
}
