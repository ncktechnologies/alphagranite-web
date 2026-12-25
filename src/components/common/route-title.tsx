import { useEffect } from 'react';
import { Helmet } from 'react-helmet-async';
import { useLocation } from 'react-router-dom';
import { setCurrentPageTitle, usePageTitleOverride } from '@/hooks/use-page-title';
import { pageTitleForRoute, resolveRouteTitle, type RouteRecordData } from '@/lib/page-title';
import { useGetFabByIdQuery, useGetJobByIdQuery } from '@/store/api/job';

/**
 * Sets the browser tab title for every route: `<Record> – <Page> | Odyssey`.
 *
 * On a FAB or job page the record is looked up with the same query the page itself uses,
 * so the tab shows the job name without a second request.
 */
export function RouteTitle() {
  const { pathname } = useLocation();
  const override = usePageTitleOverride();
  const record = resolveRouteTitle(pathname)?.record;
  const recordId = record ? Number(record.id) : NaN;
  // Same check as RequireAuth: nothing is looked up before sign-in.
  const signedIn = typeof window === 'object' && !!localStorage.getItem('token');
  const hasId = signedIn && Number.isFinite(recordId) && recordId > 0;

  const { data: fab } = useGetFabByIdQuery(recordId, {
    skip: record?.kind !== 'fab' || !hasId,
  });
  const { data: job } = useGetJobByIdQuery(recordId, {
    skip: record?.kind !== 'job' || !hasId,
  });

  let data: RouteRecordData | null = null;
  // A cached record from the previous page must not label this one.
  if (record?.kind === 'fab' && fab && fab.id === recordId) {
    data = { number: fab.id, name: fab.job_details?.name };
  } else if (record?.kind === 'job' && job && job.id === recordId) {
    data = { number: job.job_number, name: job.name };
  }

  const title = pageTitleForRoute(pathname, data, override);

  useEffect(() => {
    setCurrentPageTitle(title);
  }, [title]);

  return (
    <Helmet>
      <title>{title}</title>
    </Helmet>
  );
}
