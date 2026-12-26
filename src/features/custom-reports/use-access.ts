import { usePermission } from '@/hooks/use-permission';
import { useGetCustomReportsStatusQuery } from './api';

const CUSTOM_REPORTS_PERMISSION = 'custom_reports';

/**
 * Whether to show customizable reports: the server has them switched on and the user may
 * read them. A server without the feature answers 404, which counts as off.
 */
export function useCustomReportsAccess() {
  const { canRead, canCreate } = usePermission(CUSTOM_REPORTS_PERMISSION);
  const mayOpen = Boolean(canRead || canCreate);
  const { data, isLoading } = useGetCustomReportsStatusQuery(undefined, { skip: !mayOpen });
  return { show: mayOpen && data?.enabled === true, canBuild: Boolean(canCreate), isLoading };
}
