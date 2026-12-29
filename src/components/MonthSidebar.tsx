import { motion } from 'framer-motion';
import { CalendarDays, Layers } from 'lucide-react';
import { formatMonthLabel } from '../types/task';
import { RollingNumber } from './MotionPrimitives';

export interface MonthArchiveItem {
  monthKey: string;
  count: number;
  doneCount: number;
}

export function MonthSidebar({
  months,
  totalCount,
  selectedMonth,
  onSelectMonth,
}: {
  months: MonthArchiveItem[];
  totalCount: number;
  selectedMonth: string; // 'all' | 'YYYY-MM'
  onSelectMonth: (monthKey: string) => void;
}) {
  return (
    <aside className="hidden lg:flex lg:flex-col w-60 shrink-0">
      <div className="sticky top-[76px] pt-1">
        <div className="px-3 mb-2 text-xs font-medium text-slate-500">
          Monthly Archive
        </div>

        <nav className="flex flex-col gap-0.5" aria-label="Monthly archive">
          <button
            type="button"
            onClick={() => onSelectMonth('all')}
            className={`relative flex items-center justify-between gap-2 px-3 py-2 text-sm rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              selectedMonth === 'all'
                ? 'text-slate-900 font-medium'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {selectedMonth === 'all' && (
              <motion.span
                layoutId="activeMonthRail"
                transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                className="absolute inset-0 bg-white border border-slate-200 rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] -z-10"
              />
            )}
            <span className="inline-flex items-center gap-2 truncate">
              <Layers className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              All Months
            </span>
            <RollingNumber
              value={totalCount}
              className="text-xs text-slate-500 shrink-0"
            />
          </button>

          {months.length > 0 && (
            <div className="my-2 mx-3 border-t border-slate-200/80" />
          )}

          {months.map((m) => {
            const isActive = selectedMonth === m.monthKey;
            const isComplete = m.count > 0 && m.doneCount === m.count;
            return (
              <button
                key={m.monthKey}
                type="button"
                onClick={() => onSelectMonth(m.monthKey)}
                className={`relative flex items-center justify-between gap-2 px-3 py-2 text-sm rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'text-slate-900 font-medium'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="activeMonthRail"
                    transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                    className="absolute inset-0 bg-white border border-slate-200 rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] -z-10"
                  />
                )}
                <span className="inline-flex items-center gap-2 truncate">
                  <CalendarDays
                    className={`h-3.5 w-3.5 shrink-0 ${
                      isComplete ? 'text-emerald-600' : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate">{formatMonthLabel(m.monthKey)}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <RollingNumber
                    value={m.count}
                    className={`text-xs ${
                      isActive ? 'text-blue-700 font-medium' : 'text-slate-500'
                    }`}
                  />
                </span>
              </button>
            );
          })}
        </nav>

        <div className="mt-6 px-3 pt-4 border-t border-slate-200/70 text-[11px] text-slate-400 space-y-1.5 leading-relaxed">
          <div className="flex items-center justify-between">
            <span>New task</span>
            <kbd className="font-mono text-[10px] px-1.5 py-0.5 bg-white border border-slate-200 rounded text-slate-600">
              N
            </kbd>
          </div>
          <div className="flex items-center justify-between">
            <span>Search logs</span>
            <kbd className="font-mono text-[10px] px-1.5 py-0.5 bg-white border border-slate-200 rounded text-slate-600">
              /
            </kbd>
          </div>
          <div className="flex items-center justify-between">
            <span>Close panel</span>
            <kbd className="font-mono text-[10px] px-1.5 py-0.5 bg-white border border-slate-200 rounded text-slate-600">
              Esc
            </kbd>
          </div>
        </div>
      </div>
    </aside>
  );
}
