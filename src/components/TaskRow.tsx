import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Pencil, Trash2 } from 'lucide-react';
import {
  formatDisplayDate,
  NEXT_STATUS,
  type TaskLog,
  type TaskStatus,
} from '../types/task';
import { InkBurst, StatusCheckIcon } from './MotionPrimitives';

export function TaskRow({
  item,
  isRecentlyAdded,
  onCycleStatus,
  onEdit,
  onDelete,
}: {
  item: TaskLog;
  isRecentlyAdded: boolean;
  onCycleStatus: (id: string, nextStatus: TaskStatus) => void;
  onEdit: (task: TaskLog) => void;
  onDelete: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const [flashDone, setFlashDone] = useState(false);

  const isDone = item.status === 'Done';
  const hasNotes = item.notes.trim().length > 0;

  const handleStatusClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = NEXT_STATUS[item.status];
    if (next === 'Done') {
      setBurstKey((k) => k + 1);
      setFlashDone(true);
      window.setTimeout(() => setFlashDone(false), 680);
    }
    onCycleStatus(item.id, next);
  };

  const statusTextClass =
    item.status === 'Done'
      ? 'text-emerald-700'
      : item.status === 'In Progress'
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
            initial={{ opacity: 0.7 }}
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
        onClick={() => hasNotes && setExpanded((prev) => !prev)}
        className={`relative grid grid-cols-1 md:grid-cols-[118px_140px_minmax(0,1fr)_132px_96px] gap-2 md:gap-4 items-start md:items-center px-4 py-3 hover:bg-slate-50/80 transition-colors ${
          hasNotes ? 'cursor-pointer' : 'cursor-default'
        }`}
      >
        {/* Date */}
        <div className="font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap flex items-center justify-between md:block">
          <span>{formatDisplayDate(item.date)}</span>
          {/* Mobile quick status */}
          <button
            type="button"
            onClick={handleStatusClick}
            className={`md:hidden relative inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer ${statusTextClass}`}
            aria-label={`Change status from ${item.status}`}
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

        {/* Task + quiet inline notes preview */}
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
            {hasNotes && (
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
          {hasNotes && !expanded && (
            <p className="text-xs text-slate-500 truncate mt-0.5">
              {item.notes}
            </p>
          )}
        </div>

        {/* Desktop interactive status button */}
        <div className="hidden md:flex items-center">
          <motion.button
            type="button"
            onClick={handleStatusClick}
            whileHover={{ x: 1 }}
            whileTap={{ scale: 0.94 }}
            title={`Click to mark as ${NEXT_STATUS[item.status]}`}
            className={`relative inline-flex items-center gap-2 text-xs font-medium py-1 px-1.5 -ml-1.5 rounded-md hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap ${statusTextClass}`}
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

      {/* Expandable Notes / Remarks accordion slip */}
      <AnimatePresence initial={false}>
        {expanded && hasNotes && (
          <motion.div
            key="notes"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="px-4 md:pl-[290px] pb-3.5 pt-0.5 pr-6">
              <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-lg px-3.5 py-2.5 leading-relaxed whitespace-pre-wrap">
                <span className="font-medium text-slate-500 mr-1.5">Notes:</span>
                {item.notes}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
