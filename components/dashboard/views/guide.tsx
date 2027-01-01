import { MetricGuide } from "@/components/dashboard/metric-guide";
import { DEFAULT_TIME_ZONE, localDateKey } from "@/lib/dates";
import { describeSignal, GUIDE_SIGNALS, type GuideKey, type SignalContext } from "@/lib/guide";
import { loadGuideDays } from "@/lib/guide-data";
import { readGuidanceProfile } from "@/lib/profile";
import type { Viewer } from "@/lib/viewer";

export async function GuideView({ viewer }: { viewer: Viewer }) {
  const { database, userId } = viewer;
  const profile = await database.user.findUnique({
    where: { id: userId },
    select: { ageYears: true, heightCm: true, weightKg: true, sex: true, trainingBackground: true, goal: true, timeZone: true },
  });
  const timeZone = profile?.timeZone ?? DEFAULT_TIME_ZONE;
  const today = localDateKey(new Date(), timeZone);
  const days = await loadGuideDays(database, userId, today);
  const signals = Object.fromEntries(
    (Object.keys(GUIDE_SIGNALS) as GuideKey[]).map((key) => [key, describeSignal(days, key)]),
  ) as Record<GuideKey, SignalContext>;

  return (
    <MetricGuide
      profile={{
        ageYears: profile?.ageYears ?? null,
        heightCm: profile?.heightCm ?? null,
        weightKg: profile?.weightKg ?? null,
        ...readGuidanceProfile(profile),
      }}
      today={today}
      signals={signals}
    />
  );
}
