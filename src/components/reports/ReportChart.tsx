import { ApexOptions } from 'apexcharts';
import ApexChart from 'react-apexcharts';
import { Card } from '@/components/ui/card';
import { useChartColors } from '@/hooks/use-chart-colors';
import type { ChartData } from '@/lib/time-in-stage';
import { useSeriesColors } from './series-colors';

export type ReportChartType = 'bar' | 'stacked-bar' | 'line';

export interface ReportChartProps {
  title: string;
  /** One line under the title saying what is plotted. */
  description?: string;
  type: ReportChartType;
  data: ChartData;
  /** Bars run left to right instead of bottom to top. */
  horizontal?: boolean;
  height?: number;
  /** Text after each value in the tooltip and on the value axis, e.g. " days" or "%". */
  valueSuffix?: string;
  /** Fixed top of the value axis (e.g. 100 for percentages). */
  valueMax?: number;
  isLoading?: boolean;
  emptyText?: string;
  /** Called with the clicked bar or point. */
  onSelect?: (point: { category: string; categoryIndex: number; seriesName: string; seriesIndex: number }) => void;
}

const formatValue = (value: number, suffix: string) =>
  `${Number.isInteger(value) ? value : Number(value).toFixed(2)}${suffix}`;

/**
 * Thin wrapper over ApexCharts for report charts: bar, stacked bar and line with
 * the same colors, light and dark mode, and loading and empty states.
 */
export function ReportChart({
  title,
  description,
  type,
  data,
  horizontal = false,
  height = 260,
  valueSuffix = '',
  valueMax,
  isLoading = false,
  emptyText = 'Nothing to show for these filters.',
  onSelect,
}: ReportChartProps) {
  const chrome = useChartColors();
  const { color, dark } = useSeriesColors();
  const isLine = type === 'line';
  const isEmpty = !data.categories.length || !data.series.length;

  const axisLabels = { style: { colors: chrome.axisLabel, fontSize: '12px' } };
  // A chart of counts has no use for ticks between whole numbers.
  const isCount = data.series.every((series) => series.data.every(Number.isInteger));
  const valueLabels = {
    ...axisLabels,
    formatter: (value: number | string) => {
      if (typeof value !== 'number') return String(value);
      return isCount && !Number.isInteger(value) ? '' : formatValue(value, valueSuffix);
    },
  };
  const options: ApexOptions = {
    chart: {
      type: isLine ? 'line' : 'bar',
      stacked: type === 'stacked-bar',
      toolbar: { show: false },
      zoom: { enabled: false },
      fontFamily: 'inherit',
      background: 'transparent',
      // No animation: the figures are there at once, and a print never catches a half-drawn chart.
      animations: { enabled: false },
      ...(onSelect
        ? {
            events: {
              dataPointSelection: (_event, _chart, config) => {
                const categoryIndex = config?.dataPointIndex ?? -1;
                const seriesIndex = config?.seriesIndex ?? -1;
                if (categoryIndex < 0 || seriesIndex < 0) return;
                onSelect({
                  category: data.categories[categoryIndex],
                  categoryIndex,
                  seriesName: data.series[seriesIndex]?.name ?? '',
                  seriesIndex,
                });
              },
            },
          }
        : {}),
    },
    theme: { mode: dark ? 'dark' : 'light' },
    colors: data.series.map((series, index) => color(series.colorSlot ?? index)),
    plotOptions: {
      bar: {
        horizontal,
        borderRadius: 4,
        borderRadiusApplication: 'end',
        borderRadiusWhenStacked: 'last',
        barHeight: '45%',
        columnWidth: '35%',
      },
    },
    // Bars: a 2px gap in the card color keeps touching segments apart. Line: 2px stroke.
    stroke: isLine ? { width: 2, curve: 'straight', lineCap: 'round' } : { show: true, width: 2, colors: [chrome.surface] },
    // Apex reads these keys without checking, so leave them out rather than pass undefined.
    ...(isLine ? { markers: { size: 4, strokeColors: chrome.surface, strokeWidth: 2, hover: { size: 6 } } } : {}),
    dataLabels: { enabled: false },
    grid: {
      borderColor: chrome.grid,
      strokeDashArray: 0,
      xaxis: { lines: { show: horizontal } },
      yaxis: { lines: { show: !horizontal } },
      padding: { left: 8, right: 16 },
    },
    xaxis: {
      categories: data.categories,
      labels: horizontal ? valueLabels : axisLabels,
      axisBorder: { show: false },
      axisTicks: { show: false },
      crosshairs: { show: isLine, stroke: { color: chrome.crosshair, width: 1, dashArray: 0 } },
      tooltip: { enabled: false },
      ...(horizontal && valueMax !== undefined ? { max: valueMax } : {}),
    },
    yaxis: {
      labels: horizontal ? axisLabels : valueLabels,
      min: horizontal ? undefined : 0,
      ...(!horizontal && valueMax !== undefined ? { max: valueMax } : {}),
      forceNiceScale: valueMax === undefined,
    },
    // The legend is drawn below in HTML: the app's global chart styles stack Apex's own legend in a column.
    legend: { show: false },
    fill: { opacity: 1 },
    tooltip: {
      theme: dark ? 'dark' : 'light',
      shared: isLine,
      intersect: !isLine,
      y: { formatter: (value: number) => formatValue(value, valueSuffix) },
    },
    states: { hover: { filter: { type: 'darken' } }, active: { filter: { type: 'none' } } },
  };

  return (
    <Card className="rounded-[12px] border border-border bg-background p-4 shadow-[0px_4px_5px_0px_rgba(0,0,0,0.03)] break-inside-avoid">
      <p className="text-base font-semibold text-secondary-foreground">{title}</p>
      {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      {isLoading ? (
        <div className="mt-3 animate-pulse rounded bg-muted" style={{ height }} aria-label="Loading chart" />
      ) : isEmpty ? (
        <div className="flex items-center justify-center text-sm text-muted-foreground" style={{ height }}>
          {emptyText}
        </div>
      ) : (
        <ApexChart
          // Apex keeps the old axis and colors when only options change; a new key redraws it.
          key={`${type}-${dark ? 'dark' : 'light'}-${data.categories.length}-${data.series.length}`}
          type={isLine ? 'line' : 'bar'}
          height={height}
          options={options}
          series={data.series.map((series) => ({ name: series.name, data: series.data }))}
        />
      )}
      {!isLoading && !isEmpty && data.series.length > 1 && (
        <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-secondary-foreground">
          {data.series.map((series, index) => (
            <li key={series.name} className="flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-[2px]" style={{ backgroundColor: color(series.colorSlot ?? index) }} />
              {series.name}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
