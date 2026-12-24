import { cx } from "@/lib/cx";
import type { Priority } from "@/lib/domain/types";

export const PRIORITY_LABEL: Record<Priority, string> = { urgent: "Urgent", high: "High", medium: "Medium", low: "Low" };

/** Each priority has its own shape as well as colour, so it reads without colour vision. */
const SHAPES: Record<Priority, React.ReactNode> = {
  urgent: <path d="M7 1.2 13 7l-6 5.8L1 7z" />,
  high: <path d="M7 1.6 13 12H1z" strokeLinejoin="round" />,
  medium: <circle cx="7" cy="7" r="5.4" />,
  low: <path d="M2 12C1.500 5.500 6 2 12.300 1.700 12.500 8.500 8.500 12.300 2 12z" />,
};

export function PriorityMark({ priority, size = 12, className }: { priority: Priority; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 14 14" width={size} height={size} aria-hidden className={cx("shrink-0", className)}
      style={{ fill: `var(--${priority})`, stroke: `color-mix(in srgb, var(--${priority}) 70%, var(--ink))`, strokeWidth: 1 }}>
      {SHAPES[priority]}
    </svg>
  );
}

export function PriorityChip({ priority }: { priority: Priority }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-bold text-ink" style={{ background: `var(--${priority}-wash)` }}>
      <PriorityMark priority={priority} />
      {PRIORITY_LABEL[priority]}
    </span>
  );
}
