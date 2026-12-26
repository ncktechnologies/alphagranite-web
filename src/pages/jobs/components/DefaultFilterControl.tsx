import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { defaultFilterAction } from '@/lib/preferences';

export interface DefaultFilterProps {
    /** The filter value saved as this user's default, or null when none is saved. */
    saved: string | null;
    /** Save the filter value now showing as the user's default. */
    onSave: (value: string) => void;
    /** Forget the saved default. */
    onClear: () => void;
    isSaving?: boolean;
    /** Tooltips, when the choice is more than one filter value. */
    saveTitle?: string;
    clearTitle?: string;
}

/**
 * Sits next to a filter the user can keep as their own default (e.g. the Sales Person
 * filter on SCT): "Set as my default" for a new choice, "My default" when the saved one
 * is showing, and a way to clear it.
 */
export function DefaultFilterControl({
    current,
    saved,
    onSave,
    onClear,
    isSaving = false,
    saveTitle = 'Open this page with this choice already selected',
    clearTitle,
}: DefaultFilterProps & { current: string | undefined }) {
    const action = defaultFilterAction(current, saved);
    if (action === 'none') return null;

    if (action === 'set') {
        return (
            <Button
                variant="outline"
                size="sm"
                className="h-[34px]"
                disabled={isSaving}
                onClick={() => current && onSave(current)}
                title={saveTitle}
            >
                Set as my default
            </Button>
        );
    }

    return (
        <div className="flex items-center gap-1.5">
            {action === 'is-default' && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground whitespace-nowrap">
                    <Check className="size-3.5 text-primary" />
                    My default
                </span>
            )}
            <Button
                variant="ghost"
                size="sm"
                className="h-[34px] text-muted-foreground"
                disabled={isSaving}
                onClick={onClear}
                title={clearTitle ?? (saved ? `Stop opening this page filtered to ${saved === 'no_sales_person' ? 'No Sales Person' : saved}` : undefined)}
            >
                {action === 'is-default' ? 'Clear' : 'Clear my default'}
            </Button>
        </div>
    );
}
