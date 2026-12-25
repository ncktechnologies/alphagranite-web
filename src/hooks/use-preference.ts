import { useCallback } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import {
  useClearPreferenceMutation,
  useGetPreferencesQuery,
  useSetPreferenceMutation,
} from '@/store/api/preferences';

export interface PreferenceState<T> {
  /** The saved value, or `defaultValue` when nothing is saved (or it hasn't loaded yet). */
  value: T;
  /** True when the user has saved a value for this key. */
  isSet: boolean;
  /** True until the first answer arrives (saved preferences or a failure). */
  isLoading: boolean;
  isSaving: boolean;
  /** Saves the value for this user. Rejects when it could not be saved. */
  save: (value: T) => Promise<void>;
  /** Forgets the saved value, back to the built-in default. */
  clear: () => Promise<void>;
}

/**
 * One saved preference of the signed-in user, kept on the server so it is the same on
 * every computer they sign in on:
 *
 *   const pageSize = usePreference('table.view-all-fabs-table.page_size', 25);
 *   pageSize.value; pageSize.save(50);
 *
 * What is on screen now (filters kept for this tab) should win over `value`; see
 * `resolveInitialValue` in `@/lib/preferences`.
 */
export function usePreference<T>(key: string, defaultValue: T): PreferenceState<T> {
  const userId = useSelector((state: RootState) => state.user?.user?.id) as number | string | undefined;
  const signedIn = userId !== undefined && userId !== null;
  const { data, isLoading, isUninitialized } = useGetPreferencesQuery(userId ?? '', { skip: !signedIn });
  const [setPreference, { isLoading: isSettingValue }] = useSetPreferenceMutation();
  const [clearPreference, { isLoading: isClearing }] = useClearPreferenceMutation();

  const isSet = !!data && Object.prototype.hasOwnProperty.call(data, key);
  const value = isSet ? (data[key] as T) : defaultValue;

  const save = useCallback(
    async (next: T) => {
      if (!signedIn) return;
      await setPreference({ userId: userId as number | string, key, value: next }).unwrap();
    },
    [signedIn, userId, key, setPreference],
  );

  const clear = useCallback(async () => {
    if (!signedIn) return;
    await clearPreference({ userId: userId as number | string, key }).unwrap();
  }, [signedIn, userId, key, clearPreference]);

  return {
    value,
    isSet,
    isLoading: signedIn && (isLoading || isUninitialized),
    isSaving: isSettingValue || isClearing,
    save,
    clear,
  };
}
