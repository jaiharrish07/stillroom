"use client";

import { useId, useState } from "react";
import { cx } from "@/lib/cx";
import { addDays, daysBetween, formatDay, shortDay, startOfWeek, type Day } from "@/lib/domain/dates";
import { heatLevel, type Bucket, type DayCounts } from "@/lib/domain/stats";

const tasksText = (n: number) => `${n} task${n === 1 ? "" : "s"}`;

/** One series of counts. The caption names it, so there is no legend. */
export function BarChart({ buckets, caption, labelFor, titleFor }: {
  buckets: Bucket[]; caption: string; labelFor: (day: Day, index: number) => string; titleFor: (day: Day) => string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const id = useId();
  const max = Math.max(4, ...buckets.map((b) => b.count));
  const peak = buckets.findIndex((b) => b.count === Math.max(...buckets.map((x) => x.count)));
  const shown = active === null ? null : buckets[active];
  return (
    <figure aria-labelledby={id}>
      <figcaption id={id} className="flex min-h-6 flex-wrap justify-between gap-x-4 text-sm">
        <span className="font-semibold">{caption}</span>
        <span className="text-ink-soft" aria-hidden>{shown && `${titleFor(shown.start)}: ${tasksText(shown.count)}`}</span>
      </figcaption>
      <div className="mt-3 flex h-40 items-stretch border-b border-ink-soft/50" aria-hidden onPointerLeave={() => setActive(null)}>
        {buckets.map((bucket, i) => (
          <div key={bucket.start} className="flex flex-1 flex-col items-center justify-end" onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)}>
            {bucket.count > 0 && (i === peak || i === active || i === buckets.length - 1) && <span className="mb-1 text-xs font-semibold tabular-nums">{bucket.count}</span>}
            <div
              className={cx("w-[min(24px,calc(100%-2px))] rounded-t-[4px] transition-opacity", active !== null && active !== i && "opacity-55")}
              style={{ height: `${(bucket.count / max) * 82}%`, background: "var(--heat-3)" }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex text-xs text-ink-soft" aria-hidden>
        {buckets.map((bucket, i) => <span key={bucket.start} className="flex-1 text-center whitespace-nowrap">{labelFor(bucket.start, i)}</span>)}
      </div>
      <table className="sr-only">
        <caption>{caption}</caption>
        <tbody>{buckets.map((b) => <tr key={b.start}><th scope="row">{titleFor(b.start)}</th><td>{tasksText(b.count)}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}

const WEEKS = 26;

/** Half a year of finished tasks, one square a day, Monday at the top. */
export function Heatmap({ counts, today }: { counts: DayCounts; today: Day }) {
  const [active, setActive] = useState<Day | null>(null);
  const first = addDays(startOfWeek(today), -(WEEKS - 1) * 7);
  const days = Array.from({ length: daysBetween(first, today) + 1 }, (_, i) => addDays(first, i));
  const total = days.reduce((sum, day) => sum + (counts.get(day) ?? 0), 0);
  const shown = active ?? today;
  return (
    <figure>
      <figcaption className="flex min-h-6 flex-wrap justify-between gap-x-4 text-sm">
        <span className="font-semibold">Last six months: {tasksText(total)} completed</span>
        <span className="text-ink-soft" aria-hidden>{formatDay(shown, { weekday: "short", day: "numeric", month: "short" })}: {tasksText(counts.get(shown) ?? 0)}</span>
      </figcaption>
      <div role="img" aria-label={`${tasksText(total)} completed across the last ${WEEKS} weeks. The daily chart lists exact numbers.`} className="mt-3 max-w-3xl" onPointerLeave={() => setActive(null)}>
        <div className="mb-1 grid text-xs text-ink-soft" style={{ gridTemplateColumns: `repeat(${WEEKS}, minmax(0, 1fr))` }}>
          {Array.from({ length: WEEKS }, (_, w) => {
            const monday = addDays(first, w * 7);
            // Label a month on its first full week, leaving room at the end.
            const label = Number(monday.slice(8)) <= 7 && w < WEEKS - 1 ? formatDay(monday, { month: "short" }) : "";
            return <span key={w} className="overflow-visible whitespace-nowrap">{label}</span>;
          })}
        </div>
        <div className="grid grid-flow-col grid-rows-7 gap-[3px]" style={{ gridAutoColumns: "minmax(0, 1fr)" }}>
          {days.map((day) => (
            <span
              key={day} onPointerEnter={() => setActive(day)} onPointerDown={() => setActive(day)}
              className={cx("aspect-square rounded-[25%]", day === shown && "outline-2 outline-offset-1 outline-ink-soft")}
              style={{ background: `var(--heat-${heatLevel(counts.get(day) ?? 0)})` }}
            />
          ))}
        </div>
      </div>
      <p className="mt-3 flex items-center gap-1 text-xs text-ink-soft" aria-hidden>
        Quieter {[0, 1, 2, 3, 4].map((l) => <span key={l} className="size-3 rounded-[3px]" style={{ background: `var(--heat-${l})` }} />)} Busier
      </p>
    </figure>
  );
}

export const weekTitle = (day: Day) => `Week of ${shortDay(day)}`;
export const dayTitle = (day: Day) => formatDay(day, { weekday: "short", day: "numeric", month: "short" });
