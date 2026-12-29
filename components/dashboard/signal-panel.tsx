import { SIGNAL_MOODS } from "@/components/dashboard/day-readings";
import { RangeBar, SIGNAL_TEXT } from "@/components/visual/range-bar";
import { formatDateKey } from "@/lib/dates";
import { CHART_WEEKS, formatGuideValue, formatUsualRange, GUIDE_SIGNALS, type Shift, type SignalContext } from "@/lib/guide";

const comparisonText: Record<Shift, string> = {
  higher: "Higher than your usual",
  lower: "Lower than your usual",
  usual: "Close to your usual",
};

function trendText({ key, trend, yearAgo }: SignalContext) {
  if (!trend) return null;
  const recent = formatGuideValue(trend.recent.value, key);
  const earlier = formatGuideValue(trend.earlier.value, key);
  const change = trend.change === "usual"
    ? `Steady over the past 8 weeks, at ${recent}.`
    : `${trend.change === "higher" ? "Up" : "Down"} from ${earlier} to ${recent} between the last two 4-week periods.`;
  return yearAgo ? `${change} A year ago it was ${formatGuideValue(yearAgo.value, key)}.` : change;
}

/** What a reading is now, how it compares with the person's usual, and where it is heading. */
export function SignalPanel({ signal, today, titled }: { signal: SignalContext; today: string; titled: boolean }) {
  const { key, latest, week, usual, comparison, comparable } = signal;
  const trend = trendText(signal);
  return (
    <div className="rounded-2xl bg-canvas/60 px-5 py-4 text-ink">
      {titled && <div className="mb-1 text-xs font-semibold">{GUIDE_SIGNALS[key].label}</div>}
      {latest ? (
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="text-3xl font-semibold tabular-nums tracking-tight">{formatGuideValue(latest.value, key)}</span>
          <span className="text-xs text-muted">{latest.date === today ? "Today" : formatDateKey(latest.date)}</span>
        </div>
      ) : <div className="text-sm font-semibold">No reading in the past week</div>}
      {comparable && (
        <>
          <p className="mt-1 text-sm font-medium leading-6">
            {comparison ? `${comparisonText[comparison]} this week` : usual ? "Too few readings this week to compare" : "Learning your usual range"}
          </p>
          {usual && week && (
            <div className="my-3"><RangeBar value={week.value} low={usual.low} high={Math.min(usual.high, GUIDE_SIGNALS[key].plausible[1])} color={SIGNAL_MOODS[key]} label={`7-day average ${formatGuideValue(week.value, key)}, usual range ${formatUsualRange(usual, key)}`} /></div>
          )}
          <dl className="mt-1 space-y-0.5 text-xs leading-5 text-muted">
            {week && (
              <div className="flex justify-between gap-3">
                <dt>7-day average</dt>
                <dd className="text-right tabular-nums">{formatGuideValue(week.value, key)}</dd>
              </div>
            )}
            {usual && (
              <div className="flex justify-between gap-3">
                <dt>Your usual range</dt>
                <dd className="text-right tabular-nums">{formatUsualRange(usual, key)}</dd>
              </div>
            )}
          </dl>
          <WeeklyLine signal={signal} />
          {trend && <p className="mt-1 text-xs leading-5 text-muted">{trend}</p>}
        </>
      )}
    </div>
  );
}

function WeeklyLine({ signal }: { signal: SignalContext }) {
  const values = signal.weeks.filter((value) => value !== null);
  if (values.length < 4) return null;
  const min = Math.min(...values);
  const range = Math.max(...values) - min || 1;
  const point = (value: number, index: number) =>
    `${((index / (CHART_WEEKS - 1)) * 200).toFixed(1)},${(32 - ((value - min) / range) * 28).toFixed(1)}`;
  // A week without enough readings leaves a break in the line.
  const segments: string[][] = [[]];
  signal.weeks.forEach((value, index) => {
    if (value === null) segments.push([]);
    else segments[segments.length - 1].push(point(value, index));
  });
  return (
    <svg
      viewBox="-3 0 206 36"
      preserveAspectRatio="none"
      className={`mt-4 h-16 w-full ${SIGNAL_TEXT[SIGNAL_MOODS[signal.key]]}`}
      role="img"
      aria-label={`Weekly averages over the past ${CHART_WEEKS} weeks, from ${formatGuideValue(min, signal.key)} to ${formatGuideValue(min + range, signal.key)}`}
    >
      {segments.filter((points) => points.length > 0).map((points) => (
        // A single week is drawn as a dot: a line from the point to itself with round ends.
        <polyline
          key={points[0]}
          points={(points.length > 1 ? points : [points[0], points[0]]).join(" ")}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}
