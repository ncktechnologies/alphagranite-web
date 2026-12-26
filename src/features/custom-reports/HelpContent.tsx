import { Download } from 'lucide-react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { HELP_TOPICS } from './help-topics';

const guideUrl = new URL('./custom-reports-guide.pdf', import.meta.url).href;

export const GuideDownload = () => (
  <Button variant="outline" asChild>
    <a href={guideUrl} download="Custom Reports Guide.pdf"><Download /> Download the guide (PDF)</a>
  </Button>
);

/** Every topic, folded; the first ones are open. */
export const HelpContent = ({ open = ['start'] }: { open?: string[] }) => (
  <Accordion type="multiple" defaultValue={open}>
    {HELP_TOPICS.map((topic) => (
      <AccordionItem key={topic.id} value={topic.id}>
        <AccordionTrigger>{topic.title}</AccordionTrigger>
        <AccordionContent><div className="space-y-2.5 text-sm leading-relaxed text-foreground">{topic.body}</div></AccordionContent>
      </AccordionItem>
    ))}
  </Accordion>
);
