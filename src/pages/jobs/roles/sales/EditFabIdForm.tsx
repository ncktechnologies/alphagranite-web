import { useState, useEffect, useCallback, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Container } from '@/components/common/container';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle, CardToolbar } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from '@/components/ui/form';
import { ArrowLeft, Plus, AlertCircle, Check, LoaderCircleIcon, Search, ChevronDown, InfoIcon } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { RiInformationFill } from '@remixicon/react';
import { toast } from 'sonner';
import {
    useGetFabTypesQuery,
    useGetAccountsQuery,
    useGetStoneTypesQuery,
    useGetStoneColorsQuery,
    useGetStoneColorsByStoneTypeQuery,
    useGetStoneThicknessesQuery,
    useGetEdgesQuery,
    useCreateAccountMutation,
    useCreateStoneThicknessMutation,
    useCreateStoneTypeMutation,
    useCreateStoneColorMutation,
    useCreateEdgeMutation,
    useGetJobsQuery,
    useGetFabByIdQuery,
    useUpdateFabMutation,
    useGetJobsByAccountQuery,
    STONE_STATUS,
} from '@/store/api/job';
import { useGetEmployeesQuery } from '@/store/api/employee';
import { useGetDepartmentsQuery } from '@/store/api/department';
import { useGetEmployeeSalesPersonsQuery } from '@/store/api/employee';
import { getCheckboxRuleError } from '@/lib/fab-checkbox-rules';
import DialogContent, { Dialog, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useIsSuperAdmin } from '@/hooks/use-permission';
import { inputToNumber, numberToInput } from '@/lib/form-number';
import { migratedNoteFields, type MigratedNoteField } from '@/lib/migrated-notes';

// Custom Currency Input Component
interface CurrencyInputProps {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
}

