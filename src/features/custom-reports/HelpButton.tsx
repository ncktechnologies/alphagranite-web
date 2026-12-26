import { CircleHelp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { GuideDownload, HelpContent } from './HelpContent';
import { CUSTOM_REPORTS_PATH } from './paths';

/** Opens the help next to the report, so nothing on the page is lost. */
export const HelpButton = () => (
  <Sheet>
    <SheetTrigger asChild><Button variant="outline"><CircleHelp /> Help</Button></SheetTrigger>
    <SheetContent className="w-full sm:max-w-md">
      <SheetHeader>
        <SheetTitle>Custom reports help</SheetTitle>
        <SheetDescription>How to build, save and share your own reports.</SheetDescription>
      </SheetHeader>
      <SheetBody className="min-h-0 flex-1 overflow-y-auto">
        <HelpContent />
        <div className="flex flex-wrap items-center gap-3 pt-5">
          <GuideDownload />
          <Link to={`${CUSTOM_REPORTS_PATH}/help`} target="_blank" className="text-sm underline underline-offset-2">Open as a page</Link>
        </div>
      </SheetBody>
    </SheetContent>
  </Sheet>
);
