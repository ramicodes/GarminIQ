import {
  Activity,
  ArrowUpRight,
  BatteryCharging,
  Footprints,
  HeartPulse,
  Moon,
  Scale,
  Sparkles,
  Waves,
} from "lucide-react";
import { ProfileEditor } from "@/components/dashboard/profile-editor";
import {
  calculateBmi,
  getAdultBmiCategory,
  getSleepRecommendation,
  type UserProfileInput,
} from "@/lib/profile";

interface RecentMetrics {
  daysAvailable: number;
  hrvMs: number | null;
  restingHeartRateBpm: number | null;
  sleepDurationMin: number | null;
  sleepScore: number | null;
  steps: number | null;
  stressAvg: number | null;
  bodyBattery: number | null;
  spo2Avg: number | null;
  activityCount: number;
  activityMinutes: number | null;
}

function formatNumber(value: number | null, digits = 0) {
  return value === null
    ? null
    : value.toLocaleString("en", { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

function RecentValue({ children }: { children: string | null }) {
  return (
    <div className="mt-3 rounded-lg bg-canvas px-3 py-2.5 text-sm text-ink sm:mt-0">
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted">Your recent data</div>
      <div className="mt-1 font-semibold">{children ?? "No recent reading"}</div>
    </div>
  );
}

function SourceLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 font-medium text-teal underline decoration-teal/40 underline-offset-2 hover:decoration-teal"
    >
      {children}<ArrowUpRight size={12} aria-hidden="true" />
    </a>
  );
}

function MetricRow({
  icon,
  title,
  guidance,
  context,
  source,
}: {
  icon: React.ReactNode;
  title: string;
  guidance: React.ReactNode;
  context: string | null;
  source: React.ReactNode;
}) {
  return (
    <article className="grid gap-3 py-5 sm:grid-cols-[minmax(140px,0.65fr)_minmax(0,1.6fr)_minmax(170px,0.8fr)] sm:gap-6">
      <h3 className="flex items-start gap-2 text-sm font-semibold">
        <span className="mt-0.5 shrink-0 text-teal" aria-hidden="true">{icon}</span>
        {title}
      </h3>
      <div className="max-w-prose text-sm leading-6 text-muted">
        {guidance}
        <div className="mt-2 text-xs leading-5">{source}</div>
      </div>
      <RecentValue>{context}</RecentValue>
    </article>
  );
}

export function MetricGuide({
  profile,
  timeZone,
  timeZones,
  recent,
}: {
  profile: UserProfileInput;
  timeZone: string;
  timeZones: string[];
  recent: RecentMetrics;
}) {
  const bmi = calculateBmi(profile.heightCm, profile.weightKg);
  const bmiCategory = bmi === null ? null : getAdultBmiCategory(bmi, profile.ageYears);
  const sleepGuidance = getSleepRecommendation(profile.ageYears);
  const bmiContext = bmi === null
    ? null
    : `BMI ${bmi.toFixed(1)}${bmiCategory ? ` · ${bmiCategory}` : " · adult category not applicable"}`;
  const activityContext = recent.activityMinutes === null
    ? null
    : `${recent.activityCount} recorded activities · ${recent.activityMinutes} min total`;

  return (
    <div className="space-y-6">
      <header className="max-w-3xl">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Metric guide</h1>
        <p className="mt-2 text-sm leading-6 text-muted">
          Learn what a wearable signal can—and cannot—tell you. Public-health guidance, device scores, and your own pattern are different kinds of evidence.
        </p>
      </header>

      <ProfileEditor profile={profile} timeZone={timeZone} timeZones={timeZones} />

      <section className="rounded-xl border border-teal-border bg-teal-soft px-4 py-4 sm:px-5">
        <div className="flex items-start gap-3">
          <Sparkles className="mt-0.5 shrink-0 text-teal" size={18} aria-hidden="true" />
          <div className="max-w-3xl">
            <h2 className="text-sm font-semibold">How to read these signals together</h2>
            <p className="mt-1 text-sm leading-6 text-ink">
              Age helps choose broad sleep guidance; height and weight produce a screening-only BMI. Recent wearable averages describe recorded days, not a medical assessment. They cannot establish biological age, predict lifespan, or set a precise personal target.
            </p>
            {recent.daysAvailable === 0 && (
              <p className="mt-2 text-sm leading-5 text-ink">
                There are no daily readings from the last 7 days yet. The explanations below remain general; sync Garmin when ready.
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-line bg-white px-4 shadow-card sm:px-6">
        <div className="border-b border-line py-5">
          <h2 className="text-lg font-semibold">Your signals, in context</h2>
          <p className="mt-1 text-sm text-muted">
            Recent values average available records from the last 7 days; missing days are not treated as zero.
          </p>
        </div>
        <div className="divide-y divide-line">
          <MetricRow
            icon={<Waves size={16} />}
            title="Heart-rate variability"
            context={recent.hrvMs === null ? null : `${formatNumber(recent.hrvMs)} ms average`}
            guidance={<>HRV is variation in the time between beats. There is no universal “optimal” wearable number: compare like-for-like measurements with your own longer-term baseline. Sleep, illness, training, stress, alcohol, measurement timing, and device algorithms can all affect it. A single dip is not a diagnosis.</>}
            source={<SourceLink href="https://developer.garmin.com/gc-developer-program/personal/swagger-docs/">Garmin Personal API metric definitions</SourceLink>}
          />
          <MetricRow
            icon={<HeartPulse size={16} />}
            title="Resting heart rate"
            context={recent.restingHeartRateBpm === null ? null : `${formatNumber(recent.restingHeartRateBpm)} bpm average`}
            guidance={<>MedlinePlus lists 60–100 bpm for most people age 10 and older at rest, and 40–60 bpm for well-trained athletes. Fitness, medicines, illness, and other factors matter; age and BMI alone cannot set your target. Pay attention to persistent changes from your usual level and how you feel.</>}
            source={<SourceLink href="https://medlineplus.gov/ency/article/003399.htm">MedlinePlus: Pulse</SourceLink>}
          />
          <MetricRow
            icon={<Moon size={16} />}
            title="Sleep duration & score"
            context={recent.sleepDurationMin === null && recent.sleepScore === null
              ? null
              : `${recent.sleepDurationMin === null ? "" : `${(recent.sleepDurationMin / 60).toFixed(1)} h duration`}${recent.sleepDurationMin !== null && recent.sleepScore !== null ? " · " : ""}${recent.sleepScore === null ? "" : `score ${formatNumber(recent.sleepScore)}`}`}
            guidance={
              <>
                {sleepGuidance
                  ? `For your age, CDC guidance is ${sleepGuidance}. `
                  : "CDC recommendations vary by age; add your age for an age-band reference. "}
                Duration is only one part of sleep; quality, timing, regularity, and daytime symptoms matter too. Garmin’s sleep score is a proprietary summary, not a clinical sleep test or a universal “good” threshold.
              </>
            }
            source={
              <>
                <SourceLink href="https://www.cdc.gov/sleep/about/">CDC age-based sleep recommendations</SourceLink>
                <span className="px-1">·</span>
                <SourceLink href="https://pmc.ncbi.nlm.nih.gov/articles/PMC4442216/">AASM/SRS adult sleep consensus</SourceLink>
              </>
            }
          />
          <MetricRow
            icon={<Footprints size={16} />}
            title="Steps & activity"
            context={recent.steps === null && activityContext === null
              ? null
              : `${recent.steps === null ? "" : `${formatNumber(recent.steps)} steps/day`}${recent.steps !== null && activityContext ? " · " : ""}${activityContext ?? ""}`}
            guidance={<>For adults, CDC recommends at least 150 minutes of moderate-intensity activity weekly (or 75 minutes vigorous, or a mix) plus muscle-strengthening activity on 2 days. Steps alone do not measure intensity, strength work, or all movement; recorded workout minutes here are not assumed to be moderate intensity.</>}
            source={<SourceLink href="https://www.cdc.gov/physical-activity-basics/guidelines/adults.html">CDC adult activity guidelines</SourceLink>}
          />
          <MetricRow
            icon={<Activity size={16} />}
            title="Stress"
            context={recent.stressAvg === null ? null : `Garmin average ${formatNumber(recent.stressAvg)}`}
            guidance={<>This is a device-derived signal, not a direct measure of emotional stress or a clinical stress assessment. Interpret it alongside sleep, activity, and your own experience; a wearable cannot tell you the cause of a change.</>}
            source={<SourceLink href="https://developer.garmin.com/gc-developer-program/personal/swagger-docs/">Garmin Personal API metric definitions</SourceLink>}
          />
          <MetricRow
            icon={<BatteryCharging size={16} />}
            title="Body Battery"
            context={recent.bodyBattery === null ? null : `${formatNumber(recent.bodyBattery)} device-score average`}
            guidance={<>Garmin describes Body Battery as an estimate intended to help manage personal energy resources. It is a proprietary, unitless score—not a clinical measurement or literal energy reserve. Use it as one contextual trend, not permission to ignore symptoms or a substitute for recovery judgment.</>}
            source={<SourceLink href="https://www.garmin.com/en-US/garmin-technology/health-science/body-battery/">Garmin: Body Battery</SourceLink>}
          />
          <MetricRow
            icon={<Scale size={16} />}
            title="Profile & BMI"
            context={bmiContext}
            guidance={
              <>
                {profile.ageYears === null
                  ? "Add your profile to calculate BMI and see its limited screening context. "
                  : profile.ageYears < 20
                    ? "BMI is shown as a calculation only. For people under 20, assessment uses age- and sex-specific percentiles; this guide does not calculate them. "
                    : "For adults 20+, CDC categories use BMI cutoffs (<18.5, 18.5–<25, 25–<30, and ≥30). These are screening ranges, not a diagnosis or a personal longevity target. "}
                BMI does not distinguish fat, muscle, and bone or show fat distribution. Height and weight alone cannot define health; for older adults, muscle mass, function, medical history, and clinical context matter.
              </>
            }
            source={
              <>
                <SourceLink href="https://www.cdc.gov/bmi/about/index.html">CDC: what BMI can and cannot tell you</SourceLink>
                <span className="px-1">·</span>
                <SourceLink href="https://www.cdc.gov/bmi/adult-calculator/bmi-categories.html">CDC adult categories</SourceLink>
              </>
            }
          />
          <MetricRow
            icon={<HeartPulse size={16} />}
            title="Pulse oximetry"
            context={recent.spo2Avg === null ? null : `${formatNumber(recent.spo2Avg, 1)}% average`}
            guidance={<>A wrist SpO₂ estimate is not a diagnostic test. Consumer sensors can be affected by fit, circulation, skin temperature, movement, and other factors; altitude and health conditions also affect readings. Do not use a single wearable value to make treatment decisions.</>}
            source={<SourceLink href="https://www.fda.gov/medical-devices/products-and-medical-procedures/pulse-oximeters">FDA: pulse oximeter limitations</SourceLink>}
          />
        </div>
      </section>

      <section className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(260px,0.8fr)]">
        <div className="rounded-xl border border-line bg-white p-5 shadow-card sm:p-6">
          <div className="flex items-start gap-3">
            <Sparkles className="mt-0.5 shrink-0 text-teal" size={18} aria-hidden="true" />
            <div className="max-w-prose">
              <h2 className="text-base font-semibold">A longevity-clinician perspective</h2>
              <p className="mt-2 text-sm leading-6 text-muted">
                In <em>Outlive</em>, physician Peter Attia presents exercise as a major lever in a proactive, individualized approach to healthspan, alongside other dimensions of health. That is a clinical framework—not a public-health cutoff, proof that a particular wearable score extends life, or a personalized exercise prescription. The guideline above is the consensus reference; this perspective helps explain why sustained activity and physical capacity matter over time.
              </p>
              <p className="mt-3 text-xs leading-5">
                <SourceLink href="https://peterattiamd.com/outlive/">Peter Attia, MD — Outlive: The Science & Art of Longevity</SourceLink>
              </p>
            </div>
          </div>
        </div>
        <aside className="rounded-xl border border-line bg-canvas p-5 sm:p-6">
          <h2 className="text-base font-semibold">A note on targets</h2>
          <p className="mt-2 text-sm leading-6 text-muted">
            A precise healthy range depends on clinical history, medications, symptoms, measurement method, and more than the profile details entered here. Discuss persistent concerns or major changes with a qualified clinician.
          </p>
        </aside>
      </section>
      <p className="max-w-prose text-xs leading-5 text-muted">
        Educational context only—not medical advice, diagnosis, or treatment. Profile and wearable values are displayed only within your signed-in account. {recent.daysAvailable > 0 ? `Recent averages use ${recent.daysAvailable} available daily records.` : ""}
      </p>
    </div>
  );
}
