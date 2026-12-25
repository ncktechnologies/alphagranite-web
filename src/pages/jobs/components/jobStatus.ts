// business_jobs.status_id values used on Manage Jobs.
// Deleting a job also sets status_id 3, so deleted jobs show as Completed.
export const JOB_STATUS = { INACTIVE: 0, ACTIVE: 1, COMPLETED: 3 } as const;

export const JOB_STATUS_OPTIONS = [
    { value: JOB_STATUS.ACTIVE, label: 'Active', dot: 'bg-green-500' },
    { value: JOB_STATUS.INACTIVE, label: 'Inactive', dot: 'bg-[#9AA1AD]' },
    { value: JOB_STATUS.COMPLETED, label: 'Completed', dot: 'bg-blue-500' },
] as const;

export const jobStatusLabel = (statusId?: number | null): string =>
    JOB_STATUS_OPTIONS.find((option) => option.value === statusId)?.label ?? 'N/A';

// Sent with the "All pages" export so the STATUS column reads as it does on screen.
export const JOB_STATUS_LABELS_PARAM = JSON.stringify(
    Object.fromEntries(JOB_STATUS_OPTIONS.map((option) => [String(option.value), option.label])),
);

// Manage Jobs columns the server sorts over every matching job (column id -> GET /jobs sort_by).
export const JOB_SORT_KEYS: Readonly<Record<string, string>> = {
    account_name: 'account_name',
    name: 'name',
    job_number: 'job_number',
    project_value: 'project_value',
    sq_ft: 'sq_ft',
    created_at: 'created_at',
    sales_person_name: 'sales_person_name',
    status: 'status',
    need_to_invoice: 'need_to_invoice',
    invoiced_at: 'invoiced_at',
    description: 'description',
};
