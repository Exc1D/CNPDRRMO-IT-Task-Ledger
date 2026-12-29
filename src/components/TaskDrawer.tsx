import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Loader2, Plus, X } from 'lucide-react';
import {
  formatDisplayDate,
  getTodayISO,
  SCHEMA_LIMITS,
  TASK_STATUSES,
  validateTaskInput,
  type TaskLog,
  type TaskLogInput,
  type TaskStatus,
  type TaskValidationErrors,
} from '../types/task';

interface TaskDrawerProps {
  open: boolean;
  editingTask: TaskLog | null;
  knownNames: string[];
  onClose: () => void;
  onSave: (
    input: TaskLogInput,
    existingTask: TaskLog | null,
    changeRemark?: string,
  ) => Promise<void>;
}

const EMPTY_FORM = (): TaskLogInput => ({
  name: '',
  task: '',
  date: getTodayISO(),
  status: 'Pending',
  notes: '',
});

export function TaskDrawer({
  open,
  editingTask,
  knownNames,
  onClose,
  onSave,
}: TaskDrawerProps) {
  const [form, setForm] = useState<TaskLogInput>(EMPTY_FORM);
  const [changeRemark, setChangeRemark] = useState('');
  const [errors, setErrors] = useState<TaskValidationErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [savePhase, setSavePhase] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [sheetKey, setSheetKey] = useState(0);
  const nameRef = useRef<HTMLInputElement>(null);

  const statusChanged =
    editingTask !== null && form.status !== editingTask.status;

  useEffect(() => {
    if (open) {
      if (editingTask) {
        setForm({
          name: editingTask.name,
          task: editingTask.task,
          date: editingTask.date,
          status: editingTask.status,
          notes: editingTask.notes,
        });
      } else {
        setForm(EMPTY_FORM());
      }
      setChangeRemark('');
      setErrors({});
      setSavePhase('idle');
      setSheetKey((k) => k + 1);
      window.setTimeout(() => nameRef.current?.focus(), 140);
    }
  }, [open, editingTask]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const updateField = <K extends keyof TaskLogInput>(
    field: K,
    value: TaskLogInput[K],
  ) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      // When changing status while editing, gently default date to today
      if (
        field === 'status' &&
        editingTask &&
        value !== editingTask.status &&
        prev.date === editingTask.date
      ) {
        next.date = getTodayISO();
      }
      return next;
    });
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleSubmit = async (addAnother: boolean) => {
    const validation = validateTaskInput(form, {
      requireRemark: statusChanged,
      changeRemark,
    });
    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      return;
    }

    setSubmitting(true);
    setSavePhase('saving');
    try {
      await onSave(
        form,
        editingTask,
        statusChanged ? changeRemark : undefined,
      );
      setSavePhase('saved');

      if (addAnother && !editingTask) {
        window.setTimeout(() => {
          setForm((prev) => ({
            name: prev.name, // Preserve name for fast consecutive logging
            task: '',
            date: prev.date,
            status: 'Pending',
            notes: '',
          }));
          setChangeRemark('');
          setErrors({});
          setSavePhase('idle');
          setSheetKey((k) => k + 1);
          window.setTimeout(() => {
            const taskEl = document.getElementById('ledger-task-input');
            taskEl?.focus();
          }, 90);
        }, 420);
      } else {
        window.setTimeout(() => {
          onClose();
        }, 380);
      }
    } catch {
      setSavePhase('idle');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-40 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={editingTask ? 'Edit Task' : 'Log Task'}
        >
          {/* Blurred slate backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-900/20 backdrop-blur-[2px]"
          />

          {/* Slide-over sheet */}
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 390, damping: 36, mass: 0.85 }}
            className="relative z-10 flex flex-col w-full max-w-md bg-white border-l border-slate-200 shadow-xl h-full"
          >
            {/* Drawer Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  {editingTask ? 'Edit Entry' : 'Log New Task'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {editingTask
                    ? 'Changing status archives the previous entry automatically.'
                    : 'Sorted automatically by month once saved.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close panel"
                className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Form body with fresh-sheet slide reset on "Save & Add Another" */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSubmit(false);
              }}
              className="flex-1 overflow-y-auto px-6 py-5"
              noValidate
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={sheetKey}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-5"
                >
                  {/* Name */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="ledger-name-input"
                        className="text-xs font-medium text-slate-700"
                      >
                        Name <span className="text-blue-700">*</span>
                      </label>
                      {form.name.length > SCHEMA_LIMITS.nameMax - 20 && (
                        <span className="font-mono tabular-nums text-[11px] text-slate-400">
                          {form.name.length}/{SCHEMA_LIMITS.nameMax}
                        </span>
                      )}
                    </div>
                    <input
                      ref={nameRef}
                      id="ledger-name-input"
                      type="text"
                      list="it-log-book-known-names"
                      maxLength={SCHEMA_LIMITS.nameMax}
                      value={form.name}
                      onChange={(e) => updateField('name', e.target.value)}
                      placeholder="e.g., David Aviado"
                      className={`w-full px-3 py-2 text-sm bg-white border rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/15 focus:border-blue-700 transition-colors ${
                        errors.name ? 'border-red-400' : 'border-slate-200'
                      }`}
                    />
                    <datalist id="it-log-book-known-names">
                      {knownNames.map((n) => (
                        <option key={n} value={n} />
                      ))}
                    </datalist>
                    {errors.name && (
                      <p className="mt-1 text-xs text-red-600">{errors.name}</p>
                    )}
                  </div>

                  {/* Task */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="ledger-task-input"
                        className="text-xs font-medium text-slate-700"
                      >
                        Task <span className="text-blue-700">*</span>
                      </label>
                      {form.task.length > SCHEMA_LIMITS.taskMax - 60 && (
                        <span className="font-mono tabular-nums text-[11px] text-slate-400">
                          {form.task.length}/{SCHEMA_LIMITS.taskMax}
                        </span>
                      )}
                    </div>
                    <textarea
                      id="ledger-task-input"
                      rows={3}
                      maxLength={SCHEMA_LIMITS.taskMax}
                      value={form.task}
                      onChange={(e) => updateField('task', e.target.value)}
                      placeholder="What needs to be logged or completed?"
                      className={`w-full px-3 py-2 text-sm bg-white border rounded-lg text-slate-900 placeholder:text-slate-400 resize-none focus:outline-none focus:ring-2 focus:ring-blue-700/15 focus:border-blue-700 transition-colors leading-relaxed ${
                        errors.task ? 'border-red-400' : 'border-slate-200'
                      }`}
                    />
                    {errors.task && (
                      <p className="mt-1 text-xs text-red-600">{errors.task}</p>
                    )}
                  </div>

                  {/* Date */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="ledger-date-input"
                        className="text-xs font-medium text-slate-700"
                      >
                        Date <span className="text-blue-700">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => updateField('date', getTodayISO())}
                        className="text-[11px] font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                      >
                        Today
                      </button>
                    </div>
                    <input
                      id="ledger-date-input"
                      type="date"
                      value={form.date}
                      min={SCHEMA_LIMITS.minDate}
                      max={SCHEMA_LIMITS.maxDate}
                      onChange={(e) => updateField('date', e.target.value)}
                      className={`w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700/15 focus:border-blue-700 transition-colors ${
                        errors.date ? 'border-red-400' : 'border-slate-200'
                      }`}
                    />
                    {errors.date && (
                      <p className="mt-1 text-xs text-red-600">{errors.date}</p>
                    )}
                  </div>

                  {/* Status with gliding shared-element pill */}
                  <div>
                    <span className="block text-xs font-medium text-slate-700 mb-1.5">
                      Status
                    </span>
                    <div
                      className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg"
                      role="radiogroup"
                      aria-label="Task status"
                    >
                      {TASK_STATUSES.map((statusOption: TaskStatus) => {
                        const active = form.status === statusOption;
                        return (
                          <button
                            key={statusOption}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => updateField('status', statusOption)}
                            className={`relative px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                              active
                                ? statusOption === 'Done'
                                  ? 'text-emerald-700'
                                  : statusOption === 'In Progress'
                                    ? 'text-amber-700'
                                    : 'text-slate-900'
                                : 'text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="drawerStatusPill"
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

                  {/* Conditional Required Remarks when changing status inside Edit drawer */}
                  <AnimatePresence initial={false}>
                    {statusChanged && editingTask ? (
                      <motion.div
                        key="status-remark"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="pt-1">
                          <div className="flex items-center justify-between mb-1.5">
                            <label
                              htmlFor="drawer-change-remark"
                              className="text-xs font-medium text-slate-800"
                            >
                              Remarks on what changed <span className="text-blue-700">*</span>
                            </label>
                            <span className="font-mono tabular-nums text-[11px] text-slate-400">
                              {changeRemark.length}/{SCHEMA_LIMITS.remarkMax}
                            </span>
                          </div>
                          <textarea
                            id="drawer-change-remark"
                            rows={3}
                            maxLength={SCHEMA_LIMITS.remarkMax}
                            value={changeRemark}
                            onChange={(e) => {
                              setChangeRemark(e.target.value);
                              if (errors.changeRemark) {
                                setErrors((prev) => ({ ...prev, changeRemark: undefined }));
                              }
                            }}
                            placeholder={`Required when moving from ${editingTask.status} to ${form.status}...`}
                            className={`w-full px-3 py-2 text-sm bg-blue-50/30 border rounded-lg text-slate-900 placeholder:text-slate-400 resize-none focus:outline-none focus:ring-2 focus:ring-blue-700/15 focus:border-blue-700 transition-colors leading-relaxed ${
                              errors.changeRemark ? 'border-red-400' : 'border-blue-200'
                            }`}
                          />
                          {errors.changeRemark ? (
                            <p className="mt-1 text-xs text-red-600">
                              {errors.changeRemark}
                            </p>
                          ) : (
                            <p className="mt-1 text-[11px] text-slate-500">
                              Previous entry ({formatDisplayDate(editingTask.date)} · {editingTask.status}) will be saved in history and exports.
                            </p>
                          )}
                        </div>
                      </motion.div>
                    ) : (
                      /* Standard Notes / Remarks */
                      <motion.div
                        key="standard-notes"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <label
                            htmlFor="ledger-notes-input"
                            className="text-xs font-medium text-slate-700"
                          >
                            Notes or Remarks
                          </label>
                          <span className="font-mono tabular-nums text-[11px] text-slate-400">
                            {form.notes.length}/{SCHEMA_LIMITS.notesMax}
                          </span>
                        </div>
                        <textarea
                          id="ledger-notes-input"
                          rows={4}
                          maxLength={SCHEMA_LIMITS.notesMax}
                          value={form.notes}
                          onChange={(e) => updateField('notes', e.target.value)}
                          placeholder="Optional context, follow-up details, or remarks..."
                          className={`w-full px-3 py-2 text-sm bg-white border rounded-lg text-slate-900 placeholder:text-slate-400 resize-none focus:outline-none focus:ring-2 focus:ring-blue-700/15 focus:border-blue-700 transition-colors leading-relaxed ${
                            errors.notes ? 'border-red-400' : 'border-slate-200'
                          }`}
                        />
                        {errors.notes && (
                          <p className="mt-1 text-xs text-red-600">{errors.notes}</p>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              </AnimatePresence>
            </form>

            {/* Drawer Footer Actions */}
            <div className="px-6 py-4 bg-slate-50/70 border-t border-slate-200 flex items-center justify-between gap-2">
              {!editingTask ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSubmit(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Save & Add Another
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onClose}
                  className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
              )}

              <motion.button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit(false)}
                whileTap={{ scale: 0.96 }}
                className={`inline-flex items-center justify-center gap-1.5 min-w-[116px] px-4 py-2 text-xs font-semibold text-white rounded-lg transition-colors cursor-pointer disabled:opacity-80 whitespace-nowrap ${
                  savePhase === 'saved'
                    ? 'bg-emerald-700'
                    : 'bg-blue-700 hover:bg-blue-800'
                }`}
              >
                <AnimatePresence mode="wait" initial={false}>
                  {savePhase === 'saving' ? (
                    <motion.span
                      key="saving"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      className="inline-flex items-center gap-1.5"
                    >
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Saving…
                    </motion.span>
                  ) : savePhase === 'saved' ? (
                    <motion.span
                      key="saved"
                      initial={{ scale: 0.7, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                      className="inline-flex items-center gap-1.5"
                    >
                      <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                      {editingTask ? 'Updated' : 'Logged!'}
                    </motion.span>
                  ) : (
                    <motion.span
                      key="idle"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                    >
                      {editingTask ? 'Save Changes' : 'Save Task'}
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
