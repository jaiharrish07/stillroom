import type { Ambience as Kind } from "@/lib/domain/types";

/** Repeatable scatter, so nothing jumps when the view re-renders. */
const scatter = (i: number, salt: number) => ((Math.sin(i * 127.1 + salt * 311.7) * 43758.5453) % 1 + 1) % 1;

/** Slow, sparse movement made only of transforms and opacity. */
export function Ambience({ kind }: { kind: Kind }) {
  if (kind === "none") return null;
  const count = kind === "rain" ? 38 : kind === "snow" ? 30 : 16;
  return (
    <div className="ambience pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {Array.from({ length: count }, (_, i) => {
        const a = scatter(i, 1), b = scatter(i, 2), c = scatter(i, 3);
        const left = `${a * 100}%`;
        if (kind === "rain") {
          const seconds = 1.6 + b * 1.4;
          return <span key={i} className="absolute top-0 w-px rounded-full bg-[#c9d4ea]" style={{ left, height: 26 + c * 34, opacity: 0.1 + b * 0.18, animation: `fall ${seconds}s linear ${-c * seconds}s infinite` }} />;
        }
        if (kind === "snow") {
          const seconds = 14 + b * 12, size = 2 + c * 4;
          return <span key={i} className="absolute top-0 rounded-full bg-[#f3ecf5]" style={{ left, width: size, height: size, opacity: 0.2 + b * 0.35, "--drift": `${(c - 0.5) * 120}px`, animation: `fall ${seconds}s linear ${-c * seconds}s infinite` } as React.CSSProperties} />;
        }
        const seconds = 7 + b * 7;
        return <span key={i} className="absolute size-1.5 rounded-full bg-[#f4d58d] shadow-[0_0_12px_4px_rgb(244_213_141/0.45)]" style={{ left, top: `${25 + c * 65}%`, opacity: 0, "--drift": `${(b - 0.5) * 90}px`, animation: `glow ${seconds}s ease-in-out ${-c * seconds}s infinite` } as React.CSSProperties} />;
      })}
    </div>
  );
}
