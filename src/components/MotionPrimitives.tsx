import { useEffect, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useSpring,
  useTransform,
} from 'framer-motion';
import { Check, Download } from 'lucide-react';
import type { TaskStatus } from '../types/task';

/**
 * Spring-animated tabular odometer counter that smoothly rolls when values change.
 */
export function RollingNumber({
  value,
  suffix = '',
  className = '',
}: {
  value: number;
  suffix?: string;
  className?: string;
}) {
  const spring = useSpring(value, { stiffness: 190, damping: 24, mass: 0.7 });
  const display = useTransform(spring, (latest) => `${Math.round(latest)}${suffix}`);

  useEffect(() => {
    spring.set(value);
  }, [spring, value]);

  return (
    <motion.span className={`font-mono tabular-nums inline-block ${className}`}>
      {display}
    </motion.span>
  );
}

/**
 * Quiet, geometric ink-dot micro-burst triggered on completion or 100% milestone.
 */
const SPARK_ANGLES = [
  { x: -22, y: -18, r: 2.8, c: '#15803d', shape: 'circle' },
  { x: 20, y: -20, r: 2.5, c: '#1d4ed8', shape: 'square' },
  { x: -26, y: 4, r: 2.2, c: '#d97706', shape: 'circle' },
  { x: 25, y: 6, r: 2.6, c: '#15803d', shape: 'circle' },
  { x: -12, y: 20, r: 2.2, c: '#1d4ed8', shape: 'square' },
  { x: 14, y: 22, r: 2.4, c: '#475569', shape: 'circle' },
  { x: 0, y: -26, r: 2.5, c: '#22c55e', shape: 'square' },
  { x: 8, y: -14, r: 1.9, c: '#d97706', shape: 'circle' },
] as const;

export function InkBurst({ burstKey }: { burstKey: number }) {
  if (burstKey === 0) return null;
  return (
    <span
      key={burstKey}
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20"
    >
      {SPARK_ANGLES.map((spark, i) => (
        <motion.span
          key={i}
          initial={{ x: 0, y: 0, scale: 0.4, opacity: 1, rotate: 0 }}
          animate={{
            x: spark.x,
            y: spark.y,
            scale: [0.6, 1.15, 0],
            opacity: [1, 0.9, 0],
            rotate: spark.shape === 'square' ? 110 : 0,
          }}
          transition={{
            duration: 0.58,
            ease: [0.16, 1, 0.3, 1],
            delay: i * 0.014,
          }}
          className="absolute block"
          style={{
            width: spark.r * 2,
            height: spark.r * 2,
            marginLeft: -spark.r,
            marginTop: -spark.r,
            backgroundColor: spark.c,
            borderRadius: spark.shape === 'circle' ? '9999px' : '1px',
          }}
        />
      ))}
    </span>
  );
}

/**
 * Animated SVG status icon:
 * - Pending: quiet hollow ring
 * - In Progress: amber rotating half-arc
 * - Done: forest green disc with self-drawing ink checkmark
 */
export function StatusCheckIcon({ status }: { status: TaskStatus }) {
  return (
    <span className="relative flex h-4.5 w-4.5 items-center justify-center shrink-0">
      <AnimatePresence mode="wait" initial={false}>
        {status === 'Done' ? (
          <motion.svg
            key="done"
            viewBox="0 0 20 20"
            className="h-4.5 w-4.5"
            initial={{ scale: 0.55, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.6, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 520, damping: 24 }}
          >
            <circle cx="10" cy="10" r="9" fill="#15803d" />
            <motion.path
              d="M6 10.4L8.8 13.2L14.2 7.2"
              fill="none"
              stroke="#ffffff"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1], delay: 0.04 }}
            />
          </motion.svg>
        ) : status === 'In Progress' ? (
          <motion.svg
            key="progress"
            viewBox="0 0 20 20"
            className="h-4.5 w-4.5"
            initial={{ scale: 0.65, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.65, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 450, damping: 26 }}
          >
            <circle
              cx="10"
              cy="10"
              r="7.75"
              fill="none"
              stroke="#fde68a"
              strokeWidth="2"
            />
            <motion.path
              d="M10 2.25 A7.75 7.75 0 0 1 17.75 10"
              fill="none"
              stroke="#b45309"
              strokeWidth="2.2"
              strokeLinecap="round"
              animate={{ rotate: 360 }}
              transition={{ duration: 3.4, repeat: Infinity, ease: 'linear' }}
              style={{ transformOrigin: '10px 10px' }}
            />
            <circle cx="10" cy="10" r="2.2" fill="#b45309" />
          </motion.svg>
        ) : (
          <motion.svg
            key="pending"
            viewBox="0 0 20 20"
            className="h-4.5 w-4.5"
            initial={{ scale: 0.75, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.75, opacity: 0 }}
            transition={{ duration: 0.16 }}
          >
            <circle
              cx="10"
              cy="10"
              r="7.75"
              fill="#ffffff"
              stroke="#94a3b8"
              strokeWidth="1.75"
            />
          </motion.svg>
        )}
      </AnimatePresence>
    </span>
  );
}

/**
 * Playful minimalist ink stamp that springs into view when a view reaches 100% Done.
 */
export function AllClearStamp({ show }: { show: boolean }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.span
          initial={{ scale: 1.5, opacity: 0, rotate: -14 }}
          animate={{ scale: 1, opacity: 1, rotate: -5 }}
          exit={{ scale: 0.85, opacity: 0, rotate: -10 }}
          transition={{ type: 'spring', stiffness: 380, damping: 20 }}
          className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-display font-bold tracking-wide text-emerald-700 border border-emerald-600/50 rounded select-none bg-emerald-50/60 whitespace-nowrap"
        >
          <Check className="h-3 w-3 stroke-[2.5]" />
          All clear
        </motion.span>
      )}
    </AnimatePresence>
  );
}

