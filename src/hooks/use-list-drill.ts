import { createContext, useContext } from 'react';

export interface ListDrill {
  /** The API's `drill` parameter: limits the list to the records behind one report figure. */
  key: string;
  /** The figure as it was when clicked. */
  clicked: number | null;
  clear: () => void;
}

export const ListDrillContext = createContext<ListDrill | null>(null);

/** The report figure this list was opened from, or null for the normal list. */
export const useListDrill = () => useContext(ListDrillContext);
