// components/List.tsx
import { useSessionState } from '@/hooks/use-session-state';
import { Job } from '@/store/api/job';
import { Button } from '@/components/ui/button';
import { Plus, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { useMemo } from 'react';
import { format } from 'date-fns';
import { Can } from '@/components/permission';

interface JobsListProps {
    jobs: Job[];
    selectedJobId: number | null;
    onJobSelect: (job: Job) => void;
    onNewJob: () => void;
    isLoading: boolean;
}

export const JobsList = ({
    jobs,
    selectedJobId,
    onJobSelect,
    onNewJob,
    isLoading
}: JobsListProps) => {
    const [searchQuery, setSearchQuery] = useSessionState('search:jobs-list', '');

    const filteredJobs = useMemo(() => {
        if (!searchQuery) return jobs;
        const query = searchQuery.toLowerCase();
        return jobs.filter(job =>
            job.name.toLowerCase().includes(query) ||
            job.job_number.toLowerCase().includes(query)
        );
    }, [jobs, searchQuery]);

    return (
        <div className="w-1/3 min-w-[300px] border-r pr-6">
            <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-bold">Jobs</h2>
                <Can action="create" on="Jobs">
                    <Button onClick={onNewJob} size="sm">
                        <Plus className="h-4 w-4 mr-2" />
                        New Job
                    </Button>
                </Can>
            </div>

            <div className="relative mb-4">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-placeholder" />
                <Input
                    placeholder="Search jobs..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                />
            </div>

            <div className="space-y-2 max-h-[calc(100vh-200px)] overflow-y-auto">
                {isLoading ? (
                    Array.from({ length: 5 }).map((_, index) => (
                        <div key={index} className="p-3 border rounded-lg animate-pulse">
                            <div className="h-4 bg-border rounded w-3/4 mb-2"></div>
                            <div className="h-3 bg-border rounded w-1/2"></div>
                        </div>
                    ))
                ) : filteredJobs.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                        {searchQuery ? 'No jobs found' : 'No jobs available'}
                    </div>
                ) : (
                    filteredJobs.map((job) => (
                        <div
                            key={job.id}
                            className={`p-3 border rounded-lg cursor-pointer transition-colors ${selectedJobId === job.id
                                    ? 'border border-[#8BAD2B] bg-primary-soft' : ''
                                }`}
                            onClick={() => onJobSelect(job)}
                        >
                            <div className="font-medium">{job.name}</div>
                            <div className="text-sm text-muted-foreground flex justify-between">
                                <span>{job.job_number}</span>
                                {job.created_at && (
                                    <span>{format(new Date(job.created_at), 'MMM dd, yyyy')}</span>
                                )}
                            </div>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
};