import {
  collection,
  deleteDoc,
  doc,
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
  buildSampleEntries,
  deriveMonthKey,
  sanitizeTaskInput,
  SCHEMA_LIMITS,
  validateTaskInput,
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

  return {
    id: snapshot.id,
    name: typeof data.name === 'string' ? data.name : '',
    task: typeof data.task === 'string' ? data.task : '',
    date: dateStr,
    monthKey,
    status,
    notes: typeof data.notes === 'string' ? data.notes : '',
    createdAt: toDateOrNull(data.createdAt),
    updatedAt: toDateOrNull(data.updatedAt),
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
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTaskLog(id: string, input: TaskLogInput): Promise<void> {
  const clean = sanitizeTaskInput(input);
  const validation = validateTaskInput(clean);
  if (Object.keys(validation).length > 0) {
    throw new Error(Object.values(validation)[0]);
  }

  const path = `${COLLECTION_PATH}/${id}`;
  try {
    await updateDoc(doc(db, COLLECTION_PATH, id), {
      name: clean.name,
      task: clean.task,
      date: clean.date,
      monthKey: deriveMonthKey(clean.date),
      status: clean.status,
      notes: clean.notes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTaskStatus(id: string, status: TaskStatus): Promise<void> {
  const path = `${COLLECTION_PATH}/${id}`;
  try {
    await updateDoc(doc(db, COLLECTION_PATH, id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTaskLog(id: string): Promise<void> {
  const path = `${COLLECTION_PATH}/${id}`;
  try {
    await deleteDoc(doc(db, COLLECTION_PATH, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedSampleEntries(): Promise<number> {
  const entries = buildSampleEntries();
  const batch = writeBatch(db);
  for (const entry of entries) {
    const clean = sanitizeTaskInput(entry);
    const id = generateSafeId();
    batch.set(doc(db, COLLECTION_PATH, id), {
      name: clean.name,
      task: clean.task,
      date: clean.date,
      monthKey: deriveMonthKey(clean.date),
      status: clean.status,
      notes: clean.notes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
    return entries.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, COLLECTION_PATH);
  }
}
