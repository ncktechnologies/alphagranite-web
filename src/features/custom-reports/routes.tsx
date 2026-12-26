import { Route } from 'react-router';
import { CustomReportBuilderPage } from './BuilderPage';
import { CustomReportsPage } from './ListPage';
import { CUSTOM_REPORTS_PATH } from './paths';
import { CustomReportPage } from './ReportPage';

/** Goes inside the app's <Routes>. */
export const customReportRoutes = (
  <>
    <Route path={CUSTOM_REPORTS_PATH} element={<CustomReportsPage />} />
    <Route path={`${CUSTOM_REPORTS_PATH}/new`} element={<CustomReportBuilderPage />} />
    <Route path={`${CUSTOM_REPORTS_PATH}/:reportId`} element={<CustomReportPage />} />
    <Route path={`${CUSTOM_REPORTS_PATH}/:reportId/edit`} element={<CustomReportBuilderPage />} />
  </>
);
