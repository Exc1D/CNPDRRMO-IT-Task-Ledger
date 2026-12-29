export type TaskStatus = 'Pending' | 'In Progress' | 'Done';

export const TASK_STATUSES: TaskStatus[] = ['Pending', 'In Progress', 'Done'];

export const NEXT_STATUS: Record<TaskStatus, TaskStatus> = {
  Pending: 'In Progress',
  'In Progress': 'Done',
  Done: 'Pending',
};

export type HistoryEntryKind = 'Original' | 'Prior Update';
export type ExportRecordLabel = 'Logged' | 'Original' | 'Prior Update' | 'Current';

/**
 * Validation limits synchronized verbatim with firebase-blueprint.json & firestore.rules.
 */
export const SCHEMA_LIMITS = {
  nameMin: 1,
  nameMax: 80,
  taskMin: 1,
  taskMax: 300,
  notesMax: 1000,
  remarkMin: 1,
  remarkMax: 500,
  datePattern: /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/,
  monthKeyPattern: /^\d{4}-(0[1-9]|1[0-2])$/,
  queryLimit: 500,
  historyQueryLimit: 200,
  minDate: '1900-01-01',
  maxDate: '2199-12-31',
} as const;

export interface TaskLog {
  id: string;
  name: string;
  task: string;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  status: TaskStatus;
  notes: string;
  historyCount: number;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface TaskHistoryEntry {
  id: string;
  taskLogId: string;
  name: string;
  task: string;
  date: string; // YYYY-MM-DD (previous date before move)
  monthKey: string; // YYYY-MM
  status: TaskStatus; // previous status
  notes: string; // previous notes/remarks
  changeRemark: string; // required remark explaining what changed
  entryKind: HistoryEntryKind;
  recordedAt: Date | null;
}

export interface ExportTaskRow {
  recordLabel: ExportRecordLabel;
  date: string;
  monthKey: string;
  name: string;
  task: string;
  status: TaskStatus;
  notes: string;
  isCurrent: boolean;
  sequenceTime: number;
}

export interface TaskLogInput {
  name: string;
  task: string;
  date: string;
  status: TaskStatus;
  notes: string;
}

export interface TaskValidationErrors {
  name?: string;
  task?: string;
  date?: string;
  status?: string;
  notes?: string;
  changeRemark?: string;
}

export interface MonthSummary {
  total: number;
  done: number;
  inProgress: number;
  pending: number;
  completionRate: number;
}

export interface MonthGroup {
  monthKey: string;
  label: string;
  items: TaskLog[];
  doneCount: number;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function deriveMonthKey(dateISO: string): string {
  return dateISO.slice(0, 7);
}

export function formatMonthLabel(monthKey: string): string {
  if (!SCHEMA_LIMITS.monthKeyPattern.test(monthKey)) return monthKey;
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const d = new Date(year, monthIdx, 1);
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function formatDisplayDate(dateISO: string): string {
  if (!SCHEMA_LIMITS.datePattern.test(dateISO)) return dateISO;
  const [yStr, mStr, dStr] = dateISO.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1, Number(dStr));
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function computeSummary(tasks: TaskLog[]): MonthSummary {
  const total = tasks.length;
  let done = 0;
  let inProgress = 0;
  let pending = 0;
  for (const t of tasks) {
    if (t.status === 'Done') done += 1;
    else if (t.status === 'In Progress') inProgress += 1;
    else pending += 1;
  }
  const completionRate = total > 0 ? Math.round((done / total) * 100) : 0;
  return { total, done, inProgress, pending, completionRate };
}

export function sanitizeTaskInput(input: TaskLogInput): TaskLogInput {
  return {
    name: input.name.trim().slice(0, SCHEMA_LIMITS.nameMax),
    task: input.task.trim().slice(0, SCHEMA_LIMITS.taskMax),
    date: input.date.trim(),
    status: TASK_STATUSES.includes(input.status) ? input.status : 'Pending',
    notes: input.notes.trim().slice(0, SCHEMA_LIMITS.notesMax),
  };
}

export function validateDateField(date: string): string | undefined {
  const clean = date.trim();
  if (!SCHEMA_LIMITS.datePattern.test(clean)) {
    return 'Choose a valid date (YYYY-MM-DD).';
  }
  if (clean < SCHEMA_LIMITS.minDate || clean > SCHEMA_LIMITS.maxDate) {
    return 'Date must be between 1900 and 2199.';
  }
  return undefined;
}

export function validateRemarkField(remark: string): string | undefined {
  const clean = remark.trim();
  if (clean.length < SCHEMA_LIMITS.remarkMin) {
    return 'Please add remarks explaining what changed.';
  }
  if (clean.length > SCHEMA_LIMITS.remarkMax) {
    return `Remarks must be ${SCHEMA_LIMITS.remarkMax} characters or fewer.`;
  }
  return undefined;
}

export function validateTaskInput(
  input: TaskLogInput,
  options?: { requireRemark?: boolean; changeRemark?: string },
): TaskValidationErrors {
  const errors: TaskValidationErrors = {};
  const name = input.name.trim();
  const task = input.task.trim();
  const notes = input.notes.trim();

  if (name.length < SCHEMA_LIMITS.nameMin) {
    errors.name = 'Please enter a name.';
  } else if (name.length > SCHEMA_LIMITS.nameMax) {
    errors.name = `Name must be ${SCHEMA_LIMITS.nameMax} characters or fewer.`;
  }

  if (task.length < SCHEMA_LIMITS.taskMin) {
    errors.task = 'Please describe the task.';
  } else if (task.length > SCHEMA_LIMITS.taskMax) {
    errors.task = `Task must be ${SCHEMA_LIMITS.taskMax} characters or fewer.`;
  }

  const dateErr = validateDateField(input.date);
  if (dateErr) errors.date = dateErr;

  if (!TASK_STATUSES.includes(input.status)) {
    errors.status = 'Select a valid status.';
  }

  if (notes.length > SCHEMA_LIMITS.notesMax) {
    errors.notes = `Notes must be ${SCHEMA_LIMITS.notesMax} characters or fewer.`;
  }

  if (options?.requireRemark) {
    const remarkErr = validateRemarkField(options.changeRemark ?? '');
    if (remarkErr) errors.changeRemark = remarkErr;
  }

  return errors;
}
