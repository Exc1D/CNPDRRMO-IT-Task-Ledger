import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import {
  deriveMonthKey,
  sanitizeTaskInput,
  SCHEMA_LIMITS,
  validateDateField,
  validateRemarkField,
  validateTaskInput,
  type ExportTaskRow,
  type HistoryEntryKind,
  type TaskHistoryEntry,
  type TaskLog,
  type TaskLogInput,
  type TaskStatus,
} from '../types/task';
import { db, handleFirestoreError, OperationType } from './firebase';

const COLLECTION_PATH = 'taskLogs';

function generateSafeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `log_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function toDateOrNull(value: unknown): Date | null {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  return null;
}

function mapDocToTaskLog(snapshot: QueryDocumentSnapshot): TaskLog {
  const data = snapshot.data();
  const dateStr = typeof data.date === 'string' ? data.date : '';
  const monthKey =
    typeof data.monthKey === 'string' ? data.monthKey : deriveMonthKey(dateStr);
  const status: TaskStatus =
    data.status === 'Done' || data.status === 'In Progress' ? data.status : 'Pending';
  const historyCount =
    typeof data.historyCount === 'number' && data.historyCount >= 0
      ? Math.floor(data.historyCount)
      : 0;

  return {
    id: snapshot.id,
    name: typeof data.name === 'string' ? data.name : '',
    task: typeof data.task === 'string' ? data.task : '',
    date: dateStr,
    monthKey,
    status,
    notes: typeof data.notes === 'string' ? data.notes : '',
    historyCount,
    createdAt: toDateOrNull(data.createdAt),
    updatedAt: toDateOrNull(data.updatedAt),
  };
}

function mapDocToHistoryEntry(snapshot: QueryDocumentSnapshot): TaskHistoryEntry {
  const data = snapshot.data();
  const dateStr = typeof data.date === 'string' ? data.date : '';
  const status: TaskStatus =
    data.status === 'Done' || data.status === 'In Progress' ? data.status : 'Pending';
  const entryKind: HistoryEntryKind =
    data.entryKind === 'Original' ? 'Original' : 'Prior Update';

  return {
    id: snapshot.id,
    taskLogId: typeof data.taskLogId === 'string' ? data.taskLogId : '',
    name: typeof data.name === 'string' ? data.name : '',
    task: typeof data.task === 'string' ? data.task : '',
    date: dateStr,
    monthKey:
      typeof data.monthKey === 'string' ? data.monthKey : deriveMonthKey(dateStr),
    status,
    notes: typeof data.notes === 'string' ? data.notes : '',
    changeRemark: typeof data.changeRemark === 'string' ? data.changeRemark : '',
    entryKind,
    recordedAt: toDateOrNull(data.recordedAt),
  };
}

export function subscribeTaskLogs(
  onData: (tasks: TaskLog[]) => void,
  onError: (err: Error) => void,
): () => void {
  // Range bounds match firestore.rules list guard using automatic single-field date index.
  const q = query(
    collection(db, COLLECTION_PATH),
    where('date', '>=', SCHEMA_LIMITS.minDate),
    where('date', '<=', SCHEMA_LIMITS.maxDate),
    orderBy('date', 'desc'),
    limit(SCHEMA_LIMITS.queryLimit),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map(mapDocToTaskLog);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, COLLECTION_PATH);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function createTaskLog(input: TaskLogInput): Promise<string> {
  const clean = sanitizeTaskInput(input);
  const validation = validateTaskInput(clean);
  if (Object.keys(validation).length > 0) {
    throw new Error(Object.values(validation)[0]);
  }

  const id = generateSafeId();
  const path = `${COLLECTION_PATH}/${id}`;
  try {
    await setDoc(doc(db, COLLECTION_PATH, id), {
      name: clean.name,
      task: clean.task,
      date: clean.date,
      monthKey: deriveMonthKey(clean.date),
      status: clean.status,
      notes: clean.notes,
      historyCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTaskLog(
  currentTask: TaskLog,
  input: TaskLogInput,
  changeRemark?: string,
): Promise<{ statusChanged: boolean }> {
  const statusChanged = input.status !== currentTask.status;
  const clean = sanitizeTaskInput(input);
  const cleanRemark = (changeRemark ?? '').trim().slice(0, SCHEMA_LIMITS.remarkMax);

  const validation = validateTaskInput(clean, {
    requireRemark: statusChanged,
    changeRemark: cleanRemark,
  });
  if (Object.keys(validation).length > 0) {
    throw new Error(Object.values(validation)[0]);
  }

  const parentPath = `${COLLECTION_PATH}/${currentTask.id}`;

  if (!statusChanged) {
    try {
      await updateDoc(doc(db, COLLECTION_PATH, currentTask.id), {
        name: clean.name,
        task: clean.task,
        date: clean.date,
        monthKey: deriveMonthKey(clean.date),
        notes: clean.notes,
        updatedAt: serverTimestamp(),
      });
      return { statusChanged: false };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, parentPath);
    }
  }

  // Atomic batch: archive previous snapshot + update task with status, date, remark & historyCount
  const historyId = generateSafeId();
  const batch = writeBatch(db);
  const entryKind: HistoryEntryKind =
    currentTask.historyCount === 0 ? 'Original' : 'Prior Update';

  batch.set(doc(db, COLLECTION_PATH, currentTask.id, 'history', historyId), {
    taskLogId: currentTask.id,
    name: currentTask.name,
    task: currentTask.task,
    date: currentTask.date,
    monthKey: currentTask.monthKey,
    status: currentTask.status,
    notes: currentTask.notes,
    changeRemark: cleanRemark,
    entryKind,
    recordedAt: serverTimestamp(),
  });

  batch.update(doc(db, COLLECTION_PATH, currentTask.id), {
    name: clean.name,
    task: clean.task,
    date: clean.date,
    monthKey: deriveMonthKey(clean.date),
    status: clean.status,
    notes: cleanRemark,
    historyCount: currentTask.historyCount + 1,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { statusChanged: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, parentPath);
  }
}

export async function updateTaskStatusWithRemark(
  currentTask: TaskLog,
  nextStatus: TaskStatus,
  newDate: string,
  remark: string,
): Promise<void> {
  const cleanDate = newDate.trim();
  const cleanRemark = remark.trim().slice(0, SCHEMA_LIMITS.remarkMax);

  const dateErr = validateDateField(cleanDate);
  if (dateErr) throw new Error(dateErr);
  const remarkErr = validateRemarkField(cleanRemark);
  if (remarkErr) throw new Error(remarkErr);

  const historyId = generateSafeId();
  const batch = writeBatch(db);
  const entryKind: HistoryEntryKind =
    currentTask.historyCount === 0 ? 'Original' : 'Prior Update';

  batch.set(doc(db, COLLECTION_PATH, currentTask.id, 'history', historyId), {
    taskLogId: currentTask.id,
    name: currentTask.name,
    task: currentTask.task,
    date: currentTask.date,
    monthKey: currentTask.monthKey,
    status: currentTask.status,
    notes: currentTask.notes,
    changeRemark: cleanRemark,
    entryKind,
    recordedAt: serverTimestamp(),
  });

  batch.update(doc(db, COLLECTION_PATH, currentTask.id), {
    status: nextStatus,
    date: cleanDate,
    monthKey: deriveMonthKey(cleanDate),
    notes: cleanRemark,
    historyCount: currentTask.historyCount + 1,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `${COLLECTION_PATH}/${currentTask.id}`,
    );
  }
}

export async function fetchTaskHistory(taskLogId: string): Promise<TaskHistoryEntry[]> {
  const historyPath = `${COLLECTION_PATH}/${taskLogId}/history`;
  try {
    const q = query(
      collection(db, COLLECTION_PATH, taskLogId, 'history'),
      where('taskLogId', '==', taskLogId),
      limit(SCHEMA_LIMITS.historyQueryLimit),
    );
    const snap = await getDocs(q);
    const items = snap.docs.map(mapDocToHistoryEntry);
    // Newest archived snapshot first (sorted client-side to avoid extra composite indexes)
    items.sort((a, b) => {
      const aTime = a.recordedAt?.getTime() ?? 0;
      const bTime = b.recordedAt?.getTime() ?? 0;
      return bTime - aTime;
    });
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, historyPath);
  }
}

export async function deleteTaskLog(id: string): Promise<void> {
  const parentPath = `${COLLECTION_PATH}/${id}`;
  try {
    const batch = writeBatch(db);
    // Cascade-clean any archived history snapshots before deleting parent
    const q = query(
      collection(db, COLLECTION_PATH, id, 'history'),
      where('taskLogId', '==', id),
      limit(SCHEMA_LIMITS.historyQueryLimit),
    );
    const historySnap = await getDocs(q);
    historySnap.forEach((historyDoc) => {
      batch.delete(historyDoc.ref);
    });
    batch.delete(doc(db, COLLECTION_PATH, id));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, parentPath);
  }
}

/**
 * Expands filtered tasks into flat chronological export rows containing BOTH
 * archived previous snapshots and current entries, clearly labeled.
 */
export async function buildExportRowsWithHistory(
  tasks: TaskLog[],
  sortOrder: 'newest' | 'oldest',
): Promise<{ rows: ExportTaskRow[]; historyRowsCount: number }> {
  const tasksWithHistory = tasks.filter((t) => t.historyCount > 0);
  const historyMap = new Map<string, TaskHistoryEntry[]>();

  if (tasksWithHistory.length > 0) {
    const results = await Promise.all(
      tasksWithHistory.map(async (t) => ({
        id: t.id,
        entries: await fetchTaskHistory(t.id),
      })),
    );
    for (const res of results) {
      historyMap.set(res.id, res.entries);
    }
  }

  const rows: ExportTaskRow[] = [];
  let historyRowsCount = 0;

  for (const task of tasks) {
    const historyEntries = historyMap.get(task.id) ?? [];

    for (const snap of historyEntries) {
      historyRowsCount += 1;
      rows.push({
        recordLabel: snap.entryKind,
        date: snap.date,
        monthKey: snap.monthKey,
        name: snap.name,
        task: snap.task,
        status: snap.status,
        notes: snap.notes,
        isCurrent: false,
        sequenceTime: snap.recordedAt?.getTime() ?? 0,
      });
    }

    rows.push({
      recordLabel: historyEntries.length > 0 ? 'Current' : 'Logged',
      date: task.date,
      monthKey: task.monthKey,
      name: task.name,
      task: task.task,
      status: task.status,
      notes: task.notes,
      isCurrent: true,
      sequenceTime: task.updatedAt?.getTime() ?? task.createdAt?.getTime() ?? Date.now(),
    });
  }

  rows.sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    if (dateCmp !== 0) return sortOrder === 'newest' ? -dateCmp : dateCmp;

    // On the same date, place Current after Original/Prior Update in oldest-first,
    // and before in newest-first.
    if (a.isCurrent !== b.isCurrent) {
      if (sortOrder === 'newest') return a.isCurrent ? -1 : 1;
      return a.isCurrent ? 1 : -1;
    }

    const timeCmp = a.sequenceTime - b.sequenceTime;
    return sortOrder === 'newest' ? -timeCmp : timeCmp;
  });

  return { rows, historyRowsCount };
}
