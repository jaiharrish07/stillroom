/** Burns down as the session goes on. `left` runs from 1 (new) to 0 (spent). */
export function Candle({ left, lit }: { left: number; lit: boolean }) {
  const height = 24 + left * 92;
  const top = 150 - height;
  return (
    <svg viewBox="0 0 120 180" className="h-44 w-auto md:h-56" aria-hidden>
      <defs><radialGradient id="candle-glow"><stop offset="0" stopColor="#f8d79a" stopOpacity=".55" /><stop offset="1" stopColor="#f8d79a" stopOpacity="0" /></radialGradient></defs>
      <ellipse cx="60" cy="158" rx="42" ry="9" fill="#5b4a5c" />
      <ellipse cx="60" cy="154" rx="42" ry="9" fill="#7b657a" />
      <g style={{ transform: `translateY(${top}px)`, transition: "transform 1s linear" }}>
        {lit && <circle cx="60" cy="-14" r="58" fill="url(#candle-glow)" />}
        <path d="M60 4v-9" stroke="#3a2e33" strokeWidth="2.500" strokeLinecap="round" />
        {lit && (
          <g style={{ transformOrigin: "60px -4px", animation: "flicker 3.2s ease-in-out infinite" }}>
            <path d="M60-36c9 13 11 20 11 24a11 11 0 0 1-22 0c0-4 2-11 11-24z" fill="#f2b56b" />
            <path d="M60-24c4 7 5.500 10 5.500 13a5.500 5.500 0 0 1-11 0c0-3 1.500-6 5.500-13z" fill="#fdeec4" />
          </g>
        )}
      </g>
      <g style={{ transform: `scaleY(${height / 116})`, transformOrigin: "60px 152px", transition: "transform 1s linear" }}>
        <path d="M43 40h34v112c-9 4-25 4-34 0z" fill="#efe0cf" />
        <path d="M66 40h11v112c-3 1.500-7 2.500-11 3z" fill="#d9c5b4" />
      </g>
      <ellipse cx="60" cy={top + 4} rx="17" ry="4.500" fill="#f9efe1" style={{ transition: "cy 1s linear" }} />
    </svg>
  );
}
