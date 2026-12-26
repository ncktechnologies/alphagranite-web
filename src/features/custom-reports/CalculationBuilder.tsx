import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  CALCULATION_OPERATORS, calculationProblem, calculationSides, MAX_CALCULATIONS, newKey, type ReportMode, type Side,
} from './summary';
import type { CalculationOperator, CatalogDataset, ReportCalculation, ReportDefinition } from './types';

const A_NUMBER = '__number__';

function SideInput({ label, side, sides, onChange }: { label: string; side: string | number; sides: Side[]; onChange: (side: string | number) => void }) {
  const number = typeof side === 'number';
  const known = number || sides.some((item) => item.key === side);
  return (
    <div className="flex gap-1.5">
      <Select value={number ? A_NUMBER : known ? side : ''} onValueChange={(key) => onChange(key === A_NUMBER ? 1 : key)}>
        <SelectTrigger aria-label={label} className="min-w-0 flex-1"><SelectValue placeholder="Choose a column" /></SelectTrigger>
        <SelectContent className="max-h-80">
          <SelectItem value={A_NUMBER}>A number you type</SelectItem>
          {sides.map((item) => <SelectItem key={item.key} value={item.key}>{item.label}</SelectItem>)}
        </SelectContent>
      </Select>
      {number && (
        <Input
          type="number"
          step="any"
          className="w-24"
          aria-label={`${label} number`}
          value={Number.isFinite(side) ? side : ''}
          onChange={(event) => onChange(event.target.value === '' ? NaN : Number(event.target.value))}
        />
      )}
    </div>
  );
}

interface CalculationBuilderProps {
  dataset: CatalogDataset;
  definition: ReportDefinition;
  mode: ReportMode;
  onChange: (definition: ReportDefinition) => void;
}

/** Columns worked out from two others, like revenue per square foot. */
export function CalculationBuilder({ dataset, definition, mode, onChange }: CalculationBuilderProps) {
  const { calculations } = definition;
  const set = (next: ReportCalculation[]) => onChange({ ...definition, calculations: next });

  return (
    <div className="space-y-3">
      {!calculations.length && <p className="text-sm text-muted-foreground">Work out a new column from two others, such as revenue ÷ square feet.</p>}
      {calculations.map((item, index) => {
        const replace = (change: Partial<ReportCalculation>) => set(calculations.map((other, at) => (at === index ? { ...other, ...change } : other)));
        const sides = calculationSides(definition, dataset, mode, index);
        const problem = calculationProblem(item, sides);
        return (
          <div key={item.key} role="group" aria-label={`Calculation ${index + 1}`} className="space-y-1.5 rounded-lg border p-2.5">
            <div className="flex items-center gap-1">
              <Input aria-label="Calculation name" placeholder="Name, such as Revenue per sq ft" maxLength={60} value={item.label} onChange={(event) => replace({ label: event.target.value })} />
              <Button type="button" variant="ghost" size="sm" mode="icon" className="size-7" aria-label={`Remove calculation ${item.label || index + 1}`} onClick={() => set(calculations.filter((_, at) => at !== index))}><X /></Button>
            </div>
            <SideInput label="First side" side={item.left} sides={sides} onChange={(left) => replace({ left })} />
            <Select
              value={item.operator}
              onValueChange={(operator) => replace({
                operator: operator as CalculationOperator,
                format: operator === 'percent' ? 'percent' : item.format === 'percent' ? 'number' : item.format,
              })}
            >
              <SelectTrigger aria-label="Calculation operator"><SelectValue /></SelectTrigger>
              <SelectContent>{CALCULATION_OPERATORS.map((operator) => <SelectItem key={operator.value} value={operator.value}>{operator.label}</SelectItem>)}</SelectContent>
            </Select>
            <SideInput label="Second side" side={item.right} sides={sides} onChange={(right) => replace({ right })} />
            <Select value={item.format} onValueChange={(format) => replace({ format: format as ReportCalculation['format'] })}>
              <SelectTrigger aria-label="Show as"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="number">Show as a number</SelectItem>
                <SelectItem value="money">Show as money</SelectItem>
                <SelectItem value="percent">Show as a percent</SelectItem>
              </SelectContent>
            </Select>
            {problem && <p className="text-xs text-muted-foreground">{problem}. Not applied yet.</p>}
          </div>
        );
      })}
      {calculations.length < MAX_CALCULATIONS && (
        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={() => set([...calculations, { key: newKey('calc', String(calculations.length + 1), definition), label: '', left: '', operator: 'divide', right: '', format: 'number' }])}
        >
          <Plus /> Add calculation
        </Button>
      )}
    </div>
  );
}
