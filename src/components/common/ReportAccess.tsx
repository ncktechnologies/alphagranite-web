import { Outlet, useLocation } from 'react-router';
import { LockKeyhole } from 'lucide-react';
import { Alert, AlertContent, AlertDescription, AlertIcon, AlertTitle } from '@/components/ui/alert';
import { useAllPermissions, useIsSuperAdmin } from '@/hooks/use-permission';
import { hasReadPermissionForKey } from '@/lib/permission';
import type { PermissionMap } from '@/config/types';
import { reportPermissionKey } from '@/lib/report-access';

/** Opens a report page only for people whose role can read the report; the API checks the same. */
export function ReportAccess() {
  const { pathname } = useLocation();
  const permissions = useAllPermissions();
  const isSuperAdmin = useIsSuperAdmin();
  const key = reportPermissionKey(pathname);

  if (!key || hasReadPermissionForKey(key, permissions as unknown as PermissionMap, isSuperAdmin)) return <Outlet />;
  return (
    <div className="p-5">
      <Alert variant="warning" appearance="light">
        <AlertIcon><LockKeyhole /></AlertIcon>
        <AlertContent>
          <AlertTitle>You don&apos;t have access to this report</AlertTitle>
          <AlertDescription>
            Ask an administrator to give your role Read access to it in Roles &amp; Permissions.
          </AlertDescription>
        </AlertContent>
      </Alert>
    </div>
  );
}
