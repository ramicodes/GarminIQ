export interface ReadinessSignals {
  hrvMs: number | null;
  sleepScore: number | null;
  restingHeartRateBpm: number | null;
  bodyBattery: number | null;
}

const clampScore = (value: number) => Math.max(0, Math.min(100, value));

/** Returns null unless last night's sleep score and HRV are both present. */
export function computeReadiness(signals: ReadinessSignals | null | undefined): number | null {
  if (!signals || signals.hrvMs === null || signals.sleepScore === null) return null;
  const scores = [
    clampScore((signals.hrvMs - 25) * 1.35),
    signals.sleepScore,
    signals.restingHeartRateBpm === null
      ? null
      : clampScore(100 - (signals.restingHeartRateBpm - 48) * 4),
    signals.bodyBattery,
  ].filter((value): value is number => value !== null);
  return Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length);
}
