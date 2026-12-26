import type { ReactNode } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { useCustomReportsAccess } from './use-access';

export const Notice = ({ children }: { children: ReactNode }) => (
  <div className="flex min-h-64 items-center justify-center px-6 text-center text-muted-foreground">{children}</div>
);

export const PageSkeleton = () => (
  <div className="space-y-4 p-6" aria-label="Loading">
    <Skeleton className="h-8 w-64" />
    <Skeleton className="h-72 w-full" />
  </div>
);

/** Keeps the pages closed, whatever URL is typed, while the feature is off or not allowed. */
export function CustomReportsGate({ build = false, children }: { build?: boolean; children: ReactNode }) {
  const { show, canBuild, isLoading } = useCustomReportsAccess();
  if (isLoading) return <PageSkeleton />;
  if (!show) return <Notice>Custom reports are not available.</Notice>;
  if (build && !canBuild) return <Notice>You can open shared reports, but you do not have permission to build them.</Notice>;
  return children;
}
