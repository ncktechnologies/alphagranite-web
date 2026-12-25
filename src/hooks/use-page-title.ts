import { useEffect, useSyncExternalStore } from 'react';
import type { PageTitleParts } from '@/lib/page-title';

/**
 * Browser tab titles are written in one place (`RouteTitle`, with Helmet) from the
 * route table in `@/lib/page-title`. A page that knows something better than the route
 * does (a department name, the report's department) passes it through `usePageTitle`.
 */

let override: PageTitleParts | null = null;
let currentTitle: string | null = null;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((listener) => listener());

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const getOverride = () => override;

/** Read by `RouteTitle`. */
export function usePageTitleOverride(): PageTitleParts | null {
  return useSyncExternalStore(subscribe, getOverride, getOverride);
}

/** The title `RouteTitle` last wrote, for code that decorates the tab title (a running timer). */
export function getCurrentPageTitle(): string | null {
  return currentTitle;
}

export function setCurrentPageTitle(title: string | null) {
  currentTitle = title;
}

/**
 * Replaces the record and/or page part of the tab title while the calling page is open:
 * `usePageTitle({ record: department.name })` → `Fabrication – Department | Odyssey`.
 * Leave a part out to keep what the route gives.
 */
export function usePageTitle(parts: PageTitleParts = {}) {
  const record = parts.record ?? null;
  const page = parts.page ?? null;

  useEffect(() => {
    if (record === null && page === null) return;
    const mine: PageTitleParts = { record, page };
    override = mine;
    emit();
    return () => {
      if (override === mine) {
        override = null;
        emit();
      }
    };
  }, [record, page]);
}
