import { Link } from 'react-router-dom';
import { Container } from '@/components/common/container';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Toolbar, ToolbarActions, ToolbarHeading } from '@/layouts/demo1/components/toolbar';
import { CustomReportsGate } from './access';
import { HELP_TOPICS } from './help-topics';
import { GuideDownload, HelpContent } from './HelpContent';
import { CUSTOM_REPORTS_PATH } from './paths';

const ALL = HELP_TOPICS.map((topic) => topic.id);

export const CustomReportsHelpPage = () => (
  <CustomReportsGate>
    <Container className="border-t pt-6">
      <Toolbar>
        <ToolbarHeading title="Custom reports help" description="How to build, save and share your own reports." />
        <ToolbarActions>
          <Button variant="outline" asChild><Link to={CUSTOM_REPORTS_PATH}>All custom reports</Link></Button>
          <GuideDownload />
        </ToolbarActions>
      </Toolbar>
      <Card className="max-w-3xl"><CardContent className="py-2"><HelpContent open={ALL} /></CardContent></Card>
    </Container>
  </CustomReportsGate>
);
