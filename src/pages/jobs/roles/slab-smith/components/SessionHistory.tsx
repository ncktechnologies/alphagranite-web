// SlabSmithSessionHistory.tsx
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { sessionActionUserName } from '@/lib/session-history';
import { useGetSlabSmithSessionHistoryQuery } from '@/store/api/job';
import { Clock, Play, Pause, Square, CheckCircle } from 'lucide-react';
import { useEffect } from 'react';

interface SessionHistoryProps {
    fabId: number;
}

interface SessionActionItem {
    user_id?: number | null;
    user_name?: string | null;
    timestamp: string;
    action: 'start' | 'pause' | 'resume' | 'end' | 'on_hold';
    note: string | null;
    sqft_completed: string | null;        // SlabSmith uses sqft_completed
    work_percentage_done: number | null;  // If backend provides it
}

interface SlabSmithSession {
    user_name?: string | null;
    drafter_name?: string | null;
    session_id: number;
    fab_id: number;
    user_id: number;
    status: string;
    session_start_time: string;
    session_end_time: string | null;
    total_time_spent: number;
    notes: SessionActionItem[];
}

const getActionIcon = (action: string) => {
    switch (action) {
        case 'start':
            return <Play className="w-4 h-4 text-green-600" />;
        case 'pause':
            return <Pause className="w-4 h-4 text-yellow-600" />;
        case 'resume':
            return <Play className="w-4 h-4 text-blue-600" />;
        case 'end':
            return <CheckCircle className="w-4 h-4 text-purple-600" />;
        case 'on_hold':
            return <Square className="w-4 h-4 text-orange-600" />;
        default:
            return <Clock className="w-4 h-4 text-secondary-foreground" />;
    }
};

const getActionBadge = (action: string) => {
    const badges: Record<string, { className: string; label: string }> = {
        start: { className: 'bg-green-100 text-green-800', label: 'Started' },
        pause: { className: 'bg-yellow-100 text-yellow-800', label: 'Paused' },
        resume: { className: 'bg-blue-100 text-blue-800', label: 'Resumed' },
        end: { className: 'bg-purple-100 text-purple-800', label: 'Ended' },
        on_hold: { className: 'bg-orange-100 text-orange-800', label: 'On Hold' },
    };

    const badge = badges[action] || { className: 'bg-accent text-foreground', label: action };

    return (
        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${badge.className}`}>
            {badge.label}
        </span>
    );
};

const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
    });
};

export const SlabSmithSessionHistory = ({ fabId }: SessionHistoryProps) => {
    const { data: historyData, isLoading, error } = useGetSlabSmithSessionHistoryQuery(fabId, {
        skip: !fabId,
    });

    useEffect(() => {
        if (error) {
            console.error('SlabSmith SessionHistory API Error:', error);
        }
    }, [error]);

    if (isLoading) {
        return (
            <Card className="mt-4">
                <CardContent className="p-8 text-center text-muted-foreground">
                    Loading session history...
                </CardContent>
            </Card>
        );
    }

    if (error) {
        return (
            <Card className="mt-4 border-red-200">
                <CardContent className="p-8 text-center text-red-500">
                    Failed to load session history.
                </CardContent>
            </Card>
        );
    }

    // Access the sessions array – adjust based on actual API response structure
    const sessionsData: SlabSmithSession[] = historyData?.data?.sessions || [];

    if (sessionsData.length === 0) {
        return null;
    }

    // Combine all actions (notes) from all sessions, sort by timestamp descending
    const allHistory = sessionsData.flatMap(session =>
        (session.notes || []).map(note => ({
            ...note,
            user_id: note.user_id ?? session.user_id,
            user_name: sessionActionUserName(note, session),
        }))
    ).sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    if (allHistory.length === 0) {
        return null;
    }

    return (
        <Card className="mt-4">
            <CardHeader>
                <CardTitle className="text-lg">Session History</CardTitle>
                <p className="text-sm text-muted-foreground">Track your SlabSmith session activities</p>
            </CardHeader>
            <CardContent>
                <div className="space-y-4">
                    {allHistory.map((item, index) => (
                        <div
                            key={`${item.timestamp}-${index}`}
                            className="flex items-start gap-4 p-4 border rounded-lg hover:bg-muted transition-colors"
                        >
                            {/* Icon */}
                            <div className="flex-shrink-0 mt-1">{getActionIcon(item.action)}</div>

                            {/* Content */}
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1">
                                    {getActionBadge(item.action)}
                                    <span className="text-sm text-muted-foreground">{formatTimestamp(item.timestamp)}</span>
                                    {item.user_name && (
                                        <span className="text-sm text-secondary-foreground">by <span className="font-medium">{item.user_name}</span></span>
                                    )}
                                </div>

                                {/* Session Details */}
                                <div className="flex flex-wrap gap-4 mt-2 text-sm">
                                    {item.sqft_completed !== null && item.sqft_completed !== 0 && (
                                        <div className="text-secondary-foreground">
                                            <span className="font-medium">Sq Ft:</span> {item.sqft_completed}
                                        </div>
                                    )}

                                    {item.work_percentage_done !== null && item.work_percentage_done !== undefined && (
                                        <div className="text-secondary-foreground">
                                            <span className="font-medium">Progress:</span> {item.work_percentage_done}%
                                        </div>
                                    )}
                                </div>

                                {/* Note */}
                                {item.note && (
                                    <div className="mt-2 p-2 bg-muted rounded text-sm text-secondary-foreground italic">
                                        "{item.note}"
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            </CardContent>
        </Card>
    );
};