const CurrencyInput = ({ value, onChange, placeholder, ...props }: CurrencyInputProps & React.InputHTMLAttributes<HTMLInputElement>) => {
    const inputRef = useRef<HTMLInputElement>(null);

    const formatCurrency = useCallback((val: string): string => {
        if (!val || val === '0') return '$0';
        const numericString = val.replace(/[^0-9.]/g, '');
        const num = parseFloat(numericString);
        if (isNaN(num)) return '$0';
        return '$' + num.toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }, []);

    const [displayValue, setDisplayValue] = useState<string>(() => {
        if (value && value !== '0') {
            const num = parseFloat(value);
            return isNaN(num) ? '$0' : formatCurrency(value);
        }
        return '$0';
    });
    const [isFocused, setIsFocused] = useState(false);

    useEffect(() => {
        if (!isFocused) {
            if (value && value !== '0') {
                const num = parseFloat(value);
                if (!isNaN(num) && num > 0) {
                    setDisplayValue(formatCurrency(value));
                } else {
                    setDisplayValue('$0');
                }
            } else {
                setDisplayValue('$0');
            }
        }
    }, [value, isFocused, formatCurrency]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const input = e.target.value;
        const sanitized = input.replace(/[^0-9.]/g, '');
        const parts = sanitized.split('.');
        let finalValue = parts[0];
        if (parts.length > 1) {
            finalValue = parts[0] + '.' + parts.slice(1).join('').substring(0, 2);
        }
        onChange(finalValue || '');
        if (finalValue) {
            const num = parseFloat(finalValue);
            if (!isNaN(num)) {
                setDisplayValue(formatCurrency(finalValue));
            } else {
                setDisplayValue('$0');
            }
        } else {
            setDisplayValue('$0');
        }
    };

    const handleFocus = () => {
        setIsFocused(true);
        if (value && value !== '0') {
            setDisplayValue(value);
        } else {
            setDisplayValue('');
        }
    };

    const handleBlur = () => {
        setIsFocused(false);
        if (value) {
            const num = parseFloat(value);
            if (!isNaN(num) && num > 0) {
                setDisplayValue(formatCurrency(value));
            } else {
                setDisplayValue('$0');
                onChange('0');
            }
        } else {
            setDisplayValue('$0');
            onChange('0');
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (
            [46, 8, 9, 27, 13, 110, 190].includes(e.keyCode) ||
            (e.keyCode === 65 && (e.ctrlKey || e.metaKey)) ||
            (e.keyCode === 67 && (e.ctrlKey || e.metaKey)) ||
            (e.keyCode === 86 && (e.ctrlKey || e.metaKey)) ||
            (e.keyCode === 88 && (e.ctrlKey || e.metaKey)) ||
            (e.keyCode >= 35 && e.keyCode <= 39) ||
            (e.keyCode >= 96 && e.keyCode <= 105)
        ) {
            return;
        }
        if ((e.keyCode < 48 || e.keyCode > 57) && (e.keyCode < 96 || e.keyCode > 105)) {
            e.preventDefault();
        }
    };

    return (
        <Input
            {...props}
            ref={inputRef}
            value={displayValue}
            onChange={handleChange}
            onFocus={handleFocus}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            className="font-mono"
            placeholder={placeholder}
        />
    );
};

const fabIdFormSchema = z.object({
    fabType: z.string().min(1, 'FAB Type is required'),
    account: z.string().min(1, 'Account is required'),
    jobName: z.string().optional(),
    jobNumber: z.string().optional(),
    area: z.string().min(1, 'Area is required'),
    stoneType: z.string().min(1, 'Stone Type is required'),
    stoneColor: z.string().min(1, 'Stone Color is required'),
    stoneThickness: z.string().min(1, 'Stone Thickness is required'),
    edge: z.string().min(1, 'Edge is required'),
    totalSqFt: z.string().min(1, 'Total Sq Ft is required'),
    revenue: z.string().optional(),
    // .refine((val) => {
    //     const num = parseFloat(val);
    //     return !isNaN(num) && num >= 0;
    // }, { message: 'Revenue must be a valid number' }),
    // .refine((val) => val === '' || (!isNaN(parseFloat(val)) && parseFloat(val) >= 0), { message: 'Revenue must be a valid number' }),
    cost_of_stone: z.string().optional()
        .refine((val) => val === '' || (!isNaN(parseFloat(val)) && parseFloat(val) >= 0), { message: 'Cost of Stone must be a valid number' }),
    selectedSalesPerson: z.string().min(1, 'Sales Person is required'),
    notes: z.string().optional(),
    templateNotNeeded: z.boolean(),
    draftNotNeeded: z.boolean(),
    slabSmithCustNotNeeded: z.boolean(),
    sctNotNeeded: z.boolean(),
    slabSmithAGNotNeeded: z.boolean(),
    finalProgrammingNotNeeded: z.boolean(),
    cost_per_sqft: z.string().optional()
        .refine((val) => val === '' || !isNaN(parseFloat(val)), { message: 'Cost must be a number' }),
    redo_department: z.string().optional(),
    redo_requested_by: z.string().optional(),
}).refine((data) => data.jobName || data.jobNumber, {
    message: "Please select either job name or job number",
    path: ["jobName"],
});

type FabIdFormData = z.infer<typeof fabIdFormSchema>;

const EditFabIdForm = () => {
    const { id } = useParams<{ id: string }>();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const navigate = useNavigate();
    const [hasInitialDataLoaded, setHasInitialDataLoaded] = useState(false);
    const [isLoadingFormData, setIsLoadingFormData] = useState(false);
    const lastProcessedJobRef = useRef<{ name: string; number: string } | null>(null);
    const isInitialLoadCompleteRef = useRef(false);
    const isSuperAdmin = useIsSuperAdmin()

    // API hooks for dropdown data
    const { data: fabTypesData = [], isLoading: isLoadingFabTypes } = useGetFabTypesQuery();
    const { data: accountsData = [], isLoading: isLoadingAccounts } = useGetAccountsQuery();
    // Only active stone types/colors can be picked; a FAB whose current one went inactive must switch.
    const { data: stoneTypesData = [], isLoading: isLoadingStoneTypes } = useGetStoneTypesQuery({ limit: 1000, status_id: STONE_STATUS.ACTIVE });
    const { data: stoneColorsData = [], isLoading: isLoadingStoneColors, isError: isStoneColorsError } = useGetStoneColorsQuery({ limit: 1000, status_id: STONE_STATUS.ACTIVE });
    const { data: stoneThicknessesData = [], isLoading: isLoadingStoneThicknesses } = useGetStoneThicknessesQuery({ limit: 1000 });
    const { data: edgesData = [], isLoading: isLoadingEdges } = useGetEdgesQuery({ limit: 1000 });
    const { data: jobsData = [], isLoading: isLoadingJobs } = useGetJobsQuery({ limit: 1000 });
    const { data: existingFab, isLoading: isLoadingFab, isError: isFabError, error: fabError } = useGetFabByIdQuery(Number(id));
    const { data: salesPersonsData = [], isLoading: isLoadingSalesPersons } = useGetEmployeeSalesPersonsQuery();
    const { data: employeesData, isLoading: isLoadingEmployees } = useGetEmployeesQuery();
    const { data: departmentsData, isLoading: isLoadingDepartments } = useGetDepartmentsQuery();

    // Mutations
    const [updateFab] = useUpdateFabMutation();
    const [createAccount] = useCreateAccountMutation();
    const [createStoneThickness] = useCreateStoneThicknessMutation();
    const [createStoneType] = useCreateStoneTypeMutation();
    const [createStoneColor] = useCreateStoneColorMutation();
    const [createEdge] = useCreateEdgeMutation();

    // Search states
    const [fabTypeSearch, setFabTypeSearch] = useState('');
    const [accountSearch, setAccountSearch] = useState('');
    const [thicknessSearch, setThicknessSearch] = useState('');
    const [edgeSearch, setEdgeSearch] = useState('');

    // Popover states
    const [fabTypePopoverOpen, setFabTypePopoverOpen] = useState(false);
    const [accountPopoverOpen, setAccountPopoverOpen] = useState(false);
    const [thicknessPopoverOpen, setThicknessPopoverOpen] = useState(false);
    const [edgePopoverOpen, setEdgePopoverOpen] = useState(false);
    const [showAgRedoModal, setShowAgRedoModal] = useState(false);
    const [costPerSqft, setCostPerSqft] = useState('');
    const [redoDepartment, setRedoDepartment] = useState('');
    const [redoRequestedBy, setRedoRequestedBy] = useState('');
    const [migratedNotes, setMigratedNotes] = useState<MigratedNoteField[]>([]);

    // Add item states
    const [showAddThickness, setShowAddThickness] = useState(false);
    const [showAddAccount, setShowAddAccount] = useState(false);
    const [showAddEdge, setShowAddEdge] = useState(false);
    const [newThickness, setNewThickness] = useState('');
    const [newAccount, setNewAccount] = useState('');
    const [newEdge, setNewEdge] = useState('');
    const hasAttemptedLoadRef = useRef(false);

    const [stoneColorPopoverOpen, setStoneColorPopoverOpen] = useState(false);
    const [stoneColorSearch, setStoneColorSearch] = useState('');
    const [showAddStoneColor, setShowAddStoneColor] = useState(false);
    const [newStoneColor, setNewStoneColor] = useState('');

    const [checkboxLogicError, setCheckboxLogicError] = useState<string | null>(null);

    const form = useForm<FabIdFormData>({
        resolver: zodResolver(fabIdFormSchema),
        defaultValues: {
            fabType: '',
            account: '',
            jobName: '',
            jobNumber: '',
            area: '',
            stoneType: '',
            stoneColor: '',
            stoneThickness: '',
            edge: '',
            totalSqFt: '',
            revenue: '',
            cost_of_stone: '',
            selectedSalesPerson: '',
            notes: '',
            templateNotNeeded: true,
            draftNotNeeded: false,
            slabSmithCustNotNeeded: false,
            sctNotNeeded: false,
            slabSmithAGNotNeeded: false,
            finalProgrammingNotNeeded: false,
            cost_per_sqft: '',
            redo_department: '',
            redo_requested_by: '',
        },
    });

    // ======================== FIX: ONLY ONE DECLARATION (after form initialization) ========================
    const stoneTypeValue = form.watch('stoneType');
    const selectedStoneType = stoneTypesData?.find((type: any) => type.name === stoneTypeValue);
    const selectedStoneTypeId = selectedStoneType?.id;

    const {
        data: filteredStoneColorsData = [],
        isLoading: isLoadingFilteredStoneColors,
        isError: isFilteredStoneColorsError,
        error: filteredStoneColorsError
    } = useGetStoneColorsByStoneTypeQuery(
        { stone_type_id: selectedStoneTypeId!, limit: 1000, status_id: STONE_STATUS.ACTIVE },
        { skip: !selectedStoneTypeId }
    );

    const effectiveStoneColorsData = selectedStoneTypeId ? filteredStoneColorsData : stoneColorsData;
    const isEffectiveStoneColorsLoading = selectedStoneTypeId ? isLoadingFilteredStoneColors : isLoadingStoneColors;
    const isEffectiveStoneColorsError = selectedStoneTypeId ? isFilteredStoneColorsError : isStoneColorsError;
    // =========================================================================================================

    // Watch for account changes
    const accountValue = form.watch('account');
    const selectedAccount = accountsData?.find((account: any) => account.name === accountValue);
    const selectedAccountId = selectedAccount?.id;

    // Watch for job name and number changes
    const jobNameValue = form.watch('jobName');
    const jobNumberValue = form.watch('jobNumber');

    const {
        data: accountJobsData = [],
        isLoading: isAccountJobsLoading,
    } = useGetJobsByAccountQuery(
        { account_id: selectedAccountId!, params: { limit: 1000 } },
        { skip: !selectedAccountId }
    );

    const effectiveJobsData = selectedAccountId ? accountJobsData : jobsData;
    const isEffectiveJobsLoading = selectedAccountId ? isAccountJobsLoading : isLoadingJobs;

    const salesPersons = Array.isArray(salesPersonsData)
        ? salesPersonsData
            .map((person: any) => {
                const normalizedName =
                    person?.name ||
                    [person?.first_name, person?.last_name].filter(Boolean).join(' ').trim();
                if (!normalizedName) return null;
                return { ...person, name: normalizedName };
            })
            .filter(Boolean)
        : [];

    const filteredFabTypes = (Array.isArray(fabTypesData) ? fabTypesData.map((type: any) => type.name) : []).filter((type: string) =>
        type.toLowerCase().includes(fabTypeSearch.toLowerCase())
    );

    const filteredAccounts = (Array.isArray(accountsData) ? accountsData.map((account: any) => account.name) : []).filter((account: string) =>
        account.toLowerCase().includes(accountSearch.toLowerCase())
    );

    const filteredThicknessOptions = (Array.isArray(stoneThicknessesData) ? stoneThicknessesData.map((thickness: any) => thickness.thickness) : []).filter((thickness: string) =>
        thickness.toLowerCase().includes(thicknessSearch.toLowerCase())
    );

    const filteredEdgeOptions = (Array.isArray(edgesData) ? edgesData.map((edge: any) => edge.name) : []).filter((edge: string) =>
        edge.toLowerCase().includes(edgeSearch.toLowerCase())
    );

    const stoneTypes = Array.isArray(stoneTypesData) ? stoneTypesData.map((type: any) => type.name) : [];
    const stoneColors = Array.isArray(effectiveStoneColorsData) ? effectiveStoneColorsData.map((color: any) => color.name) : [];
    const edgeOptions = Array.isArray(edgesData) ? edgesData.map((edge: any) => edge.name) : [];

    const jobNames = Array.isArray(effectiveJobsData) ? effectiveJobsData.map((job: any) => job.name) : [];
    const jobNumbers = Array.isArray(effectiveJobsData) ? effectiveJobsData.map((job: any) => job.job_number) : [];

    // Auto-population logic (same as before)
    useEffect(() => {
        if (!hasInitialDataLoaded || !effectiveJobsData || !Array.isArray(effectiveJobsData) || salesPersons.length === 0) return;
        if (!jobNameValue && !jobNumberValue) {
            lastProcessedJobRef.current = null;
            return;
        }
        let selectedJob = null;
        if (jobNameValue || jobNumberValue) {
            selectedJob = effectiveJobsData.find((job: any) => {
                const nameMatches = jobNameValue ? job.name === jobNameValue : true;
                const numberMatches = jobNumberValue ? job.job_number === jobNumberValue : true;
                return nameMatches && numberMatches;
            });
        }
        if (!selectedJob && jobNameValue) {
            selectedJob = effectiveJobsData.find((job: any) => job.name === jobNameValue);
        }
        if (!selectedJob && jobNumberValue) {
            selectedJob = effectiveJobsData.find((job: any) => job.job_number === jobNumberValue);
        }
        if (selectedJob) {
            const isSameJob = lastProcessedJobRef.current?.name === selectedJob.name &&
                lastProcessedJobRef.current?.number === selectedJob.job_number;
            if (isSameJob) return;
            const updates = [];
            if (selectedJob.name && selectedJob.name !== jobNameValue) updates.push({ field: 'jobName', value: selectedJob.name });
            if (selectedJob.job_number && selectedJob.job_number !== jobNumberValue) updates.push({ field: 'jobNumber', value: selectedJob.job_number });
            if (selectedJob.account_name && selectedJob.account_name !== form.getValues('account')) {
                updates.push({ field: 'account', value: selectedJob.account_name });
            }
            if (selectedJob.sales_person_id) {
                const salesPersonForJob = salesPersons.find((person: any) => person.id === selectedJob.sales_person_id);
                if (salesPersonForJob) updates.push({ field: 'selectedSalesPerson', value: salesPersonForJob.name });
            }
            if (updates.length > 0) {
                updates.forEach(({ field, value }) => {
                    form.setValue(field, value, { shouldValidate: false, shouldDirty: true });
                });
                lastProcessedJobRef.current = { name: selectedJob.name, number: selectedJob.job_number };
            }
        } else {
            lastProcessedJobRef.current = null;
            if (jobNameValue && !jobNumberValue) form.setValue('jobNumber', '', { shouldValidate: false });
            else if (jobNumberValue && !jobNameValue) form.setValue('jobName', '', { shouldValidate: false });
        }
    }, [jobNameValue, jobNumberValue, effectiveJobsData, salesPersons, form, hasInitialDataLoaded]);

    useEffect(() => {
        if (!hasInitialDataLoaded || !accountValue || !lastProcessedJobRef.current) return;
        const currentAccount = accountsData?.find((account: any) => account.name === accountValue);
        if (currentAccount) {
            const jobForCurrentAccount = effectiveJobsData?.find((job: any) =>
                (job.name === lastProcessedJobRef.current?.name || job.job_number === lastProcessedJobRef.current?.number) &&
                job.account_id === currentAccount.id
            );
            if (!jobForCurrentAccount) {
                form.setValue('jobName', '');
                form.setValue('jobNumber', '');
                lastProcessedJobRef.current = null;
            }
        }
    }, [accountValue, accountsData, effectiveJobsData, form, hasInitialDataLoaded]);

    useEffect(() => {
        return () => { lastProcessedJobRef.current = null; };
    }, []);

    // Load form data from existing FAB
    useEffect(() => {
        const loadFormData = async () => {
            if (existingFab && !isLoadingFab && !hasInitialDataLoaded && !hasAttemptedLoadRef.current) {
                hasAttemptedLoadRef.current = true;
                setIsLoadingFormData(true);
                setTimeout(async () => {
                    try {
                        const fabData: any = existingFab;
                        const formData = {
                            fabType: fabData.fab_type || '',
                            account: fabData.account_name || '',
                            jobName: fabData.job_details?.name || '',
                            jobNumber: fabData.job_details?.job_number || '',
                            area: fabData.input_area || '',
                            stoneType: fabData.stone_type_name || '',
                            stoneColor: fabData.stone_color_name || '',
                            stoneThickness: fabData.stone_thickness_value || '',
                            edge: fabData.edge_name || '',
                            totalSqFt: numberToInput(fabData.total_sqft),
                            revenue: numberToInput(fabData.revenue),
                            cost_of_stone: numberToInput(fabData.cost_of_stone),
                            selectedSalesPerson: fabData.sales_person_name || '',
                            notes: '',
                            templateNotNeeded: !fabData.template_needed,
                            draftNotNeeded: !fabData.drafting_needed,
                            slabSmithCustNotNeeded: !fabData.slab_smith_cust_needed,
                            sctNotNeeded: !fabData.sct_needed,
                            slabSmithAGNotNeeded: !fabData.slab_smith_ag_needed,
                            finalProgrammingNotNeeded: !fabData.final_programming_needed,
                            cost_per_sqft: numberToInput(fabData.cost_per_sqft),
                            redo_department: fabData.redo_department ? String(fabData.redo_department) : '',
                            redo_requested_by: fabData.redo_requested_by ? String(fabData.redo_requested_by) : '',
                        };
                        // Migrated FABs hold a JSON object here (sent as [object]); show it read-only so
                        // it isn't put in the box and re-saved as a new FAB note.
                        const storedNote = Array.isArray(fabData.notes) ? fabData.notes[0] : fabData.notes;
                        if (typeof storedNote === 'string') {
                            formData.notes = storedNote;
                        } else {
                            setMigratedNotes(migratedNoteFields(storedNote));
                        }
                        form.reset(formData);
                        // Populate AG redo modal if values exist
                        if (fabData.cost_per_sqft != null) setCostPerSqft(String(fabData.cost_per_sqft));
                        if (fabData.redo_department) setRedoDepartment(String(fabData.redo_department));
                        if (fabData.redo_requested_by) setRedoRequestedBy(String(fabData.redo_requested_by));
                        if (formData.jobName && formData.jobNumber) {
                            lastProcessedJobRef.current = { name: formData.jobName, number: formData.jobNumber };
                        }
                        setHasInitialDataLoaded(true);
                        isInitialLoadCompleteRef.current = true;
                    } catch (error) {
                        console.error('Error loading form data:', error);
                    } finally {
                        setIsLoadingFormData(false);
                    }
                }, 300);
            }
        };
        loadFormData();
    }, [existingFab, isLoadingFab, hasInitialDataLoaded, form]);

    // Auto-check all checkboxes when FAB type is resurfacing or punchout
    const fabTypeValue = form.watch('fabType');

    useEffect(() => {
        const fabTypeLower = fabTypeValue?.toLowerCase();
        if (fabTypeLower === 'resurface' || fabTypeLower === 'punchout') {
            form.setValue('templateNotNeeded', true);
            form.setValue('draftNotNeeded', true);
            form.setValue('slabSmithCustNotNeeded', true);
            form.setValue('sctNotNeeded', true);
            form.setValue('slabSmithAGNotNeeded', true);
            form.setValue('finalProgrammingNotNeeded', true);
        }
        // Note: We don't reset to false on other types for edit form, as user may have manually set them
    }, [fabTypeValue, form]);

    useEffect(() => {
        const fabTypeLower = fabTypeValue?.toLowerCase();
        if (fabTypeLower === 'ag redo') {
            // Pre-fill with current totalSqFt if available
            const totalSqFt = form.getValues('totalSqFt');
            if (totalSqFt && !costPerSqft) {
                // We could auto-set a default cost or leave empty
            }
            setShowAgRedoModal(true);
        } else {
            // Optionally clear modal state if user switches away
            // We'll keep it open only when AG REDO is selected
        }
    }, [fabTypeValue]);
    useEffect(() => {
        const fabTypeLower = fabTypeValue?.toLowerCase();
        if (fabTypeLower !== 'ag redo') {
            // Clear AG REDO fields
            setCostPerSqft('');
            setRedoDepartment('');
            setRedoRequestedBy('');
            form.setValue('cost_per_sqft', '');
            form.setValue('redo_department', '');
            form.setValue('redo_requested_by', '');
            if (showAgRedoModal) {
                setShowAgRedoModal(false);
            }
        }
    }, [fabTypeValue]);
    const handleAgRedoSave = () => {
        form.setValue('cost_per_sqft', costPerSqft);
        form.setValue('redo_department', redoDepartment);
        form.setValue('redo_requested_by', redoRequestedBy);

        // Calculate revenue based on cost_per_sqft and total_sqft
        if (costPerSqft) {
            const costPerSqftNum = parseFloat(costPerSqft);
            const totalSqFtNum = parseFloat(form.getValues('totalSqFt'));
            if (!isNaN(costPerSqftNum) && !isNaN(totalSqFtNum) && totalSqFtNum > 0) {
                // Revenue = -(cost_per_sqft * total_sqft)
                const calculatedRevenue = -(costPerSqftNum * totalSqFtNum);
                form.setValue('revenue', calculatedRevenue.toString());
            }
        }

        setShowAgRedoModal(false);
    };

    const handleAgRedoSkip = () => {
        setCostPerSqft('');
        setRedoDepartment('');
        setRedoRequestedBy('');
        form.setValue('cost_per_sqft', '');
        form.setValue('redo_department', '');
        form.setValue('redo_requested_by', '');
        setShowAgRedoModal(false);
    };

    const handleAddThickness = async () => {
        if (newThickness.trim()) {
            try {
                await createStoneThickness({ thickness: newThickness.trim() }).unwrap();
                setNewThickness('');
                setShowAddThickness(false);
                setThicknessPopoverOpen(false);
                toast.success('Thickness added successfully');
            } catch (error: any) {
                toast.error('Failed to add thickness');
            }
        }
    };

    const handleAddAccount = async () => {
        if (newAccount.trim()) {
            try {
                await createAccount({ name: newAccount.trim() }).unwrap();
                setNewAccount('');
                setShowAddAccount(false);
                setAccountPopoverOpen(false);
                toast.success('Account added successfully');
            } catch (error: any) {
                toast.error('Failed to add account');
            }
        }
    };

    const handleAddEdge = async () => {
        if (newEdge.trim()) {
            try {
                await createEdge({ name: newEdge.trim(), edge_type: 'standard' }).unwrap();
                setNewEdge('');
                setShowAddEdge(false);
                setEdgePopoverOpen(false);
                toast.success('Edge added successfully');
            } catch (error: any) {
                toast.error('Failed to add edge');
            }
        }
    };

    const handleAddStoneColor = async () => {
        if (newStoneColor.trim()) {
            try {
                await createStoneColor({ name: newStoneColor.trim() }).unwrap();
                setNewStoneColor('');
                setShowAddStoneColor(false);
                setStoneColorPopoverOpen(false);
                toast.success('Stone color added successfully');
            } catch (error: any) {
                toast.error('Failed to add stone color');
            }
        }
    };

    const handleJobNameChange = (value: string) => {
        form.setValue('jobName', value);
        const selectedJob = effectiveJobsData.find((job: any) => job.name === value);
        if (selectedJob && selectedJob.job_number) {
            form.setValue('jobNumber', selectedJob.job_number, { shouldValidate: false });
        }
    };

    const handleJobNumberChange = (value: string) => {
        form.setValue('jobNumber', value);
        const selectedJob = effectiveJobsData.find((job: any) => job.job_number === value);
        if (selectedJob && selectedJob.name) {
            form.setValue('jobName', selectedJob.name, { shouldValidate: false });
        }
    };

    const handleCheckboxToggle = (
        _fieldName: keyof FabIdFormData,
        nextChecked: boolean,
        onChange: (value: boolean) => void
    ) => {
        // Combination rules are checked on submit; clear any earlier message.
        setCheckboxLogicError(null);
        onChange(nextChecked);
    };

    const CHECKBOX_FIELDS = [
        'templateNotNeeded',
        'draftNotNeeded',
        'slabSmithCustNotNeeded',
        'sctNotNeeded',
        'slabSmithAGNotNeeded',
        'finalProgrammingNotNeeded',
    ] as const;

    // Only check the combination when a box was changed, so a FAB saved
    // under older rules can still be edited by people who can't change
    // the boxes.
    const checkboxErrorFor = (values: Partial<FabIdFormData>) => {
        const loaded = form.formState.defaultValues ?? {};
        const checkboxesChanged = CHECKBOX_FIELDS.some((field) => !!loaded[field] !== !!values[field]);
        return checkboxesChanged ? getCheckboxRuleError(values) : null;
    };

    // Field errors and the checkbox combination error show together on one Save.
    const onInvalid = () => {
        setCheckboxLogicError(checkboxErrorFor(form.getValues()));
    };

    const onSubmit = async (values: FabIdFormData) => {
        const checkboxRuleError = checkboxErrorFor(values);
        if (checkboxRuleError) {
            setCheckboxLogicError(checkboxRuleError);
            return;
        }
        setCheckboxLogicError(null);

        try {
            setIsSubmitting(true);
            setError(null);
            const selectedFabType = fabTypesData.find((type: any) => type.name === values.fabType);
            const selectedAccount = accountsData.find((account: any) => account.name === values.account);
            const selectedStoneType = stoneTypesData.find((type: any) => type.name === values.stoneType);
            const selectedStoneColor = effectiveStoneColorsData.find((color: any) => color.name === values.stoneColor);
            const selectedStoneThickness = stoneThicknessesData.find((thickness: any) => thickness.thickness === values.stoneThickness);
            const selectedEdge = edgesData.find((edge: any) => edge.name === values.edge);
            const selectedSalesPerson = salesPersons.find((person: any) => person.name === values.selectedSalesPerson);

            let selectedJob;
            if (values.jobName) {
                selectedJob = effectiveJobsData.find((job: any) => job.name === values.jobName);
            } else if (values.jobNumber) {
                selectedJob = effectiveJobsData.find((job: any) => job.job_number === values.jobNumber);
            }
            if (!selectedJob && existingFab) {
                selectedJob = { id: existingFab.job_id };
            }
            // The lists only hold active options, so a filled-in value that isn't found is an inactive one.
            if (values.stoneType && !selectedStoneType) {
                throw new Error(`Stone type "${values.stoneType}" is inactive. Choose an active stone type.`);
            }
            if (values.stoneColor && !selectedStoneColor) {
                throw new Error(`Stone color "${values.stoneColor}" is inactive or doesn't belong to the selected stone type. Choose an active stone color.`);
            }
            if (!selectedFabType || !selectedAccount || !selectedStoneType || !selectedStoneColor || !selectedStoneThickness || !selectedEdge || !selectedSalesPerson || !selectedJob) {
                const missingFields = [];
                if (!selectedFabType) missingFields.push('FAB Type');
                if (!selectedAccount) missingFields.push('Account');
                if (!selectedStoneType) missingFields.push('Stone Type');
                if (!selectedStoneColor) missingFields.push('Stone Color');
                if (!selectedStoneThickness) missingFields.push('Stone Thickness');
                if (!selectedEdge) missingFields.push('Edge');
                if (!selectedSalesPerson) missingFields.push('Sales Person');
                if (!selectedJob) missingFields.push('Job');
                throw new Error('Please select valid options for all dropdown fields. Missing: ' + missingFields.join(', '));
            }
            const updatePayload: any = {
                job_id: selectedJob.id,
                fab_type: selectedFabType.name,
                sales_person_id: selectedSalesPerson.id,
                stone_type_id: selectedStoneType.id,
                stone_color_id: selectedStoneColor.id,
                stone_thickness_id: selectedStoneThickness.id,
                edge_id: selectedEdge.id,
                input_area: values.area,
                total_sqft: inputToNumber(values.totalSqFt),
                revenue: inputToNumber(values.revenue),
                // A stored 0 is a real cost: keep it, or the FAB drops back into the Cost of Stone queue.
                cost_of_stone: inputToNumber(values.cost_of_stone),
                notes: values.notes?.trim() || undefined,
                template_needed: !values.templateNotNeeded,
                drafting_needed: !values.draftNotNeeded,
                slab_smith_cust_needed: !values.slabSmithCustNotNeeded,
                slab_smith_ag_needed: !values.slabSmithAGNotNeeded,
                sct_needed: !values.sctNotNeeded,
                final_programming_needed: !values.finalProgrammingNotNeeded,
                redo_total_sqft: inputToNumber(values.totalSqFt),
                cost_per_sqft: values.cost_per_sqft ? parseFloat(values.cost_per_sqft) : undefined,
                redo_department: values.redo_department ? parseInt(values.redo_department) : undefined,
                redo_requested_by: values.redo_requested_by ? parseInt(values.redo_requested_by) : undefined,
            };
            await updateFab({ id: Number(id), data: updatePayload }).unwrap();
            toast.success('FAB ID updated successfully!');
            navigate('/sales');
        } catch (err: any) {
            console.error('Submission error:', err);
            let errorMessage = 'An unexpected error occurred. Please try again.';
            if (err?.status === 'FETCH_ERROR') errorMessage = 'Network error: Unable to connect to the server.';
            else if (err?.data?.message) errorMessage = err.data.message;
            else if (err?.message) errorMessage = err.message;
            setError(errorMessage);
            toast.error('Failed to update FAB ID. ' + errorMessage);
        } finally {
            setIsSubmitting(false);
        }
    };

    if (isLoadingFab || isLoadingFormData) {
        return (
            <Container className="border-t">
                <div className="flex items-center justify-between mb-6">
                    <div>
                        <h1 className="text-2xl font-semibold">Edit FAB ID</h1>
                        <p className="text-sm text-muted-foreground">Loading FAB details...</p>
                    </div>
                </div>
                <div className="max-w-4xl mx-auto">
                    <Card className="animate-pulse">
                        <CardHeader><div className="h-8 bg-border rounded w-1/3"></div></CardHeader>
                        <CardContent><div className="space-y-4"><div className="h-4 bg-border rounded w-1/4"></div><div className="h-10 bg-border rounded"></div></div></CardContent>
                    </Card>
                </div>
            </Container>
        );
    }

    if (isFabError) {
        return (
            <Container className="border-t">
                <div className="flex items-center justify-between mb-6">
                    <div>
                        <h1 className="text-2xl font-semibold">Edit FAB ID</h1>
                        <p className="text-sm text-muted-foreground">Error loading FAB details</p>
                    </div>
                </div>
                <div className="max-w-4xl mx-auto">
                    <Alert variant="destructive">
                        <AlertCircle className="h-4 w-4" />
                        <AlertTitle>Error</AlertTitle>
                        <AlertDescription>Failed to load FAB data. Please try again.</AlertDescription>
                    </Alert>
                </div>
            </Container>
        );
    }

    return (
        <div className="">
            <Container>
                <div className="py-6">
                    <Card className="max-w-4xl mx-auto mb-4 py-6">
                        <CardHeader className='flex flex-col justify-start items-start'>
                            <div className="flex  items-center gap-4 ">

                                <CardTitle className='text-2xl font-bold text-foreground'>Edit FAB ID</CardTitle>
                                <CardToolbar>
                                    {existingFab?.id && (
                                        <div className="flex items-center gap-2 bg-primary-soft border border-[#9cc15e] rounded-[8px] px-4 ">
                                            <span className="text-[14px] text-secondary-foreground">FAB ID</span>
                                            <span className="text-[21px] text-primary font-semibold">#{existingFab.id}</span>
                                        </div>
                                    )}
                                </CardToolbar>


                            </div>

                            <CardDescription className='text-sm text-secondary-foreground'>Edit the Standard Fabrication Form with project specifications.</CardDescription>
                        </CardHeader>

                    </Card>
                    <div className="max-w-4xl mx-auto">
                        <Form {...form}>
                            <form onSubmit={form.handleSubmit(onSubmit, onInvalid)} className="space-y-6">
                                <Card>
                                    <CardHeader>
                                        <CardTitle className='text-foreground flex items-center gap-2 font-semibold'>
                                            <RiInformationFill className='text-primary' />
                                            Fab Information
                                        </CardTitle>
                                    </CardHeader>
                                    <CardContent className='space-y-6'>
                                        {error && (
                                            <Alert variant="destructive">
                                                <AlertCircle className="h-4 w-4" />
                                                <AlertTitle>Error</AlertTitle>
                                                <AlertDescription>{error}</AlertDescription>
                                            </Alert>
                                        )}
                                        <div className="space-y-4 grid grid-cols-2 gap-x-4">
                                            {/* FAB Type */}
                                            <FormField
                                                control={form.control}
                                                name="fabType"
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel>FAB Type *</FormLabel>
                                                        <Popover open={fabTypePopoverOpen} onOpenChange={setFabTypePopoverOpen}>
                                                            <PopoverTrigger asChild>
                                                                <FormControl>
                                                                    <Button
                                                                        variant="outline"
                                                                        className="w-full justify-between h-[48px] px-4 text-sm border-input shadow-xs shadow-black/5"
                                                                        disabled={isLoadingFabTypes}
                                                                    >
                                                                        <span className={!field.value ? "text-muted-foreground" : "uppercase"}>
                                                                            {isLoadingFabTypes ? 'Loading...' : (field.value || "Select type")}
                                                                        </span>
                                                                        <ChevronDown className="h-4 w-4 opacity-60" />
                                                                    </Button>
                                                                </FormControl>
                                                            </PopoverTrigger>
                                                            <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
                                                                <div className="p-2">
                                                                    <div className="relative">
                                                                        <Search className="absolute left-2 top-4 h-4 w-4 text-muted-foreground" />
                                                                        <Input placeholder="Search FAB type" className="pl-8 mb-2" value={fabTypeSearch} onChange={(e) => setFabTypeSearch(e.target.value)} />
                                                                    </div>
                                                                    <div className="space-y-1 max-h-48 overflow-y-auto">
                                                                        {filteredFabTypes.map((type: string) => (
                                                                            <div key={type} className="px-3 py-2 hover:bg-accent cursor-pointer rounded text-sm uppercase" onClick={() => { field.onChange(type); setFabTypeSearch(''); setFabTypePopoverOpen(false); }}>
                                                                                {type}
                                                                            </div>
                                                                        ))}
                                                                        {filteredFabTypes.length === 0 && <div className="px-3 py-2 text-sm text-muted-foreground text-center">No FAB types found</div>}
                                                                    </div>
                                                                </div>
                                                            </PopoverContent>
                                                        </Popover>
                                                        <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                            {/* Account */}
                                            <FormField
                                                control={form.control}
                                                name="account"
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel>Account *</FormLabel>
                                                        <Popover open={accountPopoverOpen} onOpenChange={setAccountPopoverOpen}>
                                                            <PopoverTrigger asChild>
                                                                <FormControl>
                                                                    <Button
                                                                        variant="outline"
                                                                        className="w-full justify-between h-[48px] px-4 text-sm border-input shadow-xs shadow-black/5"
                                                                        disabled={isLoadingAccounts}
                                                                    >
                                                                        <span className={!field.value ? "text-muted-foreground" : ""}>
                                                                            {isLoadingAccounts ? 'Loading...' : (field.value || "Select account")}
                                                                        </span>
                                                                        <ChevronDown className="h-4 w-4 opacity-60" />
                                                                    </Button>
                                                                </FormControl>
                                                            </PopoverTrigger>
                                                            <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
                                                                <div className="p-2">
                                                                    <div className="flex items-center justify-between mb-2">
                                                                        <span className="text-sm font-medium">Accounts</span>
                                                                        <Popover open={showAddAccount} onOpenChange={setShowAddAccount}>
                                                                            <PopoverTrigger asChild><Button variant="ghost" size="sm" className="h-7 px-2"><Plus className="w-3 h-3 mr-1" />Add</Button></PopoverTrigger>
                                                                            <PopoverContent className="w-80" align="end">
                                                                                <div className="space-y-3">
                                                                                    <div><Label htmlFor="newAccount">Account Name</Label><Input id="newAccount" placeholder="Enter account name" value={newAccount} onChange={(e) => setNewAccount(e.target.value)} /></div>
                                                                                    <div className="flex justify-end gap-2"><Button variant="outline" size="sm" onClick={() => setShowAddAccount(false)}>Cancel</Button><Button size="sm" onClick={handleAddAccount}>Add</Button></div>
                                                                                </div>
                                                                            </PopoverContent>
                                                                        </Popover>
                                                                    </div>
                                                                    <div className="relative mb-2"><Search className="absolute top-1/2 left-3 -translate-y-1/2 h-4 w-4 text-text-foreground" /><Input placeholder="Search account" className="pl-8" value={accountSearch} onChange={(e) => setAccountSearch(e.target.value)} /></div>
                                                                    <div className="space-y-1 max-h-48 overflow-y-auto">
                                                                        {filteredAccounts.map((account: string) => (
                                                                            <div key={account} className="px-3 py-2 hover:bg-accent cursor-pointer rounded text-sm" onClick={() => { field.onChange(account); setAccountSearch(''); setAccountPopoverOpen(false); }}>{account}</div>
                                                                        ))}
                                                                        {filteredAccounts.length === 0 && <div className="px-3 py-2 text-sm text-muted-foreground text-center">No accounts found</div>}
                                                                    </div>
                                                                </div>
                                                            </PopoverContent>
                                                        </Popover>
                                                        <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                            {/* Job Name */}
                                            <FormField
                                                control={form.control}
                                                name="jobName"
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel>Job Name</FormLabel>
                                                        <Select onValueChange={(value) => { handleJobNameChange(value); field.onChange(value); }} value={field.value} disabled={isEffectiveJobsLoading}>
                                                            <FormControl><SelectTrigger><SelectValue placeholder={isEffectiveJobsLoading ? 'Loading...' : 'Select job name'} /></SelectTrigger></FormControl>
                                                            <SelectContent className="max-h-[200px] overflow-y-auto">
                                                                {jobNames.map((jobName: string) => <SelectItem key={jobName} value={jobName}>{jobName}</SelectItem>)}
                                                                {jobNames.length === 0 && <div className="px-3 py-2 text-sm text-muted-foreground text-center">{selectedAccountId ? 'No jobs found for this account' : 'No jobs found'}</div>}
                                                            </SelectContent>
                                                        </Select>
                                                        <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                            {/* Job Number */}
                                            <FormField
                                                control={form.control}
                                                name="jobNumber"
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel>Job Number</FormLabel>
                                                        <Select onValueChange={(value) => { handleJobNumberChange(value); field.onChange(value); }} value={field.value} disabled={isEffectiveJobsLoading}>
                                                            <FormControl><SelectTrigger><SelectValue placeholder={isEffectiveJobsLoading ? 'Loading...' : 'Select job number'} /></SelectTrigger></FormControl>
                                                            <SelectContent className="max-h-[200px] overflow-y-auto">
                                                                {jobNumbers.map((jobNumber: string) => <SelectItem key={jobNumber} value={jobNumber}>{jobNumber}</SelectItem>)}
                                                                {jobNumbers.length === 0 && <div className="px-3 py-2 text-sm text-muted-foreground text-center">{selectedAccountId ? 'No jobs found for this account' : 'No jobs found'}</div>}
                                                            </SelectContent>
                                                        </Select>
                                                        <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                            {/* Area */}
                                            <FormField control={form.control} name="area" render={({ field }) => (<FormItem><FormLabel>Area (s) *</FormLabel><FormControl><Input placeholder="Enter area" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                            {/* Stone Type */}
                                            <FormField
                                                control={form.control}
                                                name="stoneType"
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel>Stone Type *</FormLabel>
                                                        <Select
                                                            onValueChange={(value) => {
                                                                field.onChange(value);
                                                                // Clear stone color when stone type changes manually
                                                                form.setValue('stoneColor', '', { shouldValidate: false });
                                                                setStoneColorSearch('');
                                                            }}
                                                            value={field.value}
                                                            disabled={isLoadingStoneTypes}
                                                        >
                                                            <FormControl>
                                                                <SelectTrigger>
                                                                    <SelectValue placeholder={isLoadingStoneTypes ? 'Loading...' : 'Select stone type'} />
                                                                </SelectTrigger>
                                                            </FormControl>
                                                            <SelectContent className="max-h-[200px] overflow-y-auto">
                                                                {stoneTypes.map((type: string) => (
                                                                    <SelectItem key={type} value={type}>{type}</SelectItem>
                                                                ))}
                                                            </SelectContent>
                                                        </Select>
                                                        <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                            {/* Stone Color - FIX: disabled until stone type selected */}
                                            <FormField
                                                control={form.control}
                                                name="stoneColor"
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel>Stone Color *</FormLabel>
                                                        <Popover open={stoneColorPopoverOpen} onOpenChange={setStoneColorPopoverOpen}>
                                                            <PopoverTrigger asChild>
                                                                <FormControl>
                                                                    <Button
                                                                        variant="outline"
                                                                        className="w-full justify-between h-[48px] px-4 text-sm border-input shadow-xs shadow-black/5"
                                                                        disabled={isEffectiveStoneColorsLoading || !selectedStoneTypeId}
                                                                    >
                                                                        <span className={!field.value ? "text-muted-foreground" : ""}>
                                                                            {isEffectiveStoneColorsLoading ? 'Loading...' : (field.value || "Select stone color")}
                                                                        </span>
                                                                        <ChevronDown className="h-4 w-4 opacity-60" />
                                                                    </Button>
                                                                </FormControl>
                                                            </PopoverTrigger>
                                                            <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
                                                                <div className="p-2">
                                                                    <div className="flex items-center justify-between mb-2">
                                                                        <span className="text-sm font-medium">Stone Colors</span>
                                                                        <Popover open={showAddStoneColor} onOpenChange={setShowAddStoneColor}>
                                                                            <PopoverTrigger asChild><Button variant="ghost" size="sm" className="h-7 px-2"><Plus className="w-3 h-3 mr-1" />Add</Button></PopoverTrigger>
                                                                            <PopoverContent className="w-80" align="end">
                                                                                <div className="space-y-3">
                                                                                    <div><Label htmlFor="newStoneColor">Stone Color Name</Label><Input id="newStoneColor" placeholder="Enter stone color" value={newStoneColor} onChange={(e) => setNewStoneColor(e.target.value)} /></div>
                                                                                    <div className="flex justify-end gap-2"><Button variant="outline" size="sm" type="button" onClick={() => setShowAddStoneColor(false)}>Cancel</Button><Button size="sm" type="button" onClick={handleAddStoneColor}>Add</Button></div>
                                                                                </div>
                                                                            </PopoverContent>
                                                                        </Popover>
                                                                    </div>
                                                                    <div className="relative mb-2"><Search className="absolute top-1/2 left-3 -translate-y-1/2 h-4 w-4 text-text-foreground" /><Input placeholder="Search stone color" className="pl-8" value={stoneColorSearch} onChange={(e) => setStoneColorSearch(e.target.value)} /></div>
                                                                    <div className="space-y-1 max-h-48 overflow-y-auto">
                                                                        {stoneColors.filter((color: string) => color.toLowerCase().includes(stoneColorSearch.toLowerCase())).map((color: string) => (
                                                                            <div key={color} className="px-3 py-2 hover:bg-accent cursor-pointer rounded text-sm" onClick={() => { field.onChange(color); setStoneColorSearch(''); setStoneColorPopoverOpen(false); }}>{color}</div>
                                                                        ))}
                                                                        {stoneColors.filter((color: string) => color.toLowerCase().includes(stoneColorSearch.toLowerCase())).length === 0 && (
                                                                            <div className="px-3 py-2 text-sm text-muted-foreground text-center">{isEffectiveStoneColorsLoading ? 'Loading stone colors...' : 'No stone colors found'}</div>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </PopoverContent>
                                                        </Popover>
                                                        <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                            {/* Stone Thickness */}
                                            <FormField
                                                control={form.control}
                                                name="stoneThickness"
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel>Stone Thickness (cm) *</FormLabel>
                                                        <Popover open={thicknessPopoverOpen} onOpenChange={setThicknessPopoverOpen}>
                                                            <PopoverTrigger asChild>
                                                                <FormControl>
                                                                    <Button variant="outline" className="w-full justify-between h-[48px] px-4 text-sm border-input shadow-xs shadow-black/5" disabled={isLoadingStoneThicknesses}>
                                                                        <span className={!field.value ? "text-muted-foreground" : ""}>{isLoadingStoneThicknesses ? 'Loading...' : (field.value || "Select thickness")}</span>
                                                                        <ChevronDown className="h-4 w-4 opacity-60" />
                                                                    </Button>
                                                                </FormControl>
                                                            </PopoverTrigger>
                                                            <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
                                                                <div className="p-2">
                                                                    <div className="flex items-center justify-between mb-2"><span className="text-sm font-medium">Thickness</span><Popover open={showAddThickness} onOpenChange={setShowAddThickness}><PopoverTrigger asChild><Button variant="ghost" size="sm" className="h-7 px-2"><Plus className="w-3 h-3 mr-1" />Add</Button></PopoverTrigger><PopoverContent className="w-80" align="end"><div className="space-y-3"><div><Label htmlFor="newThickness">Thickness (cm)</Label><Input id="newThickness" placeholder="Enter thickness (cm)" value={newThickness} onChange={(e) => setNewThickness(e.target.value)} /></div><div className="flex justify-end gap-2"><Button variant="outline" size="sm" onClick={() => setShowAddThickness(false)}>Cancel</Button><Button size="sm" onClick={handleAddThickness}>Add</Button></div></div></PopoverContent></Popover></div>
                                                                    <div className="relative mb-2"><Search className="absolute top-1/2 left-3 -translate-y-1/2 h-4 w-4 text-text-foreground" /><Input placeholder="Search thickness" className="pl-8" value={thicknessSearch} onChange={(e) => setThicknessSearch(e.target.value)} /></div>
                                                                    <div className="space-y-1 max-h-48 overflow-y-auto">{filteredThicknessOptions.map((thickness: string) => (<div key={thickness} className="px-3 py-2 hover:bg-accent cursor-pointer rounded text-sm" onClick={() => { field.onChange(thickness); setThicknessSearch(''); setThicknessPopoverOpen(false); }}>{thickness}</div>))}{filteredThicknessOptions.length === 0 && <div className="px-3 py-2 text-sm text-muted-foreground text-center">No thickness options found</div>}</div>
                                                                </div>
                                                            </PopoverContent>
                                                        </Popover>
                                                        <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                            {/* Edge */}
                                            <FormField
                                                control={form.control}
                                                name="edge"
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel>Edge *</FormLabel>
                                                        <Popover open={edgePopoverOpen} onOpenChange={setEdgePopoverOpen}>
                                                            <PopoverTrigger asChild>
                                                                <FormControl>
                                                                    <Button variant="outline" className="w-full justify-between h-[48px] px-4 text-sm border-input shadow-xs shadow-black/5" disabled={isLoadingEdges}>
                                                                        <span className={!field.value ? "text-muted-foreground" : ""}>{isLoadingEdges ? 'Loading...' : (field.value || "Select edge")}</span>
                                                                        <ChevronDown className="h-4 w-4 opacity-60" />
                                                                    </Button>
                                                                </FormControl>
                                                            </PopoverTrigger>
                                                            <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
                                                                <div className="p-2">
                                                                    <div className="flex items-center justify-between mb-2"><span className="text-sm font-medium">Edges</span><Popover open={showAddEdge} onOpenChange={setShowAddEdge}><PopoverTrigger asChild><Button variant="ghost" size="sm" className="h-7 px-2"><Plus className="w-3 h-3 mr-1" />Add</Button></PopoverTrigger><PopoverContent className="w-80" align="end"><div className="space-y-3"><div><Label htmlFor="newEdge">Edge Name</Label><Input id="newEdge" placeholder="Enter edge name" value={newEdge} onChange={(e) => setNewEdge(e.target.value)} /></div><div className="flex justify-end gap-2"><Button variant="outline" size="sm" onClick={() => setShowAddEdge(false)}>Cancel</Button><Button size="sm" onClick={handleAddEdge}>Add</Button></div></div></PopoverContent></Popover></div>
                                                                    <div className="relative mb-2"><Search className="absolute top-1/2 left-3 -translate-y-1/2 h-4 w-4 text-text-foreground" /><Input placeholder="Search edge" className="pl-8" value={edgeSearch} onChange={(e) => setEdgeSearch(e.target.value)} /></div>
                                                                    <div className="space-y-1 max-h-48 overflow-y-auto">{filteredEdgeOptions.map((edge: string) => (<div key={edge} className="px-3 py-2 hover:bg-accent cursor-pointer rounded text-sm" onClick={() => { field.onChange(edge); setEdgeSearch(''); setEdgePopoverOpen(false); }}>{edge}</div>))}{filteredEdgeOptions.length === 0 && <div className="px-3 py-2 text-sm text-muted-foreground text-center">No edge options found</div>}</div>
                                                                </div>
                                                            </PopoverContent>
                                                        </Popover>
                                                        <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                            {/* Total Sq Ft */}
                                            <FormField control={form.control} name="totalSqFt" render={({ field }) => (<FormItem><FormLabel>Total Sq Ft *</FormLabel><FormControl><Input placeholder="Enter total size" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                            {/* Revenue */}
                                            <FormField control={form.control} name="revenue" render={({ field }) => (<FormItem><FormLabel>Revenue ($) </FormLabel><FormControl><Input placeholder="Enter revenue amount" type="text" inputMode="decimal" value={field.value} onChange={field.onChange} onWheel={(e) => e.currentTarget.blur()} /></FormControl><FormMessage /></FormItem>)} />
                                            {/* Cost of Stone */}
                                            <FormField control={form.control} name="cost_of_stone" render={({ field }) => (<FormItem><FormLabel>Cost of Stone ($) </FormLabel><FormControl><Input placeholder="Enter cost of stone" type="text" inputMode="decimal" value={field.value} onChange={field.onChange} onWheel={(e) => e.currentTarget.blur()} /></FormControl><FormMessage /></FormItem>)} />
                                            {/* Sales Person */}
                                            <FormField
                                                control={form.control}
                                                name="selectedSalesPerson"
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel>Select Sales Person *</FormLabel>
                                                        <Select onValueChange={field.onChange} value={field.value} disabled={isLoadingSalesPersons}>
                                                            <FormControl><SelectTrigger><SelectValue placeholder={isLoadingSalesPersons ? 'Loading sales persons...' : 'Select salesperson'} /></SelectTrigger></FormControl>
                                                            <SelectContent className="max-h-[200px] overflow-y-auto">
                                                                {salesPersons.map((person: any) => <SelectItem key={person.id} value={person.name}>{person.name}</SelectItem>)}
                                                                {salesPersons.length === 0 && <div className="px-3 py-2 text-sm text-muted-foreground text-center">No sales persons found</div>}
                                                            </SelectContent>
                                                        </Select>
                                                        <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                        </div>
                                        {/* Checkboxes - NOW DISABLED */}
                                        <div>
                                            {checkboxLogicError && (
                                                <Alert className="mb-4 border-red-200 bg-red-50">
                                                    <AlertCircle className="h-4 w-4 text-red-600" />
                                                    <AlertTitle className="text-red-800">
                                                        {checkboxLogicError}
                                                    </AlertTitle>
                                                </Alert>
                                            )}
                                            <div className="gap-3 flex flex-wrap">
                                                <FormField
                                                    control={form.control}
                                                    name="templateNotNeeded"
                                                    render={({ field }) => (
                                                        <FormItem className="flex flex-row items-center space-x-3 space-y-0">
                                                            <FormControl>
                                                                <Checkbox
                                                                    checked={field.value}
                                                                    onCheckedChange={(checked) =>
                                                                        handleCheckboxToggle('templateNotNeeded', checked === true, field.onChange)
                                                                    }
                                                                    disabled={!isSuperAdmin}
                                                                />
                                                            </FormControl>
                                                            <FormLabel className="font-normal">Template not needed</FormLabel>
                                                        </FormItem>
                                                    )}
                                                />
                                                <FormField
                                                    control={form.control}
                                                    name="draftNotNeeded"
                                                    render={({ field }) => (
                                                        <FormItem className="flex flex-row items-center space-x-3 space-y-0">
                                                            <FormControl>
                                                                <Checkbox
                                                                    checked={field.value}
                                                                    onCheckedChange={(checked) =>
                                                                        handleCheckboxToggle('draftNotNeeded', checked === true, field.onChange)
                                                                    }
                                                                    disabled={!isSuperAdmin}
                                                                />
                                                            </FormControl>
                                                            <FormLabel className="font-normal">Draft not needed</FormLabel>
                                                        </FormItem>
                                                    )}
                                                />
                                                <FormField
                                                    control={form.control}
                                                    name="slabSmithCustNotNeeded"
                                                    render={({ field }) => (
                                                        <FormItem className="flex flex-row items-center space-x-3 space-y-0">
                                                            <FormControl>
                                                                <Checkbox
                                                                    checked={field.value}
                                                                    onCheckedChange={(checked) =>
                                                                        handleCheckboxToggle('slabSmithCustNotNeeded', checked === true, field.onChange)
                                                                    }
                                                                    disabled={!isSuperAdmin}
                                                                />
                                                            </FormControl>
                                                            <FormLabel className="font-normal">SlabSmith (Cust) not needed</FormLabel>
                                                        </FormItem>
                                                    )}
                                                />

                                                <FormField
                                                    control={form.control}
                                                    name="slabSmithAGNotNeeded"
                                                    render={({ field }) => (
                                                        <FormItem className="flex flex-row items-center space-x-3 space-y-0">
                                                            <FormControl>
                                                                <Checkbox
                                                                    checked={field.value}
                                                                    onCheckedChange={(checked) =>
                                                                        handleCheckboxToggle('slabSmithAGNotNeeded', checked === true, field.onChange)
                                                                    }
                                                                    disabled={!isSuperAdmin}
                                                                />
                                                            </FormControl>
                                                            <FormLabel className="font-normal">Slab smith (AG) not needed</FormLabel>
                                                        </FormItem>
                                                    )}
                                                />
                                                <FormField
                                                    control={form.control}
                                                    name="sctNotNeeded"
                                                    render={({ field }) => (
                                                        <FormItem className="flex flex-row items-center space-x-3 space-y-0">
                                                            <FormControl>
                                                                <Checkbox
                                                                    checked={field.value}
                                                                    onCheckedChange={(checked) =>
                                                                        handleCheckboxToggle('sctNotNeeded', checked === true, field.onChange)
                                                                    }
                                                                    disabled={!isSuperAdmin}
                                                                />
                                                            </FormControl>
                                                            <FormLabel className="font-normal">SCT not needed</FormLabel>
                                                        </FormItem>
                                                    )}
                                                />
                                                <FormField
                                                    control={form.control}
                                                    name="finalProgrammingNotNeeded"
                                                    render={({ field }) => (
                                                        <FormItem className="flex flex-row items-center space-x-3 space-y-0">
                                                            <FormControl>
                                                                <Checkbox
                                                                    checked={field.value}
                                                                    onCheckedChange={(checked) =>
                                                                        handleCheckboxToggle('finalProgrammingNotNeeded', checked === true, field.onChange)
                                                                    }
                                                                    disabled={!isSuperAdmin}
                                                                />
                                                            </FormControl>
                                                            <FormLabel className="font-normal" title="Skips Final Programming: after the cut list the FAB goes straight to the Shop">No FP needed</FormLabel>
                                                        </FormItem>
                                                    )}
                                                />
                                            </div>
                                        </div>
                                        {/* Notes */}
                                        <FormField control={form.control} name="notes" render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Notes</FormLabel>
                                                {migratedNotes.length > 0 && (
                                                    <div className="rounded-lg border border-border bg-muted/40 p-3">
                                                        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Migrated data</p>
                                                        <dl className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
                                                            {migratedNotes.map(({ label, value }) => (
                                                                <div key={label} className="flex justify-between gap-3 border-b border-border/60 pb-1 last:border-b-0">
                                                                    <dt className="text-muted-foreground">{label}</dt>
                                                                    <dd className="text-right font-medium text-foreground">{value}</dd>
                                                                </div>
                                                            ))}
                                                        </dl>
                                                    </div>
                                                )}
                                                <FormControl><Textarea placeholder="Type here..." {...field} rows={4} /></FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )} />
                                    </CardContent>
                                    <CardFooter className='flex justify-between items-center'>
                                        <Link to="/sales" className="flex flex-nowrap items-center gap-2 text-sm text-primary underline"><ArrowLeft className="w-4 h-4" /> Back to Fabs</Link>
                                        <div className="flex items-center justify-end gap-3"><Link to="/sales"><Button variant="outline" type="button">Cancel</Button></Link><Button type="submit" disabled={isSubmitting || isLoadingFormData || !hasInitialDataLoaded}>{isSubmitting ? (<><LoaderCircleIcon className="mr-2 h-4 w-4 animate-spin" /> Updating...</>) : 'Update FAB'}</Button></div>
                                    </CardFooter>
                                </Card>
                            </form>
                        </Form>
                    </div>
                </div>
            </Container>
            <Dialog open={showAgRedoModal} onOpenChange={setShowAgRedoModal}>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>AG REDO Details</DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="">
                            <Label htmlFor="costPerSqft" className="text-right">
                                Cost / SQFT
                            </Label>
                            <Input
                                id="costPerSqft"
                                type="number"
                                step="0.01"
                                placeholder="0.00"
                                value={costPerSqft}
                                onChange={(e) => setCostPerSqft(e.target.value)}
                                className=""
                            />
                        </div>
                        <div className="grid  items-center gap-4">
                            <Label htmlFor="redoDepartment" className="">
                                Department
                            </Label>
                            <Select value={redoDepartment} onValueChange={setRedoDepartment}>
                                <SelectTrigger className="">
                                    <SelectValue placeholder="Select department" />
                                </SelectTrigger>
                                <SelectContent>
                                    {isLoadingDepartments ? (
                                        <SelectItem value="loading" disabled>Loading...</SelectItem>
                                    ) : (
                                        departmentsData?.items?.map((dept: any) => (
                                            <SelectItem key={dept.id} value={String(dept.id)}>
                                                {dept.name}
                                            </SelectItem>
                                        ))
                                    )}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className=" ">
                            <Label htmlFor="redoRequestedBy" className="text-right">
                                Employee
                            </Label>
                            <Select value={redoRequestedBy} onValueChange={setRedoRequestedBy}>
                                <SelectTrigger className="">
                                    <SelectValue placeholder="Select employee" />
                                </SelectTrigger>
                                <SelectContent>
                                    {isLoadingEmployees ? (
                                        <SelectItem value="loading" disabled>Loading...</SelectItem>
                                    ) : (
                                        employeesData?.data?.map((emp: any) => (
                                            <SelectItem key={emp.id} value={String(emp.id)}>
                                                {emp.name || `${emp.first_name} ${emp.last_name}`}
                                            </SelectItem>
                                        ))
                                    )}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={handleAgRedoSkip}>
                            Skip
                        </Button>
                        <Button onClick={handleAgRedoSave}>
                            Save
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

        </div>
    );
};

export { EditFabIdForm };
