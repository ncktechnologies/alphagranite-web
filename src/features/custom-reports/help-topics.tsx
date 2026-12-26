/* eslint-disable react-refresh/only-export-components -- text, not components */
import type { ReactNode } from 'react';

export interface HelpTopic {
  id: string;
  title: string;
  body: ReactNode;
}

const Steps = ({ children }: { children: ReactNode }) => <ol className="list-decimal space-y-1.5 ps-5">{children}</ol>;
const Points = ({ children }: { children: ReactNode }) => <ul className="list-disc space-y-1.5 ps-5">{children}</ul>;

/** The help inside the app. The PDF guide says the same with pictures: change both. */
export const HELP_TOPICS: HelpTopic[] = [
  {
    id: 'start',
    title: 'Make your first report',
    body: (
      <Steps>
        <li>On the Reports page open <b>Custom Reports</b>, then choose <b>New report</b>.</li>
        <li>Pick the report that is closest to what you want, or choose <b>Blank report</b>.</li>
        <li>Change the columns, filters or figures on the left. The preview on the right follows as you go.</li>
        <li>Choose <b>Save report</b>, give it a name, and tick the roles that should see it.</li>
      </Steps>
    ),
  },
  {
    id: 'templates',
    title: 'Start from a current report',
    body: (
      <>
        <p>The current reports are there as starting points. A report with several tables has one starting point for each table.</p>
        <p>You work on your own copy. The original report never changes, and your copy gets up-to-date figures each time it opens.</p>
        <p>You see the starting points of the reports you have access to.</p>
      </>
    ),
  },
  {
    id: 'data',
    title: 'Choose the data',
    body: (
      <>
        <p><b>Data</b> decides what one line of the report stands for: a FAB, a job, an install, a time entry, a purchase of stone and so on. Use the search box to find it.</p>
        <p>The group <b>Figures of the current reports</b> has the numbers of the current reports already worked out. Use it when your figures have to match a current report.</p>
        <p>Some of that data is worked out for a period, so it needs a date filter with a start date. The Filters box says so when it applies.</p>
        <p>Choosing other data starts the report again, because the columns are different.</p>
      </>
    ),
  },
  {
    id: 'kinds',
    title: 'List of rows or Summary',
    body: (
      <Points>
        <li><b>List of rows</b> shows one line for each record. Tick the columns you want, and drag them or use the arrows to change the order.</li>
        <li><b>Summary</b> adds records up: one line for each group, such as each month or each account.</li>
        <li>You can switch between the two. Each keeps what you set up until you leave the page, and the filters apply to both.</li>
      </Points>
    ),
  },
  {
    id: 'summary',
    title: 'Groups and figures',
    body: (
      <>
        <p><b>Group by</b> is what each line stands for. A date can be grouped by day, week, month, quarter or year. Up to four groups can be combined, such as month and then account.</p>
        <p><b>Figures</b> are the numbers for each group:</p>
        <Points>
          <li><b>Count</b>: how many rows. <b>Count of different values</b>: for example how many accounts.</li>
          <li><b>Total</b>, <b>Average</b>, <b>Lowest or first</b> and <b>Highest or last</b> of a column.</li>
          <li><b>Only count some rows</b> limits one figure and leaves the others alone, such as the square feet of FABs on hold next to the square feet of all FABs.</li>
        </Points>
        <p>Type a heading if you don't like the one the figure gets by itself.</p>
      </>
    ),
  },
  {
    id: 'filters',
    title: 'Filters',
    body: (
      <>
        <p>A row has to match every filter. To allow several values, choose them all in one filter with "is one of".</p>
        <p>Dates such as <b>is this week</b>, <b>is last month</b> or <b>is in the last 30 days</b> move along by themselves, so a saved report is always current. Use <b>is between</b> for fixed dates.</p>
        <p>A filter that isn't filled in yet is not applied.</p>
      </>
    ),
  },
  {
    id: 'calculations',
    title: 'Calculations',
    body: (
      <>
        <p>A calculation makes a new column from two others, or from a column and a number you type.</p>
        <Points>
          <li>Revenue per square foot: Revenue ÷ Total sq ft, shown as money.</li>
          <li>GP percent: GP as a percent of Revenue.</li>
        </Points>
        <p>In a summary the calculation uses the figures of each group, so the average price per square foot comes out right. A later calculation can use an earlier one. Dividing by zero shows a dash.</p>
      </>
    ),
  },
  {
    id: 'chart',
    title: 'Totals, sorting and charts',
    body: (
      <Points>
        <li><b>Show a total row</b> adds the total of all rows, not only the page you see. Columns where a total means nothing stay empty.</li>
        <li>Choose a column heading to sort. The report is saved with that order.</li>
        <li>A summary can have a chart with bars, stacked bars or lines and up to four figures. With two groups and one figure, the second group gets its own colors. The chart shows up to 40 groups in the order of the table.</li>
      </Points>
    ),
  },
  {
    id: 'share',
    title: 'Save, share, copy and export',
    body: (
      <Points>
        <li><b>Share</b>: tick roles when you save. People in those roles find the report under Shared with me, if their role has the Custom Reports permission.</li>
        <li>Only the person who made a report can change or delete it. Anyone who can build reports can use <b>Save a copy</b>.</li>
        <li><b>Export CSV</b> downloads all rows, not only the page you see. The file opens in Excel.</li>
      </Points>
    ),
  },
  {
    id: 'access',
    title: 'Who sees what',
    body: (
      <>
        <p>A role needs <b>Read</b> on Custom Reports to open shared reports, and <b>Write</b> to build them. An administrator sets this on the Roles &amp; Permissions page.</p>
        <p>Sharing a report never opens up data. Money columns and data that a person has no access to stay hidden from them, also in a shared report. The report says which columns were left out.</p>
        <p>Pay of individual employees and passwords are not offered in reports.</p>
      </>
    ),
  },
  {
    id: 'problems',
    title: 'If something looks wrong',
    body: (
      <Points>
        <li><b>No rows</b>: remove the filters one at a time to see which one leaves everything out.</li>
        <li><b>Asks for a date filter, or a shorter period</b>: the data is worked out for a period. Add the date filter, or make the period shorter.</li>
        <li><b>A figure differs from a current report</b>: compare the filters and the period first, and start from that report's own starting point.</li>
        <li><b>You can't find a column</b>: it may belong to other data, or your role has no access to it.</li>
      </Points>
    ),
  },
];
