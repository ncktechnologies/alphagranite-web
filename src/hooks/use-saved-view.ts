import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { usePreference } from '@/hooks/use-preference';
import { paramsWithView, parseView, sameView, viewFromParams, type ListView } from '@/lib/saved-view';

export interface SavedViewOptions<V extends ListView> {
  /** Preference key, e.g. "view-all-fabs.view". */
  preferenceKey: string;
  /** The page's name, for the messages. */
  pageName: string;
  /** What the page opens with for everyone who has not saved a view, and how to say it. */
  standard: V;
  standardLabel: string;
  /** The filter a link to the standard view names. */
  mainFilter: keyof V & string;
  /** The filters on screen. */
  view: V;
  /** Puts a view on screen. */
  apply: (view: V) => void;
  /** Drops filters that no longer exist from a saved or linked view; null while the lists that decide it load. */
  resolve: (view: V) => V | null;
  /** False where the page shows something other than the list. */
  enabled?: boolean;
}

export interface SavedView {
  /** False until the view the list opens with is on screen: hold the first request until then. */
  isReady: boolean;
  isStandard: boolean;
  /** The view on screen and the user's saved one, as DefaultFilterControl compares them. */
  current: string;
  saved: string | null;
  isSaving: boolean;
  save: () => void;
  clear: () => void;
  showStandard: () => void;
}

// Set once a list has opened in this tab: from then on its filters are the user's own choice.
const openedKey = (preferenceKey: string) => `view-opened:${preferenceKey}`;

const openedInThisTab = (preferenceKey: string): boolean => {
  try {
    return sessionStorage.getItem(openedKey(preferenceKey)) !== null;
  } catch {
    return false;
  }
};

/**
 * Lets a user keep a list's filters as their own default view, and carries the filters in
 * the page's address. See lib/saved-view for which one wins.
 */
export function useSavedView<V extends ListView>({
  preferenceKey,
  pageName,
  standard,
  standardLabel,
  mainFilter,
  view,
  apply,
  resolve,
  enabled = true,
}: SavedViewOptions<V>): SavedView {
  const [searchParams, setSearchParams] = useSearchParams();
  const preference = usePreference<unknown>(preferenceKey, null);
  const savedView = parseView(preference.value, standard);

  const [linkedView] = useState(() => viewFromParams(searchParams, standard));
  const [isReady, setIsReady] = useState(
    () => !enabled || (openedInThisTab(preferenceKey) && (!linkedView || sameView(linkedView, view))),
  );

  useEffect(() => {
    if (isReady || (!linkedView && preference.isLoading)) return;
    const opening = linkedView ?? savedView;
    if (opening) {
      const usable = resolve(opening);
      if (!usable) return;
      if (!sameView(usable, view)) apply(usable);
    }
    setIsReady(true);
  }, [isReady, linkedView, preference.isLoading, savedView, resolve, view, apply]);

  useEffect(() => {
    if (!isReady || !enabled) return;
    try {
      sessionStorage.setItem(openedKey(preferenceKey), '1');
    } catch {
      // Storage unavailable: the address still carries the filters.
    }
    const next = paramsWithView(searchParams, view, standard, mainFilter);
    if (next.toString() !== searchParams.toString()) setSearchParams(next, { replace: true });
  }, [isReady, enabled, preferenceKey, searchParams, setSearchParams, view, standard, mainFilter]);

  const isStandard = sameView(view, standard);
  const asText = (value: V) => JSON.stringify(Object.keys(standard).map((name) => value[name]));

  return {
    isReady,
    isStandard,
    // "all" is how DefaultFilterControl names "nothing chosen".
    current: isStandard ? 'all' : asText(view),
    saved: savedView && asText(resolve(savedView) ?? savedView),
    isSaving: preference.isSaving,
    save: () => {
      preference
        .save(view)
        .then(() => toast.success(`${pageName} will open with these filters.`))
        .catch(() => toast.error('Your default could not be saved. Please try again.'));
    },
    clear: () => {
      preference
        .clear()
        .then(() => toast.success(`${pageName} will open showing ${standardLabel}.`))
        .catch(() => toast.error('Your default could not be cleared. Please try again.'));
    },
    showStandard: () => apply(standard),
  };
}
