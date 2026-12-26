import { useState } from 'react';
import { ArrowRight, FilePlus2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Container } from '@/components/common/container';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Toolbar, ToolbarActions, ToolbarHeading } from '@/layouts/demo1/components/toolbar';
import { CustomReportsGate, Notice, PageSkeleton } from './access';
import { useGetCustomReportCatalogQuery } from './api';
import { HelpButton } from './HelpButton';
import { CUSTOM_REPORTS_PATH } from './paths';
import { templateGroups } from './templates';

function Start() {
  const [search, setSearch] = useState('');
  const { data: catalog, isLoading } = useGetCustomReportCatalogQuery();
  if (isLoading) return <PageSkeleton />;
  if (!catalog) return <Notice>The starting points could not be loaded. Try again.</Notice>;
  const groups = templateGroups(catalog.templates, search);

  return (
    <Container className="border-t pt-6">
      <Toolbar>
        <ToolbarHeading title="New custom report" description="Start from a report you already use and change it, or start with an empty one." />
        <ToolbarActions>
          <HelpButton />
          <Button variant="outline" asChild><Link to={CUSTOM_REPORTS_PATH}>Cancel</Link></Button>
          <Button asChild><Link to={`${CUSTOM_REPORTS_PATH}/new`}><FilePlus2 /> Blank report</Link></Button>
        </ToolbarActions>
      </Toolbar>

      <Input className="mb-5 max-w-md" type="search" placeholder="Find a report" aria-label="Find a report" value={search} onChange={(event) => setSearch(event.target.value)} />

      {groups.length ? (
        <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2 xl:grid-cols-3">
          {groups.map(({ report, path, templates }) => (
            <Card key={report}>
              <CardHeader className="border-b py-3.5">
                <CardTitle>{report}</CardTitle>
                <Link to={path} className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground">Open the original</Link>
              </CardHeader>
              <CardContent className="p-0">
                <ul className="divide-y">
                  {templates.map((template) => (
                    <li key={template.key}>
                      <Link to={`${CUSTOM_REPORTS_PATH}/new?template=${template.key}`} className="group flex items-center gap-3 px-5 py-3 hover:bg-muted/50">
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium">{template.name}</span>
                          <span className="block text-xs text-muted-foreground">{template.description}</span>
                        </span>
                        <ArrowRight className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Notice>{search ? 'No report matches your search.' : "You don't have access to any of the current reports. Start with a blank report."}</Notice>
      )}
    </Container>
  );
}

export const CustomReportStartPage = () => (
  <CustomReportsGate build><Start /></CustomReportsGate>
);
