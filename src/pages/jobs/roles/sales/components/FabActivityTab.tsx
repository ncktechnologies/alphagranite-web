// The Activity tab of a FAB's details page (SOW M4 T3): everything that happened
// to the FAB, newest first: holds, stage moves, edits, scheduling, shop plans,
// revisions, timers and notes. The wording lives in src/lib/fab-activity.ts.
import { useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowUpDown,
  CalendarDays,
  CirclePause,
  CirclePlay,
  DollarSign,
  Factory,
  MessageSquareText,
  MoveRight,
  Paperclip,
  Pencil,
  PlusCircle,
  RotateCcw,
  Timer,
  type LucideIcon,
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardHeading, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { auditDiffRows, fieldLabel } from '@/lib/audit-log';
import {
  activityByline,
  activityFootnote,
  activityTitle,
  activityTypeChips,
  activityTypeMeta,
  groupActivityByDay,
  type ActivityTone,
  type ActivityTypeMeta,
  type FabActivityEvent,
} from '@/lib/fab-activity';
import { useGetFabActivityQuery } from '@/store/api/audit';

const PAGE_SIZE = 200;
// The most the API sends in one answer.
const MAX_EVENTS = 1000;

const ICONS: Record<ActivityTypeMeta['icon'], LucideIcon> = {
  pause: CirclePause,
  play: CirclePlay,
  stage: MoveRight,
  edit: Pencil,
  calendar: CalendarDays,
  shop: Factory,
  revision: RotateCcw,
  cost: DollarSign,
  archive: Archive,
  timer: Timer,
  note: MessageSquareText,
  file: Paperclip,
  created: PlusCircle,
};

const TONES: Record<ActivityTone, string> = {
  neutral: 'bg-muted text-muted-foreground border-border',
  warning: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900',
  success: 'bg-green-100 text-green-800 border-green-200 dark:bg-green-950/60 dark:text-green-300 dark:border-green-900',
  info: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-900',
  danger: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-900',
};

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
        active
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-border bg-background text-secondary-foreground hover:bg-accent',
      )}
    >
      {children}
    </button>
  );
}

