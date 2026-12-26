import { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface ReportStatWidgetProps {
  label: string;
  value: ReactNode;
  /** Small line under the value, e.g. what the figure is counted over. */
  hint?: ReactNode;
  tone?: 'default' | 'danger' | 'warning' | 'success';
  /** Makes the widget a button (e.g. to open the records behind the figure). */
  onClick?: () => void;
  isLoading?: boolean;
}

const TONE_CLASS = {
  default: 'text-secondary-foreground',
  danger: 'text-red-600 dark:text-red-400',
  warning: 'text-yellow-700 dark:text-yellow-400',
  success: 'text-green-700 dark:text-green-400',
} as const;

/** One summary figure above a report table. */
export function ReportStatWidget({ label, value, hint, tone = 'default', onClick, isLoading }: ReportStatWidgetProps) {
  const body = (
    <>
      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className={cn('mt-2 text-2xl font-semibold tabular-nums', TONE_CLASS[tone])}>
        {isLoading ? <span className="inline-block h-7 w-16 animate-pulse rounded bg-muted align-middle" /> : value}
      </p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </>
  );
  const className = 'p-4 rounded-[12px] border border-border bg-background shadow-[0px_4px_5px_0px_rgba(0,0,0,0.03)] text-left';
  if (onClick) {
    return (
      <Card className={cn(className, 'cursor-pointer transition-colors hover:bg-muted')} role="button" tabIndex={0}
        onClick={onClick}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onClick();
          }
        }}
      >
        {body}
      </Card>
    );
  }
  return <Card className={className}>{body}</Card>;
}
