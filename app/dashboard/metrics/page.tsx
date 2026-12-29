import { getServerSession } from "next-auth";
import { MetricGuide } from "@/components/dashboard/metric-guide";
import { authOptions } from "@/lib/auth";
import { DEFAULT_TIME_ZONE, localDateKey } from "@/lib/dates";
import { describeSignal, GUIDE_SIGNALS, type GuideKey, type SignalContext } from "@/lib/guide";
import { loadGuideDays } from "@/lib/guide-data";
import { getPrisma } from "@/lib/prisma";
import { readGuidanceProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function MetricGuidePage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const database = getPrisma();
  const profile = await database.user.findUnique({
    where: { id: session.user.id },
    select: { ageYears: true, heightCm: true, weightKg: true, sex: true, trainingBackground: true, goal: true, timeZone: true },
  });
  const timeZone = profile?.timeZone ?? DEFAULT_TIME_ZONE;
  const today = localDateKey(new Date(), timeZone);
  const days = await loadGuideDays(database, session.user.id, today);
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
      timeZone={timeZone}
      timeZones={[...new Set([timeZone, "UTC", ...Intl.supportedValuesOf("timeZone")])].sort()}
      today={today}
      signals={signals}
    />
  );
}
