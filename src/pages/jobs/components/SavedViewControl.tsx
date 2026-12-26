import { Button } from '@/components/ui/button';
import type { SavedView } from '@/hooks/use-saved-view';
import { DefaultFilterControl } from './DefaultFilterControl';

/** Next to a list's filters: keep them as the user's own default view, or go back to the standard one. */
export function SavedViewControl({ view }: { view: SavedView }) {
    return (
        <div className="flex items-center gap-1.5">
            <DefaultFilterControl
                current={view.current}
                saved={view.saved}
                onSave={view.save}
                onClear={view.clear}
                isSaving={view.isSaving}
                saveTitle="Open this page with these filters"
                clearTitle="Open this page with the standard view again"
            />
            {!view.isStandard && (
                <Button
                    variant="ghost"
                    size="sm"
                    className="h-[34px] text-muted-foreground"
                    onClick={view.showStandard}
                    title="Show the filters this page has for everyone"
                >
                    Standard view
                </Button>
            )}
        </div>
    );
}
