import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  MotionConfig,
} from 'framer-motion';
import {
  AlertCircle,
  ArrowDownUp,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  AllClearStamp,
  EmptyNotebookArt,
  ExportButton,
  InkBurst,
  RollingNumber,
} from './components/MotionPrimitives';
import { MonthSidebar, type MonthArchiveItem } from './components/MonthSidebar';
import { StatusUpdateModal } from './components/StatusUpdateModal';
import { TaskDrawer } from './components/TaskDrawer';
import { TaskRow } from './components/TaskRow';
import { ToastStack, type ToastMessage } from './components/ToastStack';
import { exportTasksToCSV, exportTasksToPDF } from './lib/exports';
import { extractFriendlyFirestoreMessage, testConnection } from './lib/firebase';
import {
  buildExportRowsWithHistory,
  createTaskLog,
  deleteTaskLog,
  subscribeTaskLogs,
  updateTaskLog,
  updateTaskStatusWithRemark,
} from './lib/taskService';
import {
  computeSummary,
  formatMonthLabel,
  TASK_STATUSES,
  type MonthGroup,
  type TaskLog,
  type TaskLogInput,
  type TaskStatus,
} from './types/task';

type StatusFilter = 'All' | TaskStatus;
type SortOrder = 'newest' | 'oldest';

const STATUS_FILTER_OPTIONS: StatusFilter[] = ['All', ...TASK_STATUSES];

