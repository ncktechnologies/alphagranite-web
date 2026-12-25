import { useTheme } from 'next-themes';

/**
 * Series colors for report charts and stage bars: eight hues in a fixed order
 * that stay apart for colorblind readers (checked on the light and the dark
 * card surface). A series keeps its slot whatever else is on the chart, so a
 * filter never repaints the series that remain. Past eight, slots repeat.
 */
const LIGHT = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const DARK = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];

export const seriesColor = (slot: number, dark: boolean): string => {
  const palette = dark ? DARK : LIGHT;
  return palette[((slot % palette.length) + palette.length) % palette.length];
};

/** `color(slot)` for the current theme. */
export function useSeriesColors(): { color: (slot: number) => string; dark: boolean } {
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme === 'dark';
  return { color: (slot: number) => seriesColor(slot, dark), dark };
}
