import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { calculationSides, MAX_CHART_VALUES } from './summary';
import type { CatalogDataset, ReportChartChoice, ReportDefinition } from './types';

const NO_CHART = 'none';

interface ChartOptionsProps {
  dataset: CatalogDataset;
  definition: ReportDefinition;
  onChange: (definition: ReportDefinition) => void;
}

/** Whether a summary also shows as a chart, and which figures are in it. */
export function ChartOptions({ dataset, definition, onChange }: ChartOptionsProps) {
  const { chart } = definition;
  const figures = calculationSides(definition, dataset, 'summary', definition.calculations.length);
  if (!definition.group_by.length) return <p className="text-sm text-muted-foreground">Add a group to show a chart.</p>;
  const setType = (type: string) =>
    onChange({ ...definition, chart: type === NO_CHART ? null : { type: type as ReportChartChoice['type'], values: chart?.values ?? figures.slice(0, 1).map((item) => item.key) } });
  const toggle = (key: string, on: boolean) =>
    chart && onChange({ ...definition, chart: { ...chart, values: on ? [...chart.values, key] : chart.values.filter((item) => item !== key) } });

  return (
    <div className="space-y-3">
      <Select value={chart?.type ?? NO_CHART} onValueChange={setType}>
        <SelectTrigger aria-label="Chart"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_CHART}>No chart</SelectItem>
          <SelectItem value="bar">Bars</SelectItem>
          <SelectItem value="stacked-bar">Stacked bars</SelectItem>
          <SelectItem value="line">Lines</SelectItem>
        </SelectContent>
      </Select>
      {chart && (
        <ul className="space-y-2" aria-label="Figures in the chart">
          {figures.map((item) => {
            const on = chart.values.includes(item.key);
            return (
              <li key={item.key}>
                <Label className="flex items-center gap-2 font-normal">
                  <Checkbox checked={on} disabled={!on && chart.values.length >= MAX_CHART_VALUES} onCheckedChange={(checked) => toggle(item.key, checked === true)} />
                  {item.label}
                </Label>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
