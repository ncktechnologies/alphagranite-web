// Shop Plan calendar: workstation filter with the machines listed under their shop activity.
// Ticking a heading ("All CNC") selects or clears every machine under it; machines can still be
// ticked one by one. The tick-box rules live in @/lib/workstation-filter-groups.
import { useMemo, useState } from 'react';
import { Check, ChevronDown, Minus } from 'lucide-react';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import {
  type GroupCheckState,
  type WorkstationActivityGroup,
  type WorkstationOption,
  buildWorkstationFilterGroups,
  groupCheckState,
  hasActivityHeadings,
  searchWorkstationFilterGroups,
  toggleWorkstation,
  toggleWorkstationGroup,
  workstationFilterLabel,
} from '@/lib/workstation-filter-groups';

interface ShopCalendarWorkstationFilterProps {
  /** The machines to list (the calendar's active workstations). */
  options: WorkstationOption[];
  /** Shop activity headings from GET /workstation/by-activity; without them the list is plain. */
  activityGroups: WorkstationActivityGroup[] | null | undefined;
  /** Selected workstation ids; empty means all workstations. */
  selected: string[];
  onChange: (next: string[]) => void;
}

function TickBox({ state }: { state: GroupCheckState }) {
  return (
    <div
      className={cn(
        'flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-input-hover',
        state !== 'none' && 'border-primary bg-primary text-primary-foreground',
      )}
    >
      {state === 'all' && <Check className="size-3!" />}
      {state === 'some' && <Minus className="size-3!" />}
    </div>
  );
}

export function ShopCalendarWorkstationFilter({
  options,
  activityGroups,
  selected,
  onChange,
}: ShopCalendarWorkstationFilterProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const groups = useMemo(() => buildWorkstationFilterGroups(options, activityGroups), [options, activityGroups]);
  const showHeadings = hasActivityHeadings(groups);
  const visibleGroups = useMemo(() => searchWorkstationFilterGroups(groups, search), [groups, search]);
  const label = workstationFilterLabel(groups, selected);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setSearch('');
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          title={selected.length > 0 ? label : undefined}
          className={cn(
            'flex h-9 min-w-[140px] max-w-[200px] items-center justify-between gap-2 rounded-lg border bg-background px-3 text-sm shadow-xs shadow-black/[0.03] transition-colors hover:border-input-hover focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/25',
            selected.length ? 'border-primary-light/70 bg-primary-soft/60 text-primary-accent font-medium' : 'border-input text-text',
          )}
        >
          <span className="truncate">{label}</span>
          <ChevronDown className="size-4 shrink-0 opacity-60" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[260px] p-0" align="start">
        {/* Filtering is done by searchWorkstationFilterGroups so headings stay above their machines. */}
        <Command shouldFilter={false}>
          <CommandInput placeholder="Search workstations…" value={search} onValueChange={setSearch} />
          {/* Taller than the plain list so several shop activities are visible at once. */}
          <CommandList className={cn(showHeadings && 'max-h-[min(420px,55vh)]')}>
            <CommandEmpty>No workstations found.</CommandEmpty>
            {visibleGroups.length > 0 && (
              <CommandGroup>
                {visibleGroups.map(({ group, options: machines, key, label: heading }) => {
                  const state = groupCheckState(group, selected);
                  const picked = group.options.filter((o) => selected.includes(o.id)).length;
                  return (
                    <div
                      key={key}
                      role="group"
                      aria-label={showHeadings ? heading : undefined}
                      className={cn(showHeadings && 'mt-1 first:mt-0')}
                    >
                      {showHeadings && (
                        <CommandItem
                          value={`group:${key}`}
                          aria-checked={state === 'some' ? 'mixed' : state === 'all'}
                          onSelect={() => onChange(toggleWorkstationGroup(group, selected))}
                          className="font-semibold"
                        >
                          <TickBox state={state} />
                          <span className="truncate">{heading}</span>
                          <span className="ms-auto shrink-0 text-xs font-normal tabular-nums text-muted-foreground">
                            {state === 'some' ? `${picked} of ${group.options.length}` : group.options.length}
                          </span>
                        </CommandItem>
                      )}
                      {machines.map((machine) => {
                        const isSelected = selected.includes(machine.id);
                        return (
                          <CommandItem
                            key={machine.id}
                            value={`workstation:${machine.id}`}
                            aria-checked={isSelected}
                            onSelect={() => onChange(toggleWorkstation(machine.id, selected))}
                            className={cn(showHeadings && 'ps-7')}
                          >
                            <TickBox state={isSelected ? 'all' : 'none'} />
                            <span className="truncate">{machine.name}</span>
                          </CommandItem>
                        );
                      })}
                    </div>
                  );
                })}
              </CommandGroup>
            )}
          </CommandList>
          {selected.length > 0 && (
            <div className="border-t border-border p-1.5">
              <button
                type="button"
                onClick={() => onChange([])}
                className="w-full rounded-md px-2 py-1.5 text-start text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                Clear selection
              </button>
            </div>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  );
}
