// StopModal.tsx
import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useStopTemplaterTimerMutation } from '@/store/api/jobTimers';

// ✅ Require sqftTemplated as a positive number
const stopSchema = z.object({
  sqftTemplated: z
    .string()
    .min(1, "Sqft Templated is required")
    .transform(val => Number(val))
    .refine(val => !isNaN(val) && val > 0, "Must be a positive number"),
  sqftNotTemplated: z
    .string()
    .optional()
    .transform(val => (val === '' ? undefined : Number(val)))
    .refine(val => val === undefined || (!isNaN(val) && val >= 0), "Must be a non-negative number if provided"),
});

type StopData = z.infer<typeof stopSchema>;

interface StopModalProps {
  open: boolean;
  onClose: (success?: boolean) => void;
  jobId: number;
  jobNumber?: string;
  templaterId: number;
  fabId?: number;
  onStopSuccess?: () => void;
}

export const StopModal = ({ open, onClose, jobId, jobNumber, templaterId, fabId, onStopSuccess }: StopModalProps) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [stopTimer] = useStopTemplaterTimerMutation();

  const form = useForm<StopData>({
    resolver: zodResolver(stopSchema),
    defaultValues: {
      sqftTemplated: '',
      sqftNotTemplated: '',
    },
    mode: "onChange", // ✅ enables real-time validation
  });

  const handleSubmit = async (values: StopData) => {
    setIsSubmitting(true);
    try {
      await stopTimer({
        job_id: jobId,
        templater_id: templaterId,
        fab_id: fabId,
        sqft_templated: values.sqftTemplated,
        sqft_not_templated: values.sqftNotTemplated,
      }).unwrap();
      toast.success('Job submitted successfully');
      onClose(true);
      if (onStopSuccess) onStopSuccess();
    } catch (error: any) {
      toast.error(error?.data?.message || 'Failed to submit job');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={() => onClose(false)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="border-b">
            <DialogTitle className="text-[16px] font-semibold py-2">
              Submit Job
              <span className="ml-3 text-sm font-normal text-muted-foreground">
                Job No: {jobNumber || jobId}
              </span>
            </DialogTitle>
          </div>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6 p-4">
            <FormField
              control={form.control}
              name="sqftTemplated"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Sqft Templated *</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      placeholder="Enter square feet templated"
                      {...field}
                      value={field.value ?? ''}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="sqftNotTemplated"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Sqft Not Templated</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      placeholder="Enter square feet not templated"
                      {...field}
                      value={field.value ?? ''}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex justify-end gap-3 pt-4 border-t">
              <Button type="button" variant="outline" onClick={() => onClose(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting || !form.formState.isValid}
              >
                {isSubmitting ? 'Submitting...' : 'Confirm Submit'}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};