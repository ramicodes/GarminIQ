/** Three usual ranges, each with today's reading on it. */
export function Mark({ size = 34 }: { size?: number }) {
  const bars = [
    { x: 6, y: 11, height: 14, dot: 20, color: "text-sleep" },
    { x: 13.75, y: 7, height: 18, dot: 11, color: "text-ready" },
    { x: 21.5, y: 9, height: 13, dot: 14.5, color: "text-heart" },
  ];
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="shrink-0">
      {bars.map(({ x, y, height, dot, color }) => (
        <g key={x} className={color} fill="currentColor">
          <rect x={x} y={y} width="4.5" height={height} rx="2.25" opacity="0.35" />
          <circle cx={x + 2.25} cy={dot} r="2.9" />
        </g>
      ))}
    </svg>
  );
}
