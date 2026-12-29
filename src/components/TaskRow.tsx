import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, History, Loader2, Pencil, Trash2 } from 'lucide-react';
import { fetchTaskHistory } from '../lib/taskService';
import {
  formatDisplayDate,
  NEXT_STATUS,
  type TaskHistoryEntry,
  type TaskLog,
} from '../types/task';
import { InkBurst, StatusCheckIcon } from './MotionPrimitives';

export function TaskRow({
  item,
  isRecentlyAdded,
  celebrateKey,
  onRequestStatusChange,
  onEdit,
  onDelete,
}: {
  item: TaskLog;
  isRecentlyAdded: boolean;
  celebrateKey: number;
  onRequestStatusChange: (task: TaskLog) => void;
  onEdit: (task: TaskLog) => void;
  onDelete: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const [flashDone, setFlashDone] = useState(false);

  const [historyEntries, setHistoryEntries] = useState<TaskHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [loadedHistoryCount, setLoadedHistoryCount] = useState<number>(-1);

  const isDone = item.status === 'Done';
  const hasNotes = item.notes.trim().length > 0;
  const hasHistory = item.historyCount > 0;
  const isExpandable = hasNotes || hasHistory;

  // Trigger joyful celebration burst when parent signals completion
  useEffect(() => {
    if (celebrateKey > 0) {
      setBurstKey(celebrateKey);
      setFlashDone(true);
      const timer = window.setTimeout(() => setFlashDone(false), 720);
      return () => window.clearTimeout(timer);
    }
  }, [celebrateKey]);

  // Lazily fetch immutable history trail only when row is expanded (or refreshed after new update)
  useEffect(() => {
    if (!expanded || !hasHistory) return;
    if (loadedHistoryCount === item.historyCount) return;

    let active = true;
    setHistoryLoading(true);
    setHistoryError(null);

    void fetchTaskHistory(item.id)
      .then((entries) => {
        if (!active) return;
        setHistoryEntries(entries);
        setLoadedHistoryCount(item.historyCount);
      })
      .catch(() => {
        if (!active) return;
        setHistoryError('Could not load update history right now.');
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });

    return () => {
      active = false;
    };
  }, [expanded, hasHistory, item.id, item.historyCount, loadedHistoryCount]);

  const handleStatusClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onRequestStatusChange(item);
  };

  const statusTextClass = (status: string) =>
    status === 'Done'
      ? 'text-emerald-700'
      : status === 'In Progress'
        ? 'text-amber-700'
        : 'text-slate-600';

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0, scaleY: 0.92 }}
      transition={{
        layout: { type: 'spring', stiffness: 420, damping: 34 },
        opacity: { duration: 0.18 },
        height: { duration: 0.22, ease: [0.22, 1, 0.36, 1] },
      }}
      className="relative border-b border-slate-100 last:border-b-0 overflow-hidden"
    >
      {/* Subtle row flash on completion or fresh entry */}
      <AnimatePresence>
        {(flashDone || isRecentlyAdded) && (
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0.72 }}
            animate={{ opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.85, ease: 'easeOut' }}
            className={`pointer-events-none absolute inset-0 ${
              flashDone ? 'bg-emerald-50/90' : 'bg-blue-50/80'
            }`}
          />
        )}
      </AnimatePresence>

      {/* Main compact row */}
      <div
        onClick={() => isExpandable && setExpanded((prev) => !prev)}
        className={`relative grid grid-cols-1 md:grid-cols-[118px_140px_minmax(0,1fr)_132px_96px] gap-2 md:gap-4 items-start md:items-center px-4 py-3 hover:bg-slate-50/80 transition-colors ${
          isExpandable ? 'cursor-pointer' : 'cursor-default'
        }`}
      >
        {/* Date */}
        <div className="font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap flex items-center justify-between md:block">
          <span>{formatDisplayDate(item.date)}</span>
          {/* Mobile quick status prompt trigger */}
          <button
            type="button"
            onClick={handleStatusClick}
            className={`md:hidden relative inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer ${statusTextClass(item.status)}`}
            aria-label={`Update status from ${item.status}`}
          >
            <span className="relative">
              <StatusCheckIcon status={item.status} />
              <InkBurst burstKey={burstKey} />
            </span>
            <span>{item.status}</span>
          </button>
        </div>

        {/* Name */}
        <div className="text-sm font-medium text-slate-800 truncate">
          {item.name}
        </div>

        {/* Task + quiet inline notes & history summary */}
        <div className="min-w-0">
          <div className="flex items-start gap-1.5">
            <span className="relative inline-block min-w-0 text-sm text-slate-900 leading-snug">
              <span
                className={`transition-colors duration-200 ${
                  isDone ? 'text-slate-400' : 'text-slate-900'
                }`}
              >
                {item.task}
              </span>
              {/* Smooth horizontal strikethrough wipe */}
              <motion.span
                aria-hidden="true"
                initial={false}
                animate={{ scaleX: isDone ? 1 : 0, opacity: isDone ? 0.55 : 0 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-none absolute left-0 right-0 top-[52%] h-[1.25px] bg-slate-400 origin-left"
              />
            </span>
            {isExpandable && (
              <motion.span
                animate={{ rotate: expanded ? 180 : 0 }}
                transition={{ duration: 0.18 }}
                className="text-slate-400 mt-0.5 shrink-0"
                aria-hidden="true"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </motion.span>
            )}
          </div>

          {!expanded && (hasNotes || hasHistory) && (
            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 min-w-0">
              {hasNotes && <span className="truncate">{item.notes}</span>}
              {hasNotes && hasHistory && (
                <span aria-hidden="true" className="text-slate-300 shrink-0">
                  ·
                </span>
              )}
              {hasHistory && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700/90 whitespace-nowrap shrink-0">
                  <History className="h-3 w-3" />
                  {item.historyCount} previous
                </span>
              )}
            </div>
          )}
        </div>

        {/* Desktop interactive status button */}
        <div className="hidden md:flex items-center">
          <motion.button
            type="button"
            onClick={handleStatusClick}
            whileHover={{ x: 1 }}
            whileTap={{ scale: 0.94 }}
            title={`Update status (next: ${NEXT_STATUS[item.status]})`}
            className={`relative inline-flex items-center gap-2 text-xs font-medium py-1 px-1.5 -ml-1.5 rounded-md hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap ${statusTextClass(item.status)}`}
          >
            <span className="relative flex items-center">
              <StatusCheckIcon status={item.status} />
              <InkBurst burstKey={burstKey} />
            </span>
            <span>{item.status}</span>
          </motion.button>
        </div>

        {/* Row actions: Edit & inline two-step Delete */}
        <div
          className="relative flex items-center justify-end gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <AnimatePresence mode="wait" initial={false}>
            {confirmDelete ? (
              <motion.div
                key="confirm"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.14 }}
                className="inline-flex items-center gap-1"
              >
                <button
                  type="button"
                  onClick={() => onDelete(item.id)}
                  className="px-2 py-1 text-[11px] font-medium text-white bg-red-600 hover:bg-red-700 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-1.5 py-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  No
                </button>
              </motion.div>
            ) : (
              <motion.div
                key="actions"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="inline-flex items-center gap-0.5"
              >
                <button
                  type="button"
                  onClick={() => onEdit(item)}
                  aria-label="Edit entry"
                  className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  aria-label="Delete entry"
                  className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Expandable Remarks & Immutable History Trail */}
      <AnimatePresence initial={false}>
        {expanded && isExpandable && (
          <motion.div
            key="details"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="px-4 md:pl-[290px] pb-4 pt-1 pr-6 space-y-3">
              {/* Current notes / latest remark */}
              {hasNotes && (
                <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200/80 rounded-lg px-3.5 py-2.5 leading-relaxed whitespace-pre-wrap">
                  <span className="font-medium text-slate-500 mr-1.5">
                    {hasHistory ? 'Latest remarks:' : 'Notes:'}
                  </span>
                  {item.notes}
                </div>
              )}

              {/* Chronological History Trail */}
              {hasHistory && (
                <div className="pt-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 mb-2">
                    <History className="h-3 w-3 text-slate-400" />
                    <span>History Trail</span>
                    <span className="text-slate-300">·</span>
                    <span>Included in CSV & PDF exports</span>
                  </div>

                  {historyLoading ? (
                    <div className="flex items-center gap-2 text-xs text-slate-400 py-1.5">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Loading previous entries…
                    </div>
                  ) : historyError ? (
                    <div className="text-xs text-red-600 py-1">{historyError}</div>
                  ) : (
                    <ol className="relative space-y-2.5 ml-1.5 pl-4 border-l border-slate-200">
                      {historyEntries.map((snap) => (
                        <li key={snap.id} className="relative text-xs">
                          <span
                            aria-hidden="true"
                            className="absolute -left-[20.5px] top-1.5 h-2 w-2 rounded-full bg-white border border-slate-300"
                          />
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="font-medium text-slate-700">
                              {snap.entryKind}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="font-mono tabular-nums text-[11px] text-slate-500">
                              {formatDisplayDate(snap.date)}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className={`font-medium ${statusTextClass(snap.status)}`}>
                              {snap.status}
                            </span>
                          </div>
                          {snap.notes && (
                            <p className="mt-0.5 text-slate-500 leading-relaxed whitespace-pre-wrap">
                              {snap.notes}
                            </p>
                          )}
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
