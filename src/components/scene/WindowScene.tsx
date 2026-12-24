"use client";

import { cx } from "@/lib/cx";
import { useClock } from "@/state/clock";

type Light = "dawn" | "day" | "dusk" | "night";

function lightAt(time: string): Light {
  const hour = Number(time.slice(0, 2));
  if (hour >= 5 && hour < 8) return "dawn";
  if (hour >= 8 && hour < 17) return "day";
  if (hour >= 17 && hour < 20) return "dusk";
  return "night";
}

const SKY: Record<Light, { sky: [string, string]; far: string; mid: string; near: string; orb: string; orbY: number; text: string }> = {
  dawn: { sky: ["#c9c6de", "#f3d5c4"], far: "#bfb0c8", mid: "#a598b5", near: "#83819f", orb: "#fbe9c8", orbY: 78, text: "#3d3548" },
  day: { sky: ["#bcd2dc", "#e9e4da"], far: "#b3c4c4", mid: "#98b0a5", near: "#7c9785", orb: "#fdf6de", orbY: 42, text: "#33303f" },
  dusk: { sky: ["#6d5c85", "#d99c8b"], far: "#8d6d8b", mid: "#6d587a", near: "#4d4263", orb: "#f8d7a4", orbY: 88, text: "#fff6ea" },
  night: { sky: ["#232540", "#454468"], far: "#3c3c5e", mid: "#303150", near: "#242540", orb: "#f3ecd2", orbY: 40, text: "#f5eee0" },
};

const STARS = [[60, 22], [150, 48], [250, 18], [345, 60], [430, 28], [540, 46], [640, 20], [735, 58], [880, 24], [1010, 50], [1120, 26], [1160, 70]];

/** The window above the desk. Its light follows the local time. */
export function WindowScene({ children, compact }: { children: React.ReactNode; compact?: boolean }) {
  const { time } = useClock();
  const light = lightAt(time);
  const c = SKY[light];
  return (
    <header className={cx("relative overflow-hidden", compact ? "h-24" : "h-36 md:h-44")} style={{ color: c.text }}>
      <svg viewBox="0 0 1200 180" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full dark:brightness-[.88]" aria-hidden>
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c.sky[0]} /><stop offset="1" stopColor={c.sky[1]} /></linearGradient>
          <radialGradient id="halo"><stop offset="0" stopColor={c.orb} stopOpacity=".75" /><stop offset="1" stopColor={c.orb} stopOpacity="0" /></radialGradient>
        </defs>
        <rect width="1200" height="180" fill="url(#sky)" />
        {light === "night" && STARS.map(([x, y], i) => (
          <circle key={x} cx={x} cy={y} r={i % 3 ? 1.1 : 1.700} fill="#f5eee0" style={{ animation: `twinkle ${4 + (i % 4)}s ${i * 0.4}s ease-in-out infinite` }} />
        ))}
        <circle cx="800" cy={c.orbY} r="70" fill="url(#halo)" />
        <circle cx="800" cy={c.orbY} r="19" fill={c.orb} />
        {light === "night" && <circle cx="808" cy={c.orbY - 5} r="16" fill={c.sky[0]} opacity=".9" />}
        <path d="M0 118C120 86 220 112 330 100S560 70 690 96s230 8 340-8 130 6 170 12v80H0z" fill={c.far} />
        <path d="M0 142c100-24 230-6 340-14s200-34 330-16 200 34 320 14 160-8 210-4v58H0z" fill={c.mid} />
        <path d="M0 164c150-20 300 2 470-6s260-18 400-6 230 6 330-6v34H0z" fill={c.near} />
        {/* Window frame */}
        <g fill="none" stroke="var(--paper)" strokeOpacity=".62"><path d="M300 0v180M900 0v180" strokeWidth="7" /></g>
        {/* Things on the sill */}
        <g>
          <path d="M1044 180c-4-10-6-22-6-30h46c0 8-2 20-6 30z" fill="#b8745f" />
          <path d="M1035 144h52v8h-52z" fill="#c98a72" />
          <g fill="none" stroke="#55694a" strokeWidth="3" strokeLinecap="round">
            <path d="M1061 146c0-22-2-38 2-58M1061 140c-9-14-18-20-28-24M1062 136c8-14 16-20 27-26" />
          </g>
          <g fill="#7c9473">
            <path d="M1063 90c-12-8-12-24 0-34 12 10 12 26 0 34zM1034 117c-14 3-24-6-26-18 13-2 25 6 26 18zM1088 111c0-13 9-22 23-22 2 13-9 23-23 22z" />
          </g>
          <path d="M972 180v-28h34v28zM1006 158h7a6 6 0 0 1 0 13h-7" fill="#efe4d6" stroke="#efe4d6" strokeWidth="3" />
          <path d="M982 144c-5-6 5-9 0-16M994 144c-5-6 5-9 0-16" fill="none" stroke="#fffaf2" strokeOpacity=".6" strokeWidth="2.200" strokeLinecap="round" />
        </g>
      </svg>
      <div className="absolute inset-x-0 bottom-0 h-2 bg-paper/80" />
      <div className="relative mx-auto flex h-full max-w-[1560px] flex-col justify-end px-4 pb-5 md:px-6">{children}</div>
    </header>
  );
}
