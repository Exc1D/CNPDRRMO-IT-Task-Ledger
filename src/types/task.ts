export type TaskStatus = 'Pending' | 'In Progress' | 'Done';

export const TASK_STATUSES: TaskStatus[] = ['Pending', 'In Progress', 'Done'];

export const NEXT_STATUS: Record<TaskStatus, TaskStatus> = {
  Pending: 'In Progress',
  'In Progress': 'Done',
  Done: 'Pending',
};

/**
 * Validation limits synchronized verbatim with firebase-blueprint.json & firestore.rules.
 */
export const SCHEMA_LIMITS = {
  nameMin: 1,
  nameMax: 80,
  taskMin: 1,
  taskMax: 300,
  notesMax: 1000,
  datePattern: /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/,
  monthKeyPattern: /^\d{4}-(0[1-9]|1[0-2])$/,
  queryLimit: 500,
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
  createdAt: Date | null;
  updatedAt: Date | null;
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

export function formatShortMonthLabel(monthKey: string): string {
  if (!SCHEMA_LIMITS.monthKeyPattern.test(monthKey)) return monthKey;
  const [yStr, mStr] = monthKey.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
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

export function validateTaskInput(input: TaskLogInput): TaskValidationErrors {
  const errors: TaskValidationErrors = {};
  const name = input.name.trim();
  const task = input.task.trim();
  const date = input.date.trim();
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

  if (!SCHEMA_LIMITS.datePattern.test(date)) {
    errors.date = 'Choose a valid date (YYYY-MM-DD).';
  } else if (date < SCHEMA_LIMITS.minDate || date > SCHEMA_LIMITS.maxDate) {
    errors.date = 'Date must be between 1900 and 2199.';
  }

  if (!TASK_STATUSES.includes(input.status)) {
    errors.status = 'Select a valid status.';
  }

  if (notes.length > SCHEMA_LIMITS.notesMax) {
    errors.notes = `Notes must be ${SCHEMA_LIMITS.notesMax} characters or fewer.`;
  }

  return errors;
}

/**
 * Generates 8 realistic sample entries across the current and previous 2 months.
 * Triggered ONLY by explicit user click on "Load Sample Entries".
 */
export function buildSampleEntries(): TaskLogInput[] {
  const today = new Date();
  const isoOffsetMonth = (monthsAgo: number, day: number): string => {
    const dt = new Date(today.getFullYear(), today.getMonth() - monthsAgo, 1);
    const maxDay = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
    const clampedDay = Math.min(Math.max(1, day), maxDay);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(clampedDay).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  return [
    {
      name: 'Maya Santos',
      task: 'Finalize year-end inventory count and reconcile stock variances',
      date: isoOffsetMonth(0, Math.min(today.getDate(), 28)),
      status: 'Done',
      notes: 'Warehouse A and B matched ledger totals after two manual adjustments.',
    },
    {
      name: 'Daniel Cruz',
      task: 'Prepare monthly operations briefing deck for leadership review',
      date: isoOffsetMonth(0, Math.max(1, today.getDate() - 2)),
      status: 'In Progress',
      notes: 'Charts exported; waiting on final shipping lead-time note from vendor.',
    },
    {
      name: 'Clara Reyes',
      task: 'Audit recurring software subscriptions and flag unused seats',
      date: isoOffsetMonth(0, Math.max(1, today.getDate() - 5)),
      status: 'Pending',
      notes: 'Focus on annual renewals due next quarter.',
    },
    {
      name: 'Marco Villanueva',
      task: 'Verify fire safety signage and restock floor first-aid kits',
      date: isoOffsetMonth(0, Math.max(1, today.getDate() - 8)),
      status: 'Done',
      notes: 'All three zones inspected and signed off.',
    },
    {
      name: 'Maya Santos',
      task: 'Send consolidated supplier invoices to accounting team',
      date: isoOffsetMonth(1, 22),
      status: 'Done',
      notes: 'Uploaded to shared folder under Batch 11.',
    },
    {
      name: 'Clara Reyes',
      task: 'Update client onboarding checklist with revised SLA timelines',
      date: isoOffsetMonth(1, 14),
      status: 'Done',
      notes: 'Reviewed with support leads; version 2.4 now active.',
    },
    {
      name: 'Daniel Cruz',
      task: 'Schedule preventive maintenance for office network rack and UPS',
      date: isoOffsetMonth(1, 6),
      status: 'In Progress',
      notes: 'Technician confirmed tentative Saturday morning window.',
    },
    {
      name: 'Marco Villanueva',
      task: 'Archive closed support tickets and export quarterly summary CSV',
      date: isoOffsetMonth(2, 19),
      status: 'Done',
      notes: '142 resolved tickets logged and backed up.',
    },
  ];
}