/** What changed in one event: a before/after table for people who may see values, otherwise the field names. */
function ActivityChanges({ event }: { event: FabActivityEvent }) {
  const rows = auditDiffRows(event.details?.changes, event.details?.table ?? (event.type === 'hold' ? 'fabs' : undefined));
  if (rows.length > 0) {
    return (
      <div className="mt-2 overflow-x-auto rounded-md border border-border">
        <table className="w-full text-xs">
          <thead className="bg-muted/60 text-muted-foreground">
            <tr>
              <th className="px-3 py-1.5 text-left font-medium">Field</th>
              <th className="px-3 py-1.5 text-left font-medium">Before</th>
              <th className="px-3 py-1.5 text-left font-medium">After</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.field} className="border-t border-border align-top">
                <td className="px-3 py-1.5 font-medium text-foreground whitespace-nowrap">{row.label}</td>
                <td className="px-3 py-1.5 text-muted-foreground break-words">{row.before}</td>
                <td className="px-3 py-1.5 text-foreground break-words">{row.after}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  const fields = Array.isArray(event.details?.fields) ? event.details.fields : [];
  // A hold or a stage move already says what changed in its headline.
  if (fields.length === 0 || event.type === 'hold' || event.type === 'stage') return null;
  return (
    <p className="mt-1 text-xs text-muted-foreground">
      Changed: {fields.map((field) => fieldLabel(field)).join(', ')}
    </p>
  );
}

function ActivityItem({ event, isLast }: { event: FabActivityEvent; isLast: boolean }) {
  const meta = activityTypeMeta(event);
  const Icon = ICONS[meta.icon] ?? Pencil;
  const byline = activityByline(event, { withDate: false });
  const footnote = activityFootnote(event);

  return (
    <li className="relative flex gap-3 pb-5 last:pb-0">
      {!isLast && <span aria-hidden className="absolute left-4 top-8 bottom-0 w-px -translate-x-1/2 bg-border" />}
      <span
        className={cn('relative z-[1] flex size-8 shrink-0 items-center justify-center rounded-full border', TONES[meta.tone])}
        title={meta.label}
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="text-sm font-medium text-foreground whitespace-pre-wrap break-words">{activityTitle(event)}</p>
        {byline && <p className="text-xs text-secondary-foreground break-words">{byline}</p>}
        <ActivityChanges event={event} />
        {footnote && <p className="mt-1 text-xs italic text-muted-foreground">{footnote}</p>}
      </div>
    </li>
  );
}

export function FabActivityTab({ fabId }: { fabId: number }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [order, setOrder] = useState<'desc' | 'asc'>('desc');
  const [limit, setLimit] = useState(PAGE_SIZE);

  const { data, isLoading, isFetching, isError, refetch } = useGetFabActivityQuery(
    { fab_id: fabId, types: selected.length ? selected.join(',') : undefined, order, limit },
    { refetchOnMountOrArgChange: true },
  );

  const chips = activityTypeChips(data?.types, data?.counts);
  const allCount = chips.reduce((sum, chip) => sum + chip.count, 0);
  const days = groupActivityByDay(data?.events ?? []);
  const shown = data?.events.length ?? 0;
  const total = data?.total ?? 0;

  const toggleType = (type: string) => {
    setLimit(PAGE_SIZE);
    setSelected((current) => (current.includes(type) ? current.filter((t) => t !== type) : [...current, type]));
  };

  return (
    <Card>
      <CardHeader className="border-b py-4">
        <CardHeading>
          <CardTitle>Activity</CardTitle>
          <p className="text-sm text-muted-foreground mt-1">
            Everything that has happened to this FAB: holds, stage moves, edits, scheduling, timers, notes and files.
          </p>
        </CardHeading>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setOrder((current) => (current === 'desc' ? 'asc' : 'desc'))}
          className="flex items-center gap-2"
        >
          <ArrowUpDown className="h-4 w-4" />
          {order === 'desc' ? 'Newest first' : 'Oldest first'}
        </Button>
      </CardHeader>
      <CardContent className="pt-4 space-y-4">
        {chips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Show these kinds of activity">
            <Chip
              active={selected.length === 0}
              onClick={() => {
                setLimit(PAGE_SIZE);
                setSelected([]);
              }}
            >
              All <span className="opacity-70">{allCount}</span>
            </Chip>
            {chips.map((chip) => (
              <Chip key={chip.type} active={selected.includes(chip.type)} onClick={() => toggleType(chip.type)}>
                {chip.label} <span className="opacity-70">{chip.count}</span>
              </Chip>
            ))}
          </div>
        )}

        {isLoading ? (
          <div className="space-y-4">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="flex gap-3">
                <Skeleton className="size-8 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </div>
            ))}
          </div>
        ) : isError ? (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>The activity could not be loaded</AlertTitle>
            <AlertDescription>
              <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                <span>Check your connection and try again.</span>
                <Button size="sm" variant="outline" onClick={() => refetch()}>
                  Try again
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        ) : days.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {selected.length ? 'Nothing of this kind has happened on this FAB yet.' : 'Nothing has been recorded for this FAB yet.'}
          </p>
        ) : (
          <div className={cn('space-y-6', isFetching && 'opacity-60 transition-opacity')}>
            {days.map((day) => (
              <section key={day.key}>
                <h4 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{day.label}</h4>
                <ol>
                  {day.events.map((event, index) => (
                    <ActivityItem key={event.id} event={event} isLast={index === day.events.length - 1} />
                  ))}
                </ol>
              </section>
            ))}
          </div>
        )}

        {!isLoading && !isError && total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
            <span>
              Showing {shown} of {total} {total === 1 ? 'event' : 'events'}
              {data && !data.can_see_values ? ' · Before and after values are shown to people with access to the Audit Log.' : ''}
            </span>
            {shown < total && limit < MAX_EVENTS && (
              <Button size="sm" variant="outline" disabled={isFetching} onClick={() => setLimit((current) => Math.min(current + PAGE_SIZE, MAX_EVENTS))}>
                {isFetching ? 'Loading…' : 'Show more'}
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
