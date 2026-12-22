import { useState, useEffect } from 'react';
import { SessionTimerPanel } from '@/components/common/session-timer-panel';
import { parseServerDateTime } from '@/utils/date-utils';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface TimeTrackingComponentProps {
  isDrafting: boolean;
  isPaused: boolean;
  totalTime: number;
  draftStart?: Date | null;
  draftEnd?: Date | null;
  sessionData?: any;
  isFabOnHold?: boolean;

  onStart: (startDate: Date) => void | Promise<void>;
  onPause: (data?: { note?: string; sqft_drafted?: string; work_percentage_done?: string }) => void | Promise<void>;
  onResume: (data?: { note?: string; sqft_drafted?: string }) => void | Promise<void>;
  onEnd: (endDate: Date) => void;
  onOnHold?: (data?: { note?: string; sqft_drafted?: string; work_percentage_done?: string }) => void | Promise<void>;

  onTimeUpdate: (time: number) => void;
  hasEnded: boolean;
  pendingFilesCount?: number;
  uploadedFilesCount?: number;
  defaultWorkPercentage?: string;   // ✨
  defaultSqftDrafted?: string;      // ✨
}

// Helper: parse server timestamp as UTC
// Tolerates naive, Z-suffixed and offset timestamps; never yields an Invalid Date.
const parseUTCDate = (dateStr: string | undefined): Date | undefined => parseServerDateTime(dateStr);

