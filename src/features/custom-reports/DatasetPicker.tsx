import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Command, CommandCheck, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { CatalogDataset } from './types';

/** Chooses what the report is about. */
export function DatasetPicker({ datasets, value, onChange }: { datasets: CatalogDataset[]; value: CatalogDataset; onChange: (dataset: CatalogDataset) => void }) {
  const [open, setOpen] = useState(false);
  const groups = [...new Set(datasets.map((dataset) => dataset.group))];
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" className="h-11 w-full justify-between px-3.5 font-normal" aria-label="Data">
          <span className="truncate">{value.label}</span>
          <ChevronDown />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[340px] p-0" align="start">
        <Command>
          <CommandInput placeholder="Find data" />
          <CommandList className="max-h-[420px]">
            <CommandEmpty>Nothing found.</CommandEmpty>
            {groups.map((group) => (
              <CommandGroup key={group} heading={group}>
                {datasets.filter((dataset) => dataset.group === group).map((dataset) => (
                  <CommandItem
                    key={dataset.key}
                    value={`${dataset.label} ${group}`}
                    onSelect={() => {
                      setOpen(false);
                      if (dataset.key !== value.key) onChange(dataset);
                    }}
                  >
                    <span className="min-w-0">
                      <span className="block">{dataset.label}</span>
                      <span className="block text-xs text-muted-foreground">{dataset.description}</span>
                    </span>
                    {dataset.key === value.key && <CommandCheck />}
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
