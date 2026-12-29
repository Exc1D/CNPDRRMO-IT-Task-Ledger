import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Check, Loader2, X } from 'lucide-react';
import {
  deriveMonthKey,
  formatDisplayDate,
  formatMonthLabel,
  getTodayISO,
  NEXT_STATUS,
  SCHEMA_LIMITS,
  TASK_STATUSES,
  validateDateField,
  validateRemarkField,
  type TaskLog,
  type TaskStatus,
} from '../types/task';

interface StatusUpdateModalProps {
  task: TaskLog | null;
  onClose: () => void;
  onConfirm: (
    task: TaskLog,
    nextStatus: TaskStatus,
    newDate: string,
    remark: string,
  ) => Promise<void>;
}

export function StatusUpdateModal({
  task,
  onClose,
  onConfirm,
}: StatusUpdateModalProps) {
  const [nextStatus, setNextStatus] = useState<TaskStatus>('In Progress');
  const [newDate, setNewDate] = useState<string>(getTodayISO);
  const [remark, setRemark] = useState<string>('');
  const [dateError, setDateError] = useState<string | undefined>();
  const [remarkError, setRemarkError] = useState<string | undefined>();
  const [savePhase, setSavePhase] = useState<'idle' | 'saving' | 'saved'>('idle');
  const remarkRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (task) {
      setNextStatus(NEXT_STATUS[task.status]);
      setNewDate(getTodayISO());
      setRemark('');
      setDateError(undefined);
      setRemarkError(undefined);
      setSavePhase('idle');
      window.setTimeout(() => remarkRef.current?.focus(), 140);
    }
  }, [task]);

  useEffect(() => {
    if (!task) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [task, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || savePhase !== 'idle') return;

    const dErr = validateDateField(newDate);
    const rErr = validateRemarkField(remark);
    if (dErr || rErr) {
      setDateError(dErr);
      setRemarkError(rErr);
      return;
    }

    setSavePhase('saving');
    try {
      await onConfirm(task, nextStatus, newDate, remark);
      setSavePhase('saved');
      window.setTimeout(() => {
        onClose();
      }, 360);
    } catch {
      setSavePhase('idle');
    }
  };

  const movesToDifferentMonth =
    task !== null &&
    SCHEMA_LIMITS.datePattern.test(newDate) &&
    deriveMonthKey(newDate) !== task.monthKey;

  const statusTone = (status: TaskStatus) =>
    status === 'Done'
      ? 'text-emerald-700'
      : status === 'In Progress'
        ? 'text-amber-700'
        : 'text-slate-600';

  return (
    <AnimatePresence>
      {task && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Update task status"
        >
          {/* Blurred backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-900/25 backdrop-blur-[2px]"
          />

          {/* Centered tactile sheet */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: 'spring', stiffness: 460, damping: 32 }}
            className="relative z-10 w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3.5 border-b border-slate-100">
              <div className="min-w-0">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Update Status
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {task.name}
                  <span className="mx-1.5 text-slate-300">·</span>
                  {task.task}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close prompt"
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} noValidate>
              <div className="px-5 py-4 space-y-4">
                {/* Quiet transition summary line */}
                <div className="flex items-center gap-2 text-xs bg-slate-50 border border-slate-200/75 rounded-lg px-3 py-2">
                  <span className={`font-medium ${statusTone(task.status)}`}>
                    {task.status}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-400">
                    ({formatDisplayDate(task.date)})
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400 mx-0.5 shrink-0" />
                  <span className={`font-semibold ${statusTone(nextStatus)}`}>
                    {nextStatus}
                  </span>
                </div>

                {/* New Status gliding selector */}
                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-1.5">
                    New Status
                  </span>
                  <div
                    className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg"
                    role="radiogroup"
                    aria-label="Select new status"
                  >
                    {TASK_STATUSES.map((statusOption) => {
                      const active = nextStatus === statusOption;
                      return (
                        <button
                          key={statusOption}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setNextStatus(statusOption)}
                          className={`relative px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? statusTone(statusOption)
                              : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="modalStatusPill"
                              transition={{ type: 'spring', stiffness: 520, damping: 32 }}
                              className="absolute inset-0 bg-white rounded-md shadow-sm"
                            />
                          )}
                          <span className="relative z-10">{statusOption}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Editable Date (defaults to today) */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="status-update-date"
                      className="text-xs font-medium text-slate-700"
                    >
                      New Entry Date <span className="text-blue-700">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setNewDate(getTodayISO());
                        setDateError(undefined);
                      }}
                      className="text-[11px] font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                    >
                      Today
                    </button>
                  </div>
                  <input
                    id="status-update-date"
                    type="date"
                    value={newDate}
                    min={SCHEMA_LIMITS.minDate}
                    max={SCHEMA_LIMITS.maxDate}
                    onChange={(e) => {
                      setNewDate(e.target.value);
                      if (dateError) setDateError(undefined);
                    }}
                    className={`w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700/15 focus:border-blue-700 transition-colors ${
                      dateError ? 'border-red-400' : 'border-slate-200'
                    }`}
                  />
                  {dateError ? (
                    <p className="mt-1 text-xs text-red-600">{dateError}</p>
                  ) : movesToDifferentMonth ? (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Nudges entry to <span className="font-medium text-slate-700">{formatMonthLabel(deriveMonthKey(newDate))}</span>. Previous snapshot stays preserved in history and exports.
                    </p>
                  ) : (
                    <p className="mt-1 text-[11px] text-slate-400">
                      Previous entry ({formatDisplayDate(task.date)}) will be kept in history and exports.
                    </p>
                  )}
                </div>

                {/* Required Remarks */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="status-update-remark"
                      className="text-xs font-medium text-slate-700"
                    >
                      Remarks on what changed <span className="text-blue-700">*</span>
                    </label>
                    <span className="font-mono tabular-nums text-[11px] text-slate-400">
                      {remark.length}/{SCHEMA_LIMITS.remarkMax}
                    </span>
                  </div>
                  <textarea
                    ref={remarkRef}
                    id="status-update-remark"
                    rows={3}
                    maxLength={SCHEMA_LIMITS.remarkMax}
                    value={remark}
                    onChange={(e) => {
                      setRemark(e.target.value);
                      if (remarkError) setRemarkError(undefined);
                    }}
                    placeholder="Summarize progress, reason for change, or handoff notes..."
                    className={`w-full px-3 py-2 text-sm bg-white border rounded-lg text-slate-900 placeholder:text-slate-400 resize-none focus:outline-none focus:ring-2 focus:ring-blue-700/15 focus:border-blue-700 transition-colors leading-relaxed ${
                      remarkError ? 'border-red-400' : 'border-slate-200'
                    }`}
                  />
                  {remarkError && (
                    <p className="mt-1 text-xs text-red-600">{remarkError}</p>
                  )}
                </div>
              </div>

              {/* Footer */}
              <div className="px-5 py-3.5 bg-slate-50/70 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={savePhase === 'saving'}
                  className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
                <motion.button
                  type="submit"
                  disabled={savePhase !== 'idle'}
                  whileTap={{ scale: 0.96 }}
                  className={`inline-flex items-center justify-center gap-1.5 min-w-[126px] px-4 py-2 text-xs font-semibold text-white rounded-lg transition-colors cursor-pointer disabled:opacity-85 whitespace-nowrap ${
                    savePhase === 'saved'
                      ? 'bg-emerald-700'
                      : nextStatus === 'Done'
                        ? 'bg-emerald-700 hover:bg-emerald-800'
                        : 'bg-blue-700 hover:bg-blue-800'
                  }`}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    {savePhase === 'saving' ? (
                      <motion.span
                        key="saving"
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -5 }}
                        className="inline-flex items-center gap-1.5"
                      >
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Updating…
                      </motion.span>
                    ) : savePhase === 'saved' ? (
                      <motion.span
                        key="saved"
                        initial={{ scale: 0.7, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                        className="inline-flex items-center gap-1.5"
                      >
                        <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                        Updated!
                      </motion.span>
                    ) : (
                      <motion.span
                        key="idle"
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -5 }}
                      >
                        Update Status
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