export const TimeTrackingComponent = ({
  isDrafting,
  isPaused,
  totalTime,
  draftStart,
  draftEnd,
  sessionData,
  isFabOnHold = false,
  onStart,
  onPause,
  onResume,
  onEnd,
  onOnHold,
  onTimeUpdate,
  hasEnded,
  pendingFilesCount = 0,
  uploadedFilesCount = 0,
  defaultWorkPercentage = '',
  defaultSqftDrafted = '',
}: TimeTrackingComponentProps) => {

  const [startTime, setStartTime] = useState<Date | null>(null);
  const [pausedTime, setPausedTime] = useState<Date | null>(null);
  const [totalPausedTime, setTotalPausedTime] = useState<number>(0);
  const [endTime, setEndTime] = useState<Date | null>(null);
  const [currentTime, setCurrentTime] = useState<Date>(new Date());
  const [isStarting, setIsStarting] = useState(false);

  const [pauseNote, setPauseNote] = useState<string>('');
  const [pauseSqFt, setPauseSqFt] = useState<string>('');
  const [pauseWorkPercentage, setPauseWorkPercentage] = useState<string>('');
  const [resumeNote, setResumeNote] = useState<string>('');
  const [resumeSqFt, setResumeSqFt] = useState<string>('');
  const [onHoldNote, setOnHoldNote] = useState<string>('');
  const [onHoldSqFt, setOnHoldSqFt] = useState<string>('');
  const [onHoldWorkPercentage, setOnHoldWorkPercentage] = useState<string>('');
  const [showPauseModal, setShowPauseModal] = useState(false);
  const [showResumeModal, setShowResumeModal] = useState(false);
  const [showOnHoldModal, setShowOnHoldModal] = useState(false);

  // ── Sync timestamps ──────────────────────────────────────────────────────
  useEffect(() => {
    if (sessionData?.data) {
      const session = sessionData.data;
      // Paused time must come from the server; local tracking resets to 0 on reload,
      // which made a running timer count every earlier pause as work.
      if (typeof session.total_pause_duration === 'number') {
        setTotalPausedTime(session.total_pause_duration);
      }
      if (session.current_session_start_time) {
        setStartTime(parseUTCDate(session.current_session_start_time) || null);
      } else if (draftStart) {
        setStartTime(draftStart);
      }
      if (session.status === 'ended' && session.last_action_time) {
        setEndTime(parseUTCDate(session.last_action_time) || null);
      } else if (draftEnd) {
        setEndTime(draftEnd);
      }
      if (session.status === 'paused' && session.current_pause_start_time) {
        setPausedTime(parseUTCDate(session.current_pause_start_time) || null);
      }
    } else if (draftStart) {
      setStartTime(draftStart);
      if (draftEnd) setEndTime(draftEnd);
    }
  }, [sessionData, draftStart, draftEnd]);

  // ── Live timer ──────────────────────────────────────────────────────────
  useEffect(() => {
    const interval = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (isDrafting && !isPaused && startTime && !hasEnded) {
      const elapsed = Math.floor((currentTime.getTime() - startTime.getTime()) / 1000);
      const adjusted = Math.max(0, elapsed - totalPausedTime);
      onTimeUpdate(adjusted);
    }
  }, [currentTime, isDrafting, isPaused, startTime, totalPausedTime, hasEnded, onTimeUpdate]);

  // ── Handlers ─────────────────────────────────────────────────────────────

  const handleStart = async () => {
    setIsStarting(true);
    const now = new Date();
    setStartTime(now);
    setPausedTime(null);
    setTotalPausedTime(0);
    try {
      await onStart(now);
    } finally {
      setIsStarting(false);
    }
  };

  const handlePause = () => {
    setPauseWorkPercentage(defaultWorkPercentage);
    setPauseSqFt(defaultSqftDrafted);
    setPauseNote('');
    setShowPauseModal(true);
  };

  const confirmPause = async () => {
    if (!pauseWorkPercentage) {
      toast.error('Please select a work percentage before pausing');
      return;
    }

    const now = new Date();
    setPausedTime(now);
    try {
      await onPause({
        note: pauseNote,
        sqft_drafted: pauseSqFt,
        work_percentage_done: pauseWorkPercentage, // ✅ send to backend
      });
      setPauseNote('');
      setPauseSqFt('');
      setPauseWorkPercentage('');
      setShowPauseModal(false);
      toast.success('Session paused');
    } catch (error) {
      console.error('Failed to pause:', error);
      toast.error('Failed to pause CNC session');
    }
  };

  const cancelPause = () => {
    setPauseNote('');
    setPauseSqFt('');
    setPauseWorkPercentage('');
    setShowPauseModal(false);
  };

  const handleResume = () => setShowResumeModal(true);

  const confirmResume = async () => {
    if (startTime && pausedTime) {
      const pausedDuration = Math.floor((new Date().getTime() - pausedTime.getTime()) / 1000);
      setTotalPausedTime(prev => prev + pausedDuration);
    }
    setPausedTime(null);
    try {
      await onResume({ note: resumeNote, sqft_drafted: resumeSqFt });
      setResumeNote('');
      setResumeSqFt('');
      setShowResumeModal(false);
    } catch (error) {
      console.error('Failed to resume:', error);
    }
  };

  const cancelResume = () => {
    setResumeNote('');
    setResumeSqFt('');
    setShowResumeModal(false);
  };

  const handleOnHold = () => {
    setOnHoldWorkPercentage(defaultWorkPercentage);
    setShowOnHoldModal(true);
  };

  const confirmOnHold = async () => {
    if (!isFabOnHold && !onHoldWorkPercentage) {
      toast.error('Please select a work percentage before putting this on hold');
      return;
    }
    const now = new Date();
    setEndTime(now);

    if (startTime && pausedTime) {
      const pausedDuration = Math.floor((now.getTime() - pausedTime.getTime()) / 1000);
      setTotalPausedTime(prev => prev + pausedDuration);
    }

    if ((pendingFilesCount + uploadedFilesCount) === 0) {
      toast.info('No files have been uploaded. Session will be placed on hold.');
    }

    try {
      if (onOnHold) {
        await onOnHold({ note: onHoldNote, sqft_drafted: onHoldSqFt, work_percentage_done: onHoldWorkPercentage });
      }
      setOnHoldNote('');
      setOnHoldSqFt('');
      setOnHoldWorkPercentage('');
      setShowOnHoldModal(false);
    } catch (error) {
      console.error('Failed to put on hold:', error);
    }
  };

  const cancelOnHold = () => {
    setOnHoldNote('');
    setOnHoldSqFt('');
    setOnHoldWorkPercentage('');
    setShowOnHoldModal(false);
  };

  const handleEnd = () => {
    const now = new Date();
    setEndTime(now);

    if (startTime && pausedTime) {
      const pausedDuration = Math.floor((now.getTime() - pausedTime.getTime()) / 1000);
      setTotalPausedTime(prev => prev + pausedDuration);
    }

    if ((pendingFilesCount + uploadedFilesCount) === 0) {
      toast.warning('No files have been uploaded. Please upload files before ending the session.');
    }

    onEnd(now);
  };

  // ── Format helpers ──────────────────────────────────────────────────────

  // ── Render ──────────────────────────────────────────────────────────────

  return (
    <div className="border-none">
      <SessionTimerPanel
        title="CNC session"
        startLabel="Start CNC"
        permissionSubject="CNC Programming"
        isActive={isDrafting}
        isPaused={isPaused}
        hasEnded={hasEnded}
        isStarting={isStarting}
        isFabOnHold={isFabOnHold}
        startTime={startTime}
        pausedTime={pausedTime}
        endTime={endTime}
        totalSeconds={totalTime}
        onStart={handleStart}
        onPause={handlePause}
        onResume={handleResume}
        onOnHold={handleOnHold}
      />

      {/* ── MODALS ────────────────────────────────────────────────────────── */}

      <Dialog open={showPauseModal} onOpenChange={setShowPauseModal}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Pause CNC Session</DialogTitle>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <div>
              <label htmlFor="pause-sqft" className="block text-sm font-medium mb-2">
                Square Feet Completed So Far
              </label>
              <Input
                id="pause-sqft"
                value={pauseSqFt}
                onChange={(e) => setPauseSqFt(e.target.value)}
                placeholder="Enter square feet completed"
              />
            </div>

            <div>
              <label htmlFor="pause-work-percentage" className="block text-sm font-medium mb-2">
                Work Percentage *
              </label>
              <Select value={pauseWorkPercentage} onValueChange={setPauseWorkPercentage}>
                <SelectTrigger id="pause-work-percentage">
                  <SelectValue placeholder="Select work percentage" />
                </SelectTrigger>
                <SelectContent className="max-h-[200px] overflow-y-auto">
                  {[0,10,20,30,40,50,60,70,80,90,100].map((v) => (
                    <SelectItem key={v} value={String(v)}>{v}%</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label htmlFor="pause-note" className="block text-sm font-medium mb-2">
                Notes (Optional)
              </label>
              <Textarea
                id="pause-note"
                value={pauseNote}
                onChange={(e) => setPauseNote(e.target.value)}
                placeholder="Add notes about why you're pausing..."
                rows={4}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={cancelPause}>Cancel</Button>
            <Button onClick={confirmPause}>Confirm Pause</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showResumeModal} onOpenChange={setShowResumeModal}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Resume CNC Session</DialogTitle>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={cancelResume}>Cancel</Button>
            <Button onClick={confirmResume}>Confirm Resume</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showOnHoldModal} onOpenChange={setShowOnHoldModal}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Put CNC Session On Hold</DialogTitle>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <div>
              <label htmlFor="onhold-sqft" className="block text-sm font-medium mb-2">
                Total Square Feet Completed So Far
              </label>
              <Input
                id="onhold-sqft"
                value={onHoldSqFt}
                onChange={(e) => setOnHoldSqFt(e.target.value)}
                placeholder="Enter total square feet completed"
              />
            </div>
            <div>
              <label htmlFor="onhold-work-percentage" className="block text-sm font-medium mb-2">
                Work Percentage {!isFabOnHold && '*'}
              </label>
              <Select value={onHoldWorkPercentage} onValueChange={setOnHoldWorkPercentage}>
                <SelectTrigger id="onhold-work-percentage">
                  <SelectValue placeholder="Select work percentage" />
                </SelectTrigger>
                <SelectContent className="max-h-[200px] overflow-y-auto">
                  {[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((v) => (
                    <SelectItem key={v} value={String(v)}>{v}%</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label htmlFor="onhold-note" className="block text-sm font-medium mb-2">
                Notes (Optional)
              </label>
              <Textarea
                id="onhold-note"
                value={onHoldNote}
                onChange={(e) => setOnHoldNote(e.target.value)}
                placeholder="Add notes about why you're putting on hold..."
                rows={4}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={cancelOnHold}>Cancel</Button>
            <Button onClick={confirmOnHold}>Confirm On Hold</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};