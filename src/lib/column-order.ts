// Moves the column with `id` to sit directly after the column with `afterId`.
// Returns a new array; the input is not changed. When either column is
// missing, the columns come back in their original order.
export function placeColumnAfter<T extends { id?: string }>(
  columns: T[],
  id: string,
  afterId: string,
): T[] {
  const from = columns.findIndex((column) => column.id === id);
  if (from === -1 || !columns.some((column) => column.id === afterId)) return [...columns];
  const rest = columns.filter((_, index) => index !== from);
  const to = rest.findIndex((column) => column.id === afterId) + 1;
  return [...rest.slice(0, to), columns[from], ...rest.slice(to)];
}
