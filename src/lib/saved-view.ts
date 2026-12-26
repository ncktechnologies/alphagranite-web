/**
 * A list's view: the filters a user can keep as their own default and share in a link,
 * as plain text values (filter name -> value). What decides the view when a list opens:
 * the link, then what is kept for this browser tab, then the user's saved view, then the
 * standard view.
 */
export type ListView = Record<string, string>;

/** The saved view, or null when nothing usable is saved. A filter it does not have reads as the standard one. */
export function parseView<V extends ListView>(value: unknown, standard: V): V | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const saved = value as Record<string, unknown>;
  const view: ListView = { ...standard };
  let found = false;
  for (const name of Object.keys(standard)) {
    const filter = saved[name];
    if (typeof filter !== 'string' || !filter) continue;
    view[name] = filter;
    found = true;
  }
  return found ? (view as V) : null;
}

export const sameView = <V extends ListView>(a: V, b: V): boolean =>
  Object.keys({ ...a, ...b }).every((name) => a[name] === b[name]);

/** The view a link asks for, or null when it names no filter. */
export const viewFromParams = <V extends ListView>(params: URLSearchParams, standard: V): V | null =>
  parseView(Object.fromEntries(params), standard);

/**
 * The page's query string for a view: the filters that differ from the standard view.
 * The standard view names its `mainFilter`, so a link to it still wins over the saved
 * view of whoever opens it. Other parameters are left alone.
 */
export function paramsWithView<V extends ListView>(
  params: URLSearchParams,
  view: V,
  standard: V,
  mainFilter: keyof V & string,
): URLSearchParams {
  const next = new URLSearchParams(params);
  for (const name of Object.keys(standard)) {
    if (view[name] === standard[name]) next.delete(name);
    else next.set(name, view[name]);
  }
  if (sameView(view, standard)) next.set(mainFilter, view[mainFilter]);
  return next;
}