function slugifyScope(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function ITLogBookApp() {
  const [tasks, setTasks] = useState<TaskLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [nameFilter, setNameFilter] = useState<string>('All');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskLog | null>(null);
  const [statusPromptTask, setStatusPromptTask] = useState<TaskLog | null>(null);
  const [recentlyAddedId, setRecentlyAddedId] = useState<string | null>(null);
  const [celebrationSignal, setCelebrationSignal] = useState<{
    id: string;
    key: number;
  }>({ id: '', key: 0 });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [milestoneBurst, setMilestoneBurst] = useState(0);

  const searchRef = useRef<HTMLInputElement>(null);
  const prevCompleteRef = useRef(false);

  const pushToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'success') => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3400);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Startup connectivity probe + live Firestore subscription
  useEffect(() => {
    let active = true;
    void testConnection().then((ok) => {
      if (!ok && active) {
        setLoadError('Cloud database appears offline. Check your connection and reload.');
      }
    });

    const unsubscribe = subscribeTaskLogs(
      (items) => {
        if (!active) return;
        setTasks(items);
        setLoading(false);
        setLoadError(null);
      },
      (err) => {
        if (!active) return;
        setLoading(false);
        setLoadError(extractFriendlyFirestoreMessage(err));
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Quiet keyboard shortcuts: N = New Task, / = Focus Search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key.toLowerCase() === 'n' && !drawerOpen && !statusPromptTask) {
        e.preventDefault();
        setEditingTask(null);
        setDrawerOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, statusPromptTask]);

  // Build monthly archive index from all entries
  const monthArchive = useMemo<MonthArchiveItem[]>(() => {
    const map = new Map<string, { count: number; doneCount: number }>();
    for (const t of tasks) {
      const curr = map.get(t.monthKey) ?? { count: 0, doneCount: 0 };
      curr.count += 1;
      if (t.status === 'Done') curr.doneCount += 1;
      map.set(t.monthKey, curr);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([monthKey, stats]) => ({
        monthKey,
        count: stats.count,
        doneCount: stats.doneCount,
      }));
  }, [tasks]);

  // If the selected month becomes empty after deletions or date moves, fall back to All Months
  useEffect(() => {
    if (
      selectedMonth !== 'all' &&
      !loading &&
      !monthArchive.some((m) => m.monthKey === selectedMonth)
    ) {
      setSelectedMonth('all');
    }
  }, [selectedMonth, monthArchive, loading]);

  // Unique sorted names for dropdown filter & form autocomplete
  const knownNames = useMemo<string[]>(() => {
    const set = new Set<string>();
    for (const t of tasks) {
      if (t.name.trim()) set.add(t.name.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [tasks]);

  // Filtered and sorted tasks matching current month, search, status, name, and sort order
  const filteredTasks = useMemo<TaskLog[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = tasks.filter((t) => {
      if (selectedMonth !== 'all' && t.monthKey !== selectedMonth) return false;
      if (statusFilter !== 'All' && t.status !== statusFilter) return false;
      if (nameFilter !== 'All' && t.name !== nameFilter) return false;
      if (q) {
        const hay = `${t.name} ${t.task} ${t.notes} ${t.date}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const cmp = a.date.localeCompare(b.date);
      if (cmp !== 0) return sortOrder === 'newest' ? -cmp : cmp;
      const aTime = a.updatedAt?.getTime() ?? a.createdAt?.getTime() ?? 0;
      const bTime = b.updatedAt?.getTime() ?? b.createdAt?.getTime() ?? 0;
      return sortOrder === 'newest' ? bTime - aTime : aTime - bTime;
    });
  }, [tasks, selectedMonth, statusFilter, nameFilter, searchQuery, sortOrder]);

  // Group filtered entries by month (maintaining active sort order)
  const monthGroups = useMemo<MonthGroup[]>(() => {
    const map = new Map<string, TaskLog[]>();
    for (const t of filteredTasks) {
      const bucket = map.get(t.monthKey);
      if (bucket) bucket.push(t);
      else map.set(t.monthKey, [t]);
    }
    return Array.from(map.entries())
      .sort((a, b) =>
        sortOrder === 'newest' ? b[0].localeCompare(a[0]) : a[0].localeCompare(b[0]),
      )
      .map(([monthKey, items]) => ({
        monthKey,
        label: formatMonthLabel(monthKey),
        items,
        doneCount: items.filter((i) => i.status === 'Done').length,
      }));
  }, [filteredTasks, sortOrder]);

  const summary = useMemo(() => computeSummary(filteredTasks), [filteredTasks]);

  const isAllComplete =
    summary.total > 0 && summary.done === summary.total && statusFilter === 'All';

  // Playful quiet milestone burst when crossing into 100% completion
  useEffect(() => {
    if (isAllComplete && !prevCompleteRef.current && !loading) {
      setMilestoneBurst((k) => k + 1);
    }
    prevCompleteRef.current = isAllComplete;
  }, [isAllComplete, loading]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 || statusFilter !== 'All' || nameFilter !== 'All';

  const activeScopeTitle =
    selectedMonth === 'all' ? 'All Months' : formatMonthLabel(selectedMonth);

  const uniquePeopleInView = useMemo(() => {
    const set = new Set(filteredTasks.map((t) => t.name.trim()).filter(Boolean));
    return set.size;
  }, [filteredTasks]);

  const clearFilters = () => {
    setSearchQuery('');
    setStatusFilter('All');
    setNameFilter('All');
  };

  const handleOpenNew = () => {
    setEditingTask(null);
    setDrawerOpen(true);
  };

  const handleOpenEdit = (task: TaskLog) => {
    setEditingTask(task);
    setDrawerOpen(true);
  };

  const triggerRowCelebration = (taskId: string) => {
    setCelebrationSignal({ id: taskId, key: Date.now() });
  };

  const handleSaveTask = async (
    input: TaskLogInput,
    existingTask: TaskLog | null,
    changeRemark?: string,
  ) => {
    try {
      if (existingTask) {
        const result = await updateTaskLog(existingTask, input, changeRemark);
        if (result.statusChanged) {
          if (input.status === 'Done') triggerRowCelebration(existingTask.id);
          pushToast('Status updated and previous entry archived.');
        } else {
          pushToast('Entry updated.');
        }
      } else {
        const newId = await createTaskLog(input);
        setRecentlyAddedId(newId);
        window.setTimeout(() => {
          setRecentlyAddedId((curr) => (curr === newId ? null : curr));
        }, 1800);
        pushToast('Task logged to cloud book.');
      }
    } catch (err) {
      const msg = extractFriendlyFirestoreMessage(err);
      pushToast(msg, 'error');
      throw err;
    }
  };

  const handleConfirmStatusUpdate = async (
    task: TaskLog,
    nextStatus: TaskStatus,
    newDate: string,
    remark: string,
  ) => {
    try {
      await updateTaskStatusWithRemark(task, nextStatus, newDate, remark);
      if (nextStatus === 'Done') {
        triggerRowCelebration(task.id);
      } else {
        setRecentlyAddedId(task.id);
        window.setTimeout(() => {
          setRecentlyAddedId((curr) => (curr === task.id ? null : curr));
        }, 1400);
      }
      pushToast(`Moved to ${nextStatus}; previous entry archived.`);
    } catch (err) {
      pushToast(extractFriendlyFirestoreMessage(err), 'error');
      throw err;
    }
  };

  const handleDeleteTask = async (id: string) => {
    try {
      await deleteTaskLog(id);
      pushToast('Entry removed.', 'info');
    } catch (err) {
      pushToast(extractFriendlyFirestoreMessage(err), 'error');
    }
  };

  const buildExportMeta = (historyRowsCount: number) => {
    const scopeSlug =
      selectedMonth === 'all' ? 'all-months' : slugifyScope(selectedMonth);
    const filterParts: string[] = [];
    filterParts.push(`Status: ${statusFilter}`);
    if (nameFilter !== 'All') filterParts.push(`Name: ${nameFilter}`);
    if (searchQuery.trim()) filterParts.push(`Search: "${searchQuery.trim()}"`);
    filterParts.push(`Order: ${sortOrder === 'newest' ? 'Newest first' : 'Oldest first'}`);
    if (historyRowsCount > 0) {
      filterParts.push(`Includes ${historyRowsCount} prior snapshot${historyRowsCount === 1 ? '' : 's'}`);
    }

    const suffix = hasActiveFilters ? '-filtered' : '';
    return {
      scopeTitle: activeScopeTitle,
      filenameBase: `it-log-book-${scopeSlug}${suffix}`,
      filterSummary: filterParts.join('  ·  '),
      historyRowsCount,
    };
  };

  const handleExportCSV = async () => {
    if (filteredTasks.length === 0) return;
    try {
      const { rows, historyRowsCount } = await buildExportRowsWithHistory(
        filteredTasks,
        sortOrder,
      );
      exportTasksToCSV(rows, buildExportMeta(historyRowsCount));
      pushToast(
        historyRowsCount > 0
          ? `Exported ${rows.length} rows (${historyRowsCount} prior) to CSV.`
          : `Exported ${rows.length} rows to CSV.`,
      );
    } catch (err) {
      pushToast(extractFriendlyFirestoreMessage(err), 'error');
      throw err;
    }
  };

  const handleExportPDF = async () => {
    if (filteredTasks.length === 0) return;
    try {
      const { rows, historyRowsCount } = await buildExportRowsWithHistory(
        filteredTasks,
        sortOrder,
      );
      await exportTasksToPDF(rows, summary, buildExportMeta(historyRowsCount));
      pushToast(
        historyRowsCount > 0
          ? `Downloaded PDF (${rows.length} rows incl. history).`
          : `Downloaded ${activeScopeTitle} PDF report.`,
      );
    } catch (err) {
      pushToast(extractFriendlyFirestoreMessage(err), 'error');
      throw err;
    }
  };

  return (
    <div className="min-h-screen stationery-canvas flex flex-col">
      {/* Crisp Top Bar */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-6">
          {/* Zone 1: Single-line brand mark */}
          <button
            type="button"
            onClick={() => {
              setSelectedMonth('all');
              clearFilters();
            }}
            className="group inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <motion.img
              src="/assets/aistudio/CNPDRRMO_Logo_4fb8479c.png"
              alt="Camarines Norte PDRRMO Logo"
              whileHover={{ rotate: -4, scale: 1.06 }}
              whileTap={{ scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 460, damping: 20 }}
              className="h-9 w-auto object-contain shrink-0 select-none"
            />
            <span className="font-display text-[17px] font-bold tracking-tight text-slate-900 whitespace-nowrap">
              IT Log Book
            </span>
          </button>

          {/* Zone 2: Quiet breadcrumb context */}
          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 whitespace-nowrap overflow-hidden">
            <span>Monthly Log Book</span>
            <span aria-hidden="true" className="text-slate-300">
              /
            </span>
            <span className="font-medium text-slate-800 truncate">
              {activeScopeTitle}
            </span>
          </div>

          {/* Zone 3: Single primary action */}
          <motion.button
            type="button"
            onClick={handleOpenNew}
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.96, y: 0 }}
            transition={{ type: 'spring', stiffness: 520, damping: 26 }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg shadow-[0_1px_2px_rgba(29,78,216,0.25)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            Log Task
          </motion.button>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 py-6 flex gap-8">
        {/* Desktop Monthly Archive Sidebar */}
        <MonthSidebar
          months={monthArchive}
          totalCount={tasks.length}
          selectedMonth={selectedMonth}
          onSelectMonth={setSelectedMonth}
        />

        {/* Primary Content Viewport */}
        <main className="flex-1 min-w-0 flex flex-col gap-5">
          {/* Header Row: Active Month Title + Mobile Month Picker */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.h1
                    key={activeScopeTitle}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900"
                  >
                    {activeScopeTitle}
                  </motion.h1>
                </AnimatePresence>
                <span className="relative">
                  <AllClearStamp show={isAllComplete} />
                  <InkBurst burstKey={milestoneBurst} />
                </span>
              </div>

              <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                <span>
                  <RollingNumber value={summary.total} className="text-slate-700 font-medium" />{' '}
                  {summary.total === 1 ? 'entry' : 'entries'}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <RollingNumber
                    value={uniquePeopleInView}
                    className="text-slate-700 font-medium"
                  />{' '}
                  {uniquePeopleInView === 1 ? 'person' : 'people'}
                </span>
                {hasActiveFilters && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-blue-700 font-medium">Filtered</span>
                  </>
                )}
              </div>
            </div>

            {/* Mobile/Tablet Month Archive Selector */}
            <div className="lg:hidden">
              <label htmlFor="mobile-month-select" className="sr-only">
                Select month
              </label>
              <select
                id="mobile-month-select"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-full sm:w-auto px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/15 focus:border-blue-700"
              >
                <option value="all">All Months ({tasks.length})</option>
                {monthArchive.map((m) => (
                  <option key={m.monthKey} value={m.monthKey}>
                    {formatMonthLabel(m.monthKey)} ({m.count})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Non-blocking Error Banner */}
          <AnimatePresence>
            {loadError && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="flex items-start gap-2.5 bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-xs leading-relaxed"
              >
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                <span>{loadError}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Flat Single-Elevation Summary Strip with Rolling Counters & Animated Progress Bar */}
          <section
            aria-label="Summary statistics"
            className="bg-white border border-slate-200 rounded-xl overflow-hidden"
          >
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-y sm:divide-y-0 divide-slate-100">
              <div className="px-5 py-4">
                <div className="text-xs text-slate-500">Total Tasks</div>
                <RollingNumber
                  value={summary.total}
                  className="mt-1 text-2xl font-display font-bold text-slate-900 tracking-tight"
                />
              </div>
              <div className="px-5 py-4">
                <div className="text-xs text-slate-500">Done</div>
                <RollingNumber
                  value={summary.done}
                  className="mt-1 text-2xl font-display font-bold text-emerald-700 tracking-tight"
                />
              </div>
              <div className="px-5 py-4">
                <div className="text-xs text-slate-500">In Progress</div>
                <RollingNumber
                  value={summary.inProgress}
                  className="mt-1 text-2xl font-display font-bold text-amber-700 tracking-tight"
                />
              </div>
              <div className="px-5 py-4">
                <div className="text-xs text-slate-500">Pending</div>
                <RollingNumber
                  value={summary.pending}
                  className="mt-1 text-2xl font-display font-bold text-slate-700 tracking-tight"
                />
              </div>
            </div>

            {/* Slim completion bar */}
            <div className="px-5 py-2.5 bg-slate-50/60 border-t border-slate-100 flex items-center gap-3">
              <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                Completion
              </span>
              <div className="flex-1 h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
                <motion.div
                  initial={false}
                  animate={{
                    width: `${summary.completionRate}%`,
                    backgroundColor:
                      summary.completionRate === 100 && summary.total > 0
                        ? '#15803d'
                        : '#1d4ed8',
                  }}
                  transition={{ type: 'spring', stiffness: 220, damping: 28 }}
                  className="h-full rounded-full"
                />
              </div>
              <RollingNumber
                value={summary.completionRate}
                suffix="%"
                className={`text-xs font-medium w-9 text-right ${
                  summary.completionRate === 100 && summary.total > 0
                    ? 'text-emerald-700'
                    : 'text-slate-700'
                }`}
              />
            </div>
          </section>

          {/* Search, Filters, Sort & Export Toolbar */}
          <section
            aria-label="Search, filters, and export controls"
            className="flex flex-col xl:flex-row xl:items-center justify-between gap-3"
          >
            <div className="flex flex-col md:flex-row md:items-center gap-2.5 flex-1 min-w-0">
              {/* Live Search */}
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, task, or remarks…"
                  aria-label="Search tasks"
                  className="w-full pl-8.5 pr-8 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/15 focus:border-blue-700 transition-colors"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <kbd className="hidden sm:inline-block absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-[10px] text-slate-400 px-1 py-0.5 border border-slate-200 rounded bg-slate-50 pointer-events-none leading-none">
                    /
                  </kbd>
                )}
              </div>

              {/* Gliding Status Segmented Filter */}
              <div
                className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg overflow-x-auto max-w-full"
                role="tablist"
                aria-label="Filter by status"
              >
                {STATUS_FILTER_OPTIONS.map((opt) => {
                  const active = statusFilter === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setStatusFilter(opt)}
                      className={`relative px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active ? 'text-slate-900' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="statusFilterPill"
                          transition={{ type: 'spring', stiffness: 520, damping: 32 }}
                          className="absolute inset-0 bg-white rounded-md shadow-[0_1px_2px_rgba(15,23,42,0.06)]"
                        />
                      )}
                      <span className="relative z-10">{opt}</span>
                    </button>
                  );
                })}
              </div>

              {/* Name Filter Select */}
              {knownNames.length > 0 && (
                <select
                  value={nameFilter}
                  onChange={(e) => setNameFilter(e.target.value)}
                  aria-label="Filter by name"
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/15 focus:border-blue-700 cursor-pointer"
                >
                  <option value="All">All Names</option>
                  {knownNames.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              )}

              {/* Clear Filters reset */}
              <AnimatePresence>
                {hasActiveFilters && (
                  <motion.button
                    type="button"
                    onClick={clearFilters}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ duration: 0.14 }}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-blue-700 hover:text-blue-800 hover:bg-blue-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                    Reset
                  </motion.button>
                )}
              </AnimatePresence>
            </div>

            {/* Right controls: Sort toggle + CSV & PDF Exports */}
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() =>
                  setSortOrder((prev) => (prev === 'newest' ? 'oldest' : 'newest'))
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <motion.span
                  animate={{ rotate: sortOrder === 'oldest' ? 180 : 0 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 26 }}
                  className="inline-flex"
                >
                  <ArrowDownUp className="h-3.5 w-3.5" />
                </motion.span>
                {sortOrder === 'newest' ? 'Newest' : 'Oldest'}
              </button>

              <ExportButton
                label="Export CSV"
                doneLabel="CSV Ready"
                disabled={filteredTasks.length === 0}
                variant="secondary"
                onExport={handleExportCSV}
              />

              <ExportButton
                label="Export PDF"
                doneLabel="PDF Saved"
                disabled={filteredTasks.length === 0}
                variant="slate"
                onExport={handleExportPDF}
              />
            </div>
          </section>

          {/* Monthly Grouped Log Table Container */}
          <section
            aria-label="Task log entries"
            className="bg-white border border-slate-200 rounded-xl overflow-hidden"
          >
            {/* Desktop Column Header Row */}
            {filteredTasks.length > 0 && !loading && (
              <div className="hidden md:grid grid-cols-[118px_140px_minmax(0,1fr)_132px_96px] gap-4 px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                <div>Date</div>
                <div>Name</div>
                <div>Task</div>
                <div>Status</div>
                <div className="text-right">Actions</div>
              </div>
            )}

            {/* Loading Skeleton Rows */}
            {loading ? (
              <div className="divide-y divide-slate-100" aria-busy="true">
                {[0, 1, 2, 3, 4].map((row) => (
                  <div
                    key={row}
                    className="grid grid-cols-1 md:grid-cols-[118px_140px_minmax(0,1fr)_132px_96px] gap-3 md:gap-4 px-4 py-3.5 animate-pulse"
                  >
                    <div className="h-3.5 w-20 bg-slate-200/80 rounded" />
                    <div className="h-3.5 w-24 bg-slate-200/80 rounded" />
                    <div className="h-3.5 w-3/4 bg-slate-200/80 rounded" />
                    <div className="h-3.5 w-16 bg-slate-200/80 rounded" />
                    <div className="h-3.5 w-10 bg-slate-100 rounded md:ml-auto" />
                  </div>
                ))}
              </div>
            ) : filteredTasks.length === 0 ? (
              /* Empty State: Clean zero-records state (no sample loader) */
              <div className="py-16 px-6 text-center">
                <EmptyNotebookArt />
                <h2 className="mt-4 font-display text-base font-semibold text-slate-900">
                  {tasks.length === 0
                    ? 'Your log book is ready for its first entry'
                    : 'No entries match these filters'}
                </h2>
                <p className="mt-1.5 text-sm text-slate-500 max-w-sm mx-auto leading-relaxed">
                  {tasks.length === 0
                    ? 'Log a task with Name, Task, and Date—status updates keep a full remarks trail across both CSV and PDF reports.'
                    : 'Try broadening your search, switching months, or resetting your active filters.'}
                </p>

                <div className="mt-6 flex items-center justify-center gap-2.5 flex-wrap">
                  {tasks.length === 0 ? (
                    <motion.button
                      type="button"
                      onClick={handleOpenNew}
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.96 }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Log First Task
                    </motion.button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        clearFilters();
                        setSelectedMonth('all');
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
                    >
                      Clear Filters
                    </button>
                  )}
                </div>
              </div>
            ) : (
              /* Monthly Grouped Rows with AnimatePresence & smooth layout reordering */
              <div>
                <AnimatePresence initial={false}>
                  {monthGroups.map((group) => (
                    <motion.div
                      key={group.monthKey}
                      layout="position"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2 }}
                    >
                      {selectedMonth === 'all' && (
                        <div className="px-4 py-2 bg-slate-50/75 border-b border-slate-200/80 flex items-center justify-between gap-2">
                          <span className="font-display text-xs font-semibold text-slate-800">
                            {group.label}
                          </span>
                          <span className="font-mono tabular-nums text-[11px] text-slate-500">
                            {group.items.length}{' '}
                            {group.items.length === 1 ? 'entry' : 'entries'}
                            <span className="mx-1.5 text-slate-300">·</span>
                            {group.doneCount} done
                          </span>
                        </div>
                      )}

                      <AnimatePresence initial={false}>
                        {group.items.map((item) => (
                          <TaskRow
                            key={item.id}
                            item={item}
                            isRecentlyAdded={item.id === recentlyAddedId}
                            celebrateKey={
                              celebrationSignal.id === item.id ? celebrationSignal.key : 0
                            }
                            onRequestStatusChange={(task) => setStatusPromptTask(task)}
                            onEdit={handleOpenEdit}
                            onDelete={(id) => void handleDeleteTask(id)}
                          />
                        ))}
                      </AnimatePresence>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </section>

          {/* Quiet footer */}
          <footer className="pt-1 pb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-400">
            <span>IT Log Book · Shared cloud log book (no sign-in required)</span>
            <span>Avoid storing sensitive personal or financial details</span>
          </footer>
        </main>
      </div>

      {/* Spring-animated Slide-Over Task Form */}
      <TaskDrawer
        open={drawerOpen}
        editingTask={editingTask}
        knownNames={knownNames}
        onClose={() => setDrawerOpen(false)}
        onSave={handleSaveTask}
      />

      {/* Required Status Update Remarks & Date Prompt */}
      <StatusUpdateModal
        task={statusPromptTask}
        onClose={() => setStatusPromptTask(null)}
        onConfirm={handleConfirmStatusUpdate}
      />

      {/* Quiet bottom-right Toast stack */}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <ITLogBookApp />
      </ErrorBoundary>
    </MotionConfig>
  );
}
