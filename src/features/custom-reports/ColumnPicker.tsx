import {
  closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import { restrictToParentElement, restrictToVerticalAxis } from '@dnd-kit/modifiers';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Command, CommandCheck, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { columnGroups, MAX_COLUMNS, toggleColumn } from './definition';
import type { CatalogColumn, CatalogDataset, ReportDefinition } from './types';

function ChosenColumn({ column, onRemove }: { column: CatalogColumn; onRemove: () => void }) {
  const { attributes, isDragging, listeners, setNodeRef, transform, transition } = useSortable({ id: column.key });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn('flex items-center gap-1 rounded-lg border bg-background py-1 pe-1 ps-1 text-sm', isDragging && 'relative z-10 shadow-md')}
    >
      <button
        type="button"
        className="flex size-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
        aria-label={`Move ${column.label}`}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-4" />
      </button>
      <span className="min-w-0 flex-1 truncate" title={column.label}>{column.label}</span>
      <Button type="button" variant="ghost" size="sm" mode="icon" className="size-7" aria-label={`Remove ${column.label}`} onClick={onRemove}>
        <X />
      </Button>
    </li>
  );
}

interface ColumnPickerProps {
  dataset: CatalogDataset;
  definition: ReportDefinition;
  onChange: (definition: ReportDefinition) => void;
}

/** The report's columns: add from the list, drag into order, remove. */
export function ColumnPicker({ dataset, definition, onChange }: ColumnPickerProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const chosen = definition.columns.flatMap((key) => dataset.columns.find((column) => column.key === key) ?? []);
  const full = definition.columns.length >= MAX_COLUMNS;

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = definition.columns.indexOf(String(active.id));
    const to = definition.columns.indexOf(String(over.id));
    onChange({ ...definition, columns: arrayMove(definition.columns, from, to) });
  };

  return (
    <div className="space-y-3">
      {chosen.length ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis, restrictToParentElement]} onDragEnd={onDragEnd}>
          <SortableContext items={definition.columns} strategy={verticalListSortingStrategy}>
            <ul className="space-y-1.5" aria-label="Chosen columns">
              {chosen.map((column) => (
                <ChosenColumn key={column.key} column={column} onRemove={() => onChange(toggleColumn(definition, column.key))} />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      ) : (
        <p className="text-sm text-muted-foreground">Add at least one column to see the report.</p>
      )}
      <Popover>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" className="w-full"><Plus /> Add columns</Button>
        </PopoverTrigger>
        <PopoverContent className="w-[290px] p-0" align="start">
          <Command>
            <CommandInput placeholder="Find a column" />
            <CommandList>
              <CommandEmpty>No column found.</CommandEmpty>
              {columnGroups(dataset.columns).map(({ group, columns }) => (
                <CommandGroup key={group} heading={group}>
                  {columns.map((column) => {
                    const selected = definition.columns.includes(column.key);
                    return (
                      <CommandItem
                        key={column.key}
                        value={`${column.label} ${group}`}
                        disabled={full && !selected}
                        onSelect={() => onChange(toggleColumn(definition, column.key))}
                      >
                        {column.label}
                        {selected && <CommandCheck />}
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {full && <p className="text-xs text-muted-foreground">A report can have up to {MAX_COLUMNS} columns.</p>}
    </div>
  );
}
