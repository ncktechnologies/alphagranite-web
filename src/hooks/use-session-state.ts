import { createContext, Dispatch, SetStateAction, useContext, useEffect, useState } from 'react';

/** Keeps the state of the pages inside it apart from their normal state (e.g. a list opened from a report). */
export const SessionStateScope = createContext('');

/**
 * useState that survives navigating away and back within the same tab
 * (e.g. list → detail → Back). Cleared when the tab closes.
 */
export function useSessionState<T>(name: string, initialValue: T): [T, Dispatch<SetStateAction<T>>] {
  const scope = useContext(SessionStateScope);
  const key = scope ? `${scope}:${name}` : name;
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = sessionStorage.getItem(key);
      return stored !== null ? (JSON.parse(stored) as T) : initialValue;
    } catch {
      return initialValue;
    }
  });

  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Storage unavailable (private mode / quota); state still works in memory.
    }
  }, [key, value]);

  return [value, setValue];
}
