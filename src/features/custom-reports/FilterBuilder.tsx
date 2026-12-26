import { ChevronDown, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Command, CommandCheck, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useGetCustomReportChoicesQuery } from './api';
import { columnGroups, filterProblem, inputKind, MAX_FILTERS, newFilter, operatorLabel, withOperator } from './definition';
import type { CatalogColumn, CatalogDataset, ColumnType, ReportDefinition, ReportFilter } from './types';

interface ValueProps {
  dataset: string;
  column: CatalogColumn;
  filter: ReportFilter;
  onChange: (filter: ReportFilter) => void;
}

function ChoicesInput({ dataset, column, filter, onChange }: ValueProps) {
  const { data: choices, isLoading, isError } = useGetCustomReportChoicesQuery({ dataset, column: column.key });
  const chosen = Array.isArray(filter.value) ? filter.value : [];
  const labelOf = (value: string) => choices?.find((choice) => choice.value === value)?.label ?? value;
  // A saved value that no longer occurs stays in the list, so it can be taken out.
  const options = [
    ...chosen.filter((value) => choices && !choices.some((choice) => choice.value === value)).map((value) => ({ value, label: value })),
    ...(choices ?? []),
  ];
  const summary = chosen.length > 2 ? `${chosen.length} chosen` : chosen.map(labelOf).join(', ');
  const toggle = (value: string) =>
    onChange({ ...filter, value: chosen.includes(value) ? chosen.filter((item) => item !== value) : [...chosen, value] });

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" className="w-full justify-between font-normal" aria-label={`Values for ${column.label}`}>
          <span className="truncate">{summary || 'Choose values'}</span>
          <ChevronDown />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[280px] p-0" align="start">
        <Command>
          <CommandInput placeholder="Find a value" />
          <CommandList>
            <CommandEmpty>{isLoading ? 'Loading…' : isError ? 'The values could not be loaded.' : 'No value found.'}</CommandEmpty>
            <CommandGroup>
              {options.map(({ value, label }) => (
                <CommandItem key={value} value={value} keywords={[label]} onSelect={() => toggle(value)}>
                  {label}
                  {chosen.includes(value) && <CommandCheck />}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

const asInput = (value: ReportFilter['value']) => (value === null || value === undefined || Array.isArray(value) ? '' : String(value));

function FilterValueInput(props: ValueProps) {
  const { column, filter, onChange } = props;
  const kind = inputKind(column.type, filter.operator);
  if (kind === 'none') return null;
  if (kind === 'choices') return <ChoicesInput {...props} />;

  const type = kind.startsWith('date') ? 'date' : kind === 'text' ? 'text' : 'number';
  const field = (key: 'value' | 'value_to', label: string) => (
    <Input
      type={type}
      step={kind === 'days' ? 1 : 'any'}
      min={kind === 'days' ? 1 : undefined}
      maxLength={200}
      aria-label={label}
      value={asInput(filter[key])}
      onChange={(event) => onChange({ ...filter, [key]: event.target.value })}
    />
  );
  if (kind.endsWith('_range')) {
    // Two date boxes don't fit next to each other in the side panel.
    return (
      <div className={kind === 'date_range' ? 'space-y-1.5' : 'flex items-center gap-1.5'}>
        {field('value', `${column.label} from`)}
        <span className="text-xs text-muted-foreground">and</span>
        {field('value_to', `${column.label} to`)}
      </div>
    );
  }
  if (kind === 'days') {
    return <div className="flex items-center gap-2">{field('value', `Days for ${column.label}`)}<span className="text-sm">days</span></div>;
  }
  return field('value', `Value for ${column.label}`);
}

interface FilterBuilderProps {
  dataset: CatalogDataset;
  operators: Record<ColumnType, string[]>;
  definition: ReportDefinition;
  onChange: (definition: ReportDefinition) => void;
}

/** The report's filters. A row has to match all of them. */
export function FilterBuilder({ dataset, operators, definition, onChange }: FilterBuilderProps) {
  const { filters } = definition;
  const setFilters = (next: ReportFilter[]) => onChange({ ...definition, filters: next });
  const replace = (index: number, filter: ReportFilter) => setFilters(filters.map((item, at) => (at === index ? filter : item)));
  const byKey = (key: string) => dataset.columns.find((column) => column.key === key);

  return (
    <div className="space-y-3">
      {!filters.length && <p className="text-sm text-muted-foreground">No filters: every row is shown.</p>}
      {filters.map((filter, index) => {
        const column = byKey(filter.column);
        if (!column) return null;
        const problem = filterProblem(filter, column.type);
        return (
          <div key={index} role="group" aria-label={`Filter ${index + 1}`} className="space-y-1.5 rounded-lg border p-2.5">
            <div className="flex items-center gap-1">
              <Select value={column.key} onValueChange={(key) => replace(index, newFilter(byKey(key)!, operators))}>
                <SelectTrigger aria-label="Filter column" className="min-w-0 flex-1"><SelectValue /></SelectTrigger>
                <SelectContent className="max-h-80">
                  {columnGroups(dataset.columns).map(({ group, columns }) => (
                    <SelectGroup key={group}>
                      <SelectLabel>{group}</SelectLabel>
                      {columns.map((item) => <SelectItem key={item.key} value={item.key}>{item.label}</SelectItem>)}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button" variant="ghost" size="sm" mode="icon" className="size-7" aria-label={`Remove the ${column.label} filter`}
                onClick={() => setFilters(filters.filter((_, at) => at !== index))}
              >
                <X />
              </Button>
            </div>
            <Select value={filter.operator} onValueChange={(operator) => replace(index, withOperator(filter, column.type, operator))}>
              <SelectTrigger aria-label="Filter condition"><SelectValue /></SelectTrigger>
              <SelectContent className="max-h-80">
                {operators[column.type].map((operator) => (
                  <SelectItem key={operator} value={operator}>{operatorLabel(operator)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FilterValueInput dataset={dataset.key} column={column} filter={filter} onChange={(next) => replace(index, next)} />
            {problem && <p className="text-xs text-muted-foreground">{problem}. Not applied yet.</p>}
          </div>
        );
      })}
      {filters.length < MAX_FILTERS && (
        <Button type="button" variant="outline" className="w-full" onClick={() => setFilters([...filters, newFilter(dataset.columns[0], operators)])}>
          <Plus /> Add filter
        </Button>
      )}
    </div>
  );
}
