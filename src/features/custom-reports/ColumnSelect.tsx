import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Command, CommandCheck, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { columnGroups } from './definition';
import type { CatalogColumn } from './types';

interface ColumnSelectProps {
  columns: CatalogColumn[];
  value: string | null;
  label: string;
  /** Text of a first entry that means "no column". */
  none?: string;
  onChange: (key: string) => void;
  onNone?: () => void;
}

/** Picks one column, with a search box: a data set can have more than 80. */
export function ColumnSelect({ columns, value, label, none, onChange, onNone }: ColumnSelectProps) {
  const [open, setOpen] = useState(false);
  const chosen = columns.find((column) => column.key === value);
  const choose = (action: () => void) => {
    setOpen(false);
    action();
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" className="h-11 min-w-0 flex-1 justify-between px-3.5 font-normal" aria-label={label}>
          <span className="truncate">{chosen?.label ?? none ?? 'Choose a column'}</span>
          <ChevronDown />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[290px] p-0" align="start">
        <Command>
          <CommandInput placeholder="Find a column" />
          <CommandList>
            <CommandEmpty>No column found.</CommandEmpty>
            {none && onNone && (
              <CommandGroup>
                <CommandItem value={none} onSelect={() => choose(onNone)}>{none}{!chosen && <CommandCheck />}</CommandItem>
              </CommandGroup>
            )}
            {columnGroups(columns).map(({ group, columns: items }) => (
              <CommandGroup key={group} heading={group}>
                {items.map((column) => (
                  <CommandItem key={column.key} value={`${column.label} ${group}`} onSelect={() => choose(() => onChange(column.key))}>
                    {column.label}
                    {column.key === value && <CommandCheck />}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
