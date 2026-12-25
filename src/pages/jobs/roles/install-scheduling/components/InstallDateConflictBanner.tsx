import { AlertCircle } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { formatCalendarDay, installDateConflict } from '@/lib/install-date-warning';
import { useGetInstallSchedulingByFabIdQuery } from '@/store/api/job';

interface InstallDateConflictBannerProps {
  fabId: number;
  shopEstCompletionDate?: string | null;
}

/**
 * P2-01: the standing version of the save-time warning. It stays at the top of the
 * install details page for as long as the saved install date is before the shop's
 * est. completion date, in the same style as the shop's Schedule Conflict message.
 * It reads the same install record as the form, so it updates as soon as a new date is saved.
 */
export function InstallDateConflictBanner({ fabId, shopEstCompletionDate }: InstallDateConflictBannerProps) {
  const { data: installData } = useGetInstallSchedulingByFabIdQuery(fabId, { skip: !fabId });
  const saved = installData?.data ?? installData;
  const conflict = installDateConflict(saved?.scheduled_install_date, shopEstCompletionDate);
  if (!conflict) return null;

  return (
    <Alert variant="destructive" className="mt-4 border-red-500 bg-red-50">
      <AlertCircle className="h-5 w-5 text-red-600" />
      <AlertTitle className="text-red-800 font-bold text-base">Schedule Conflict Detected</AlertTitle>
      <AlertDescription className="text-red-700">
        <p className="font-medium">
          The <span className="font-semibold">Installation Date</span> ({formatCalendarDay(conflict.installDay)}) is{' '}
          <strong>before</strong> the estimated shop completion date (
          <span className="font-bold">{formatCalendarDay(conflict.shopDay)}</span>).
        </p>
        <p className="mt-2 text-sm font-medium">
          Please discuss with the shop or update the Installation Date to avoid conflicts.
        </p>
      </AlertDescription>
    </Alert>
  );
}
