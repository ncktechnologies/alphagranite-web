import { Button } from '@/components/ui/button';
import Popup from '@/components/ui/popup';
import { formatCalendarDay } from '@/lib/install-date-warning';

interface InstallDateWarningPopupProps {
  /** The shop's est. completion day ("YYYY-MM-DD"), or null to hide the popup. */
  shopDay: string | null;
  onContinue: () => void;
  onCancel: () => void;
  isSubmitting?: boolean;
}

/** P2-01: a warning, not a block. Continue saves the install date as chosen. */
export function InstallDateWarningPopup({ shopDay, onContinue, onCancel, isSubmitting }: InstallDateWarningPopupProps) {
  return (
    <Popup
      isOpen={!!shopDay}
      onClose={onCancel}
      title="Install date is before shop completion"
      description={
        shopDay
          ? `The install date is before the shop's estimated completion date (${formatCalendarDay(shopDay)}). Continue scheduling?`
          : undefined
      }
      centered
      className="h-auto max-w-[500px] px-3"
    >
      <div className="flex justify-center space-x-3 my-3">
        <Button variant="outline" onClick={onCancel} className="w-[160px]">
          Cancel
        </Button>
        <Button onClick={onContinue} disabled={isSubmitting} className="w-[160px]">
          {isSubmitting ? 'Saving...' : 'Continue'}
        </Button>
      </div>
    </Popup>
  );
}
