import { useState, useEffect, useRef } from 'react';
import { parseServerDateTime } from '@/utils/date-utils';
import { formatElapsed, weekdayElapsedMs } from '@/lib/weekday-elapsed';

interface SCTTimerProps {
  startTime: string | null;  // UTC timestamp without timezone
  endTime: string | null;    // UTC timestamp or null
  text?: string;             // Optional text to display before the duration
}

export const SCTTimer = ({ startTime, endTime, text }: SCTTimerProps) => {
  const [duration, setDuration] = useState<string>('');
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  // Any API timestamp shape (naive, Z, offset, or numeric) as Chicago wall-clock; epoch 0 when unparseable.
  const parseServerDate = (dateStr: string): Date => parseServerDateTime(dateStr) ?? new Date(0);

  useEffect(() => {
    const calculateDuration = () => {
      if (!startTime) {
        setDuration('Not started');
        return;
      }

      try {
        const start = parseServerDate(startTime);
        const end = endTime ? parseServerDate(endTime) : new Date(); // app clock: Chicago wall-clock

        // Stage timers leave out Saturdays and Sundays (P1-06).
        const diff = weekdayElapsedMs(start, end);

        if (diff < 0) {
          setDuration('Pending');
          return;
        }

        setDuration(formatElapsed(diff));
      } catch (error) {
        console.error('Error calculating SCT duration:', error);
        setDuration('Invalid date');
      }
    };

    calculateDuration();

    if (!endTime) {
      intervalRef.current = setInterval(calculateDuration, 60000);
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [startTime, endTime]);

  if (!startTime) return null;

  return (
    <div
      className="flex items-center gap-2 px-3 py-1.5 bg-accent rounded-md border border-border w-auto max-w-64"
      title="Weekends (Saturday and Sunday) are not counted"
    >
      <span className="text-xs font-medium text-secondary-foreground uppercase tracking-wide">
        {text || 'Time in SCT:'}
      </span>
      <span className="text-sm font-semibold text-foreground whitespace-nowrap">
        {duration}
      </span>
    </div>
  );
};