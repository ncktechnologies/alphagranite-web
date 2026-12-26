import { Hand } from 'lucide-react';
import { Alert, AlertContent, AlertDescription, AlertIcon, AlertTitle } from '@/components/ui/alert';
import { describeHold, type FabHoldInfo } from '@/lib/fab-hold';

/**
 * "On hold by Jane Smith (Shop) on 20 Dec 2026, 2:05 PM" with the reason, for a FAB that is ON HOLD.
 * Renders nothing when the FAB isn't on hold or nobody is recorded (older holds).
 */
export function FabHoldBanner({ holdInfo, className }: { holdInfo?: FabHoldInfo | null; className?: string }) {
  const line = describeHold(holdInfo);
  if (!line) return null;
  return (
    <Alert variant="warning" appearance="light" className={className}>
      <AlertIcon>
        <Hand />
      </AlertIcon>
      <AlertContent>
        <AlertTitle>{line}</AlertTitle>
        <AlertDescription>
          {holdInfo?.reason ? `Reason: ${holdInfo.reason}` : 'No reason was given.'}
        </AlertDescription>
      </AlertContent>
    </Alert>
  );
}
