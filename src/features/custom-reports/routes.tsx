import { Route } from 'react-router';
import { CustomReportBuilderPage } from './BuilderPage';
import { CustomReportsHelpPage } from './HelpPage';
import { CustomReportsPage } from './ListPage';
import { CUSTOM_REPORTS_PATH } from './paths';
import { CustomReportPage } from './ReportPage';
import { CustomReportStartPage } from './StartPage';

/** Goes inside the app's <Routes>. */
export const customReportRoutes = (
  <>
    <Route path={CUSTOM_REPORTS_PATH} element={<CustomReportsPage />} />
    <Route path={`${CUSTOM_REPORTS_PATH}/help`} element={<CustomReportsHelpPage />} />
    <Route path={`${CUSTOM_REPORTS_PATH}/start`} element={<CustomReportStartPage />} />
    <Route path={`${CUSTOM_REPORTS_PATH}/new`} element={<CustomReportBuilderPage />} />
    <Route path={`${CUSTOM_REPORTS_PATH}/:reportId`} element={<CustomReportPage />} />
    <Route path={`${CUSTOM_REPORTS_PATH}/:reportId/edit`} element={<CustomReportBuilderPage />} />
  </>
);