/**
 * Whisper-light custom monoline SVG notebook & pen illustration for empty states.
 */
export function EmptyNotebookArt() {
  return (
    <motion.svg
      viewBox="0 0 180 120"
      className="w-40 h-28 mx-auto text-slate-300"
      fill="none"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      aria-hidden="true"
    >
      {/* Subtle ground shadow */}
      <ellipse cx="90" cy="102" rx="52" ry="6" fill="#e2e8f0" opacity="0.65" />

      {/* Open ledger book */}
      <motion.g
        animate={{ y: [0, -2.5, 0] }}
        transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
      >
        <path
          d="M34 32 C34 27, 40 24, 48 24 L86 28 L86 90 L44 86 C38 85.5, 34 81, 34 76 Z"
          fill="#ffffff"
          stroke="#cbd5e1"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M146 32 C146 27, 140 24, 132 24 L94 28 L94 90 L136 86 C142 85.5, 146 81, 146 76 Z"
          fill="#ffffff"
          stroke="#cbd5e1"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        {/* Spine */}
        <path
          d="M86 28 C88 26, 92 26, 94 28 L94 90 C92 92, 88 92, 86 90 Z"
          fill="#f1f5f9"
          stroke="#cbd5e1"
          strokeWidth="1.5"
        />

        {/* Ruled ledger lines (left page) */}
        <path d="M46 42 L76 44.5" stroke="#cbd5e1" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M46 54 L72 56" stroke="#e2e8f0" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M46 66 L76 68" stroke="#e2e8f0" strokeWidth="1.5" strokeLinecap="round" />

        {/* Check mark accent on right page */}
        <circle cx="109" cy="43" r="4" fill="#dbeafe" />
        <path d="M107 43 L108.5 44.5 L111.5 41.5" stroke="#1d4ed8" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M118 43 L134 42" stroke="#cbd5e1" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M105 56 L134 54" stroke="#e2e8f0" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M105 68 L128 66.5" stroke="#e2e8f0" strokeWidth="1.5" strokeLinecap="round" />
      </motion.g>

      {/* Gently hovering pen */}
      <motion.g
        animate={{ y: [0, -5, 0], rotate: [-18, -14, -18] }}
        transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
        style={{ transformOrigin: '132px 30px' }}
      >
        <rect
          x="126"
          y="6"
          width="8"
          height="32"
          rx="2.5"
          fill="#0f172a"
        />
        <path d="M126 36 L130 44 L134 36 Z" fill="#1d4ed8" />
        <rect x="128" y="10" width="4" height="2" rx="1" fill="#94a3b8" />
      </motion.g>
    </motion.svg>
  );
}

/**
 * Tactile Export button with press-bounce, ink sweep bar, and brief checkmark morph.
 */
export function ExportButton({
  label,
  doneLabel,
  disabled,
  variant = 'secondary',
  onExport,
}: {
  label: string;
  doneLabel: string;
  disabled?: boolean;
  variant?: 'secondary' | 'slate';
  onExport: () => Promise<void> | void;
}) {
  const [state, setState] = useState<'idle' | 'working' | 'done'>('idle');

  const handleClick = async () => {
    if (disabled || state !== 'idle') return;
    setState('working');
    try {
      await onExport();
      setState('done');
      window.setTimeout(() => setState('idle'), 1700);
    } catch {
      setState('idle');
    }
  };

  const baseStyles =
    variant === 'slate'
      ? 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 disabled:border-slate-200'
      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:text-slate-900 disabled:bg-slate-50 disabled:text-slate-300 disabled:border-slate-200';

  return (
    <motion.button
      type="button"
      onClick={handleClick}
      disabled={disabled}
      whileHover={disabled ? undefined : { y: -1 }}
      whileTap={disabled ? undefined : { scale: 0.96, y: 0 }}
      transition={{ type: 'spring', stiffness: 520, damping: 28 }}
      className={`relative overflow-hidden inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed ${baseStyles}`}
    >
      <AnimatePresence mode="wait" initial={false}>
        {state === 'done' ? (
          <motion.span
            key="done"
            initial={{ y: 8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -8, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 460, damping: 24 }}
            className="inline-flex items-center gap-1.5"
          >
            <Check className={`h-3.5 w-3.5 ${variant === 'slate' ? 'text-emerald-300' : 'text-emerald-600'}`} />
            {doneLabel}
          </motion.span>
        ) : (
          <motion.span
            key="idle"
            initial={{ y: 8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -8, opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="inline-flex items-center gap-1.5"
          >
            <motion.span
              animate={state === 'working' ? { y: [0, 3, 0] } : { y: 0 }}
              transition={{ duration: 0.35, repeat: state === 'working' ? Infinity : 0 }}
              className="inline-flex"
            >
              <Download className="h-3.5 w-3.5" />
            </motion.span>
            {label}
          </motion.span>
        )}
      </AnimatePresence>

      {/* Subtle bottom ink sweep line on completion */}
      {state === 'done' && (
        <motion.span
          aria-hidden="true"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
          className={`absolute bottom-0 left-0 right-0 h-[2px] origin-left ${
            variant === 'slate' ? 'bg-emerald-400' : 'bg-emerald-600'
          }`}
        />
      )}
    </motion.button>
  );
}
