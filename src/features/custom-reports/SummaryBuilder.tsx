import { useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Filter, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { ColumnSelect } from './ColumnSelect';
import { newFilter } from './definition';
import { FilterEditor } from './FilterBuilder';
import {
  columnsFor, FUNCTIONS, groupTitle, MAX_GROUPS, MAX_MEASURES, measureTitle, newGroup, newMeasure, PERIODS, withFunction,
} from './summary';
import type { CatalogDataset, ColumnType, MeasureFunction, Period, ReportDefinition, ReportGroup, ReportMeasure } from './types';

interface PartProps {
  dataset: CatalogDataset;
  definition: ReportDefinition;
  onChange: (definition: ReportDefinition) => void;
}

function MoveButtons({ name, index, count, onMove }: { name: string; index: number; count: number; onMove: (to: number) => void }) {
  if (count < 2) return null;
  return (
    <>
      <Button type="button" variant="ghost" size="sm" mode="icon" className="size-7" aria-label={`Move ${name} up`} disabled={index === 0} onClick={() => onMove(index - 1)}><ArrowUp /></Button>
      <Button type="button" variant="ghost" size="sm" mode="icon" className="size-7" aria-label={`Move ${name} down`} disabled={index === count - 1} onClick={() => onMove(index + 1)}><ArrowDown /></Button>
    </>
  );
}

function moved<T>(items: T[], from: number, to: number): T[] {
  const next = [...items];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** What each row of the summary stands for. */
export function GroupBuilder({ dataset, definition, onChange }: PartProps) {
  const groups = definition.group_by;
  const setGroups = (next: ReportGroup[]) => onChange({ ...definition, group_by: next });
  const columnOf = (key: string) => dataset.columns.find((column) => column.key === key)!;
  const next = dataset.columns.find((column) => column.type === 'choice' && !groups.some((group) => group.column === column.key)) ?? dataset.columns[0];

  return (
    <div className="space-y-3">
      {!groups.length && <p className="text-sm text-muted-foreground">No groups: one row with the figures of everything.</p>}
      {groups.map((group, index) => {
        const replace = (change: ReportGroup) => setGroups(groups.map((item, at) => (at === index ? change : item)));
        return (
          <div key={group.key} role="group" aria-label={`Group ${index + 1}`} className="space-y-1.5 rounded-lg border p-2.5">
            <div className="flex items-center gap-1">
              <ColumnSelect
                columns={dataset.columns}
                value={group.column}
                label="Group column"
                onChange={(key) => replace({ ...newGroup(columnOf(key), definition), key: group.key })}
              />
              <MoveButtons name={groupTitle(group, dataset)} index={index} count={groups.length} onMove={(to) => setGroups(moved(groups, index, to))} />
              <Button type="button" variant="ghost" size="sm" mode="icon" className="size-7" aria-label={`Remove group ${groupTitle(group, dataset)}`} onClick={() => setGroups(groups.filter((_, at) => at !== index))}><X /></Button>
            </div>
            {columnOf(group.column).type === 'date' && (
              <Select value={group.by ?? 'day'} onValueChange={(by) => replace({ ...group, by: by as Period })}>
                <SelectTrigger aria-label="Group dates by"><SelectValue /></SelectTrigger>
                <SelectContent>{PERIODS.map((period) => <SelectItem key={period.value} value={period.value}>{period.label}</SelectItem>)}</SelectContent>
              </Select>
            )}
          </div>
        );
      })}
      {groups.length < MAX_GROUPS && (
        <Button type="button" variant="outline" className="w-full" onClick={() => setGroups([...groups, newGroup(next, definition)])}><Plus /> Add group</Button>
      )}
    </div>
  );
}

/** The figures worked out for each group. */
export function MeasureBuilder({ dataset, definition, operators, onChange }: PartProps & { operators: Record<ColumnType, string[]> }) {
  const { measures } = definition;
  // One figure is open at a time: a report can have twenty.
  const [open, setOpen] = useState<string | null>(null);
  const add = () => {
    const measure = newMeasure(addable ? 'sum' : 'count', addable?.key ?? null, definition);
    setMeasures([...measures, measure]);
    setOpen(measure.key);
  };
  const setMeasures = (next: ReportMeasure[]) => onChange({ ...definition, measures: next });
  const addable = columnsFor(dataset, 'sum').find((column) => column.adds_up && !measures.some((item) => item.column === column.key));

  return (
    <div className="space-y-2">
      {!measures.length && <p className="text-sm text-muted-foreground">Add at least one figure to see the report.</p>}
      {measures.map((measure, index) => {
        const replace = (change: ReportMeasure) => setMeasures(measures.map((item, at) => (at === index ? change : item)));
        const title = measureTitle(measure, dataset);
        const shown = open === measure.key;
        return (
          <div key={measure.key} role="group" aria-label={`Figure ${index + 1}`} className="rounded-lg border px-2.5 py-1.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-expanded={shown}
                aria-label={`Change figure ${title}`}
                className="flex min-w-0 flex-1 items-center gap-2 py-1 text-start text-sm"
                onClick={() => setOpen(shown ? null : measure.key)}
              >
                <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', !shown && '-rotate-90')} />
                <span className="truncate" title={title}>{title}</span>
                {measure.where && <Filter className="size-3.5 shrink-0 text-muted-foreground" aria-label="Only some rows" />}
              </button>
              <MoveButtons name={title} index={index} count={measures.length} onMove={(to) => setMeasures(moved(measures, index, to))} />
              <Button type="button" variant="ghost" size="sm" mode="icon" className="size-7" aria-label={`Remove figure ${title}`} onClick={() => setMeasures(measures.filter((_, at) => at !== index))}><X /></Button>
            </div>
            {shown && (
              <div className="space-y-1.5 pb-1.5 pt-1">
                <Select value={measure.function} onValueChange={(name) => replace(withFunction(measure, name as MeasureFunction, dataset))}>
                  <SelectTrigger aria-label="Kind of figure"><SelectValue /></SelectTrigger>
                  <SelectContent>{FUNCTIONS.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
                </Select>
                <div className="flex">
                  <ColumnSelect
                    columns={columnsFor(dataset, measure.function)}
                    value={measure.column}
                    label="Figure column"
                    none={measure.function === 'count' ? 'All rows' : undefined}
                    onNone={() => replace({ ...measure, column: null })}
                    onChange={(column) => replace({ ...measure, column })}
                  />
                </div>
                <Input
                  aria-label="Heading"
                  maxLength={60}
                  placeholder={measureTitle({ ...measure, label: null }, dataset)}
                  value={measure.label ?? ''}
                  onChange={(event) => replace({ ...measure, label: event.target.value })}
                />
                {measure.where ? (
                  <div className="space-y-1.5 pt-1">
                    <p className="text-xs font-medium">Only count rows where</p>
                    <FilterEditor
                      name={`Condition of figure ${index + 1}`}
                      dataset={dataset}
                      operators={operators}
                      filter={measure.where}
                      onChange={(where) => replace({ ...measure, where })}
                      onRemove={() => replace({ ...measure, where: null })}
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                    onClick={() => replace({ ...measure, where: newFilter(dataset.columns.find((column) => column.type === 'choice') ?? dataset.columns[0], operators) })}
                  >
                    Only count some rows
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
      {measures.length < MAX_MEASURES && (
        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={add}
        >
          <Plus /> Add figure
        </Button>
      )}
    </div>
  );
}
