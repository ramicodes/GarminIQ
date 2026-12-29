import {
  Activity,
  ArrowUpRight,
  BatteryCharging,
  Footprints,
  HeartPulse,
  Moon,
  Scale,
  Waves,
} from "lucide-react";
import { SetMood, type Mood } from "@/components/visual/backdrop";
import { SIGNAL_TEXT } from "@/components/visual/range-bar";
import Link from "next/link";
import { SignalPanel } from "@/components/dashboard/signal-panel";
import { type GuideKey, type SignalContext } from "@/lib/guide";
import {
  calculateBmi,
  getAdultBmiCategory,
  getSleepRecommendation,
  type GuidanceProfile,
  type UserProfileInput,
} from "@/lib/profile";

function SourceLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 font-medium text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
    >
      {children}<ArrowUpRight size={12} aria-hidden="true" />
    </a>
  );
}

function MetricRow({
  id,
  icon,
  color,
  title,
  what,
  evidence,
  forYou,
  source,
  children,
}: {
  id: string;
  icon: React.ReactNode;
  /** The colour this signal has on every page. */
  color?: Mood;
  title: string;
  what: React.ReactNode;
  evidence: React.ReactNode;
  /** Guidance that depends on the profile. */
  forYou?: React.ReactNode;
  source: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <article id={id} className="panel grid scroll-mt-32 gap-6 p-5 target:!border-ink sm:p-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,1fr)] lg:gap-12">
      <div className="max-w-prose text-sm leading-6 text-muted">
        <h3 className="flex items-center gap-3 text-2xl font-semibold tracking-tight text-ink">
          <span className={`relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-2xl ${color ? SIGNAL_TEXT[color] : "text-primary"}`} aria-hidden="true"><span className="absolute inset-0 bg-current opacity-15" />{icon}</span>
          {title}
        </h3>
        <p className="mt-4 text-[17px] leading-7 text-ink">{what}</p>
        <p className="mt-3"><span className="font-medium text-ink">What the evidence supports: </span>{evidence}</p>
        {forYou && <p className="mt-4 rounded-2xl bg-primary-soft px-4 py-3 text-ink">{forYou}</p>}
        <div className="mt-4 text-xs leading-6">{source}</div>
      </div>
      <div className="space-y-2">{children}</div>
    </article>
  );
}

const SECTIONS = [
  ["reading-together", "Reading them together"], ["hrv", "HRV"], ["resting-heart-rate", "Resting heart rate"], ["sleep", "Sleep"], ["activity", "Steps"],
  ["stress", "Stress"], ["body-battery", "Body Battery"], ["blood-oxygen", "Blood oxygen"], ["bmi", "BMI"],
] as const;

export function MetricGuide({
  profile,
  today,
  signals,
}: {
  profile: UserProfileInput & GuidanceProfile;
  today: string;
  signals: Record<GuideKey, SignalContext>;
}) {
  const bmi = calculateBmi(profile.heightCm, profile.weightKg);
  const bmiCategory = bmi === null ? null : getAdultBmiCategory(bmi, profile.ageYears);
  const sleepGuidance = getSleepRecommendation(profile.ageYears);
  const hasReadings = Object.values(signals).some((signal) => signal.latest);
  const panel = (key: GuideKey, titled = false) => <SignalPanel signal={signals[key]} today={today} titled={titled} />;
  const separator = <span className="px-1">·</span>;
  const cycleNote = profile.sex === "female"
    ? "If you have a natural menstrual cycle, resting heart rate tends to be lowest and HRV highest around day 5, and the reverse in the last days before a period. Compare the same part of two cycles before reading much into a change."
    : null;
  const cycleSource = profile.sex === "female"
    ? <>{separator}<SourceLink href="https://doaj.org/article/6e2ddca177cc46a3ac35032ef65987d8">npj Digital Medicine 2024: heart signals across the menstrual cycle</SourceLink></>
    : null;

  return (
    <div className="space-y-6">
      <SetMood mood="heart" />
      <header className="max-w-3xl">
        <h1 className="text-[clamp(2.25rem,5vw,4rem)] font-semibold leading-[1.02] tracking-[-0.04em]">What your numbers mean.</h1>
        <p className="mt-4 text-[17px] leading-7 text-muted">
          What each reading is, how yours compares with your own usual, and what the evidence supports. The notes adapt to <Link href="/dashboard/settings#profile" className="font-medium text-primary underline underline-offset-2">your profile in Settings</Link>.
        </p>
      </header>

      <nav aria-label="Guide sections" className="sticky top-[72px] z-20 -mx-4 flex gap-2 overflow-x-auto px-4 py-3 sm:mx-0 sm:px-0">
        {SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`} className="shrink-0 rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium text-muted transition-colors hover:border-ink hover:text-ink">{label}</a>)}
      </nav>

      <section id="reading-together" className="panel scroll-mt-32 p-5 target:!border-ink sm:p-8">
        <div className="flex items-start gap-3">
          
          <div className="max-w-3xl">
            <h2 className="text-2xl font-semibold tracking-tight">How to read these signals together</h2>
            <p className="mt-3 text-[17px] leading-7 text-ink">
              One reading on its own says little. A change means more when it lasts about a week, or when HRV, resting heart rate and sleep all move in the unfavourable direction together. Common causes include hard training, short sleep, alcohol, stress, travel and illness, and a loose watch can look the same. None of these readings can diagnose anything, establish biological age or predict lifespan.
            </p>
            {!hasReadings && (
              <p className="mt-2 text-sm leading-5 text-ink">
                There are no readings from the past week yet, so the explanations below are general. Sync Garmin to see your own values beside them.
              </p>
            )}
          </div>
        </div>
      </section>

      <section>
        <div className="max-w-3xl pb-5 pt-4">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Your signals, in context</h2>
          <p className="mt-1 text-sm leading-6 text-muted">
            Your usual range covers most of the 60 days before the past week. A week counts as higher or lower only when its average is further from the middle than ordinary variation explains. Missing days are never treated as zero.
          </p>
        </div>
        <div className="space-y-4 sm:space-y-5">
          <MetricRow
            id="hrv"
            color="heart"
            icon={<Waves size={16} />}
            title="Heart-rate variability"
            what="HRV is the variation in time between heartbeats, measured while you sleep. More variation usually goes with being rested."
            evidence="There is no healthy number that applies to everyone, so only your own range is useful. Sleep, illness, training, stress, alcohol and measurement differences all move it, and one low night is not a warning sign. A 2021 review of planning endurance training around HRV found no clear gain in performance over a fixed plan."
            forYou={cycleNote}
            source={
              <>
                <SourceLink href="https://pmc.ncbi.nlm.nih.gov/articles/PMC8507742/">2021 review of HRV-guided training</SourceLink>
                {cycleSource}
              </>
            }
          >
            {panel("hrvMs")}
          </MetricRow>
          <MetricRow
            id="resting-heart-rate"
            color="heart"
            icon={<HeartPulse size={16} />}
            title="Resting heart rate"
            what="How often your heart beats per minute at rest. A rise above your usual that lasts several days can follow hard training, poor sleep, alcohol or illness."
            evidence={profile.trainingBackground === "trained"
              ? "MedlinePlus lists 40 to 60 bpm for well-trained athletes at rest, and 60 to 100 bpm for most adults. Average rates differ widely between healthy people, so a lasting change from your own usual matters more than the number."
              : "MedlinePlus lists 60 to 100 bpm for most adults at rest, and 40 to 60 bpm for well-trained athletes. Average rates differ widely between healthy people, so a lasting change from your own usual matters more than the number."}
            forYou={profile.trainingBackground === "trained"
              ? "You describe yourself as well trained, so a rate below 60 is common. If it comes with dizziness, fainting or unusual tiredness, talk to a clinician."
              : profile.trainingBackground === "starting"
                ? "Regular aerobic training often lowers resting heart rate over months, so your usual range may drift down. That is expected."
                : cycleNote && "The menstrual cycle note under HRV applies here too."}
            source={
              <>
                <SourceLink href="https://medlineplus.gov/ency/article/003399.htm">MedlinePlus: Pulse</SourceLink>
                {separator}
                <SourceLink href="https://pmc.ncbi.nlm.nih.gov/articles/PMC7001906/">Resting heart rate in 92,457 adults</SourceLink>
              </>
            }
          >
            {panel("restingHeartRateBpm")}
          </MetricRow>
          <MetricRow
            id="sleep"
            color="sleep"
            icon={<Moon size={16} />}
            title="Sleep duration and score"
            what="Time asleep is estimated from movement and heart rate. The sleep score is Garmin’s own summary of duration, stages and stress, not a clinical test."
            evidence={sleepGuidance
              ? `For your age, CDC guidance is ${sleepGuidance}. Quality, timing, regularity and how you feel in the day matter too. No score marks the line between good and bad sleep.`
              : "CDC recommendations vary by age, and most adults need 7 hours or more. Quality, timing, regularity and how you feel in the day matter too. No score marks the line between good and bad sleep."}
            forYou={!sleepGuidance && <>Add your age in <Link href="/dashboard/settings#profile" className="font-medium underline underline-offset-2">Settings</Link> to see the recommendation for your age group.</>}
            source={
              <>
                <SourceLink href="https://www.cdc.gov/sleep/about/">CDC age-based sleep recommendations</SourceLink>
                {separator}
                <SourceLink href="https://pmc.ncbi.nlm.nih.gov/articles/PMC4442216/">AASM/SRS adult sleep consensus</SourceLink>
              </>
            }
          >
            {panel("sleepDurationMin", true)}
            {panel("sleepScore", true)}
          </MetricRow>
          <MetricRow
            id="activity"
            color="move"
            icon={<Footprints size={16} />}
            title="Steps and activity"
            what="Steps count walking and running. They miss cycling, swimming and strength work, and say nothing about effort."
            evidence={profile.ageYears !== null && profile.ageYears < 18
              ? "For ages 6 to 17, CDC recommends 60 minutes or more of moderate-to-vigorous activity every day."
              : `CDC recommends that adults get at least 150 minutes of moderate activity a week, or 75 minutes of vigorous activity, or a mix, plus muscle-strengthening on 2 or more days.${profile.ageYears !== null && profile.ageYears >= 65 ? " From age 65, add activities that improve balance." : ""}`}
            forYou={profile.trainingBackground === "starting"
              ? "You are new to regular training. Some activity is better than none, and building up gradually is a sound way to reach the guideline."
              : profile.trainingBackground === "trained"
                ? "You probably pass the general guideline already, so compare your training with your own recent weeks instead."
                : null}
            source={
              <>
                <SourceLink href="https://www.cdc.gov/physical-activity-basics/guidelines/index.html">CDC activity recommendations by age</SourceLink>
                {separator}
                <a href="/dashboard/weekly" className="font-medium text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary">Your training last week</a>
              </>
            }
          >
            {panel("steps")}
          </MetricRow>
          <MetricRow
            id="stress"
            color="ready"
            icon={<Activity size={16} />}
            title="Stress"
            what="Garmin estimates stress from heart-rate variation through the day, on a scale of 0 to 100."
            evidence="It reflects physical load as much as mood: exercise, caffeine, illness and a busy day can look alike. It is not a clinical stress assessment and cannot tell you the cause of a change."
            source={<SourceLink href="https://developer.garmin.com/gc-developer-program/personal/swagger-docs/">Garmin Personal API metric definitions</SourceLink>}
          >
            {panel("stressAvg")}
          </MetricRow>
          <MetricRow
            id="body-battery"
            color="ready"
            icon={<BatteryCharging size={16} />}
            title="Body Battery"
            what="Garmin’s own 0 to 100 estimate of your energy, built from HRV, stress, sleep and activity."
            evidence="It combines signals you can already see here, so it adds convenience rather than separate evidence. Garmin sends its value at the time of the sync, so one day cannot be fairly compared with another, and no usual range is shown."
            source={<SourceLink href="https://www.garmin.com/en-US/garmin-technology/health-science/body-battery/">Garmin: Body Battery</SourceLink>}
          >
            {panel("bodyBattery")}
          </MetricRow>
          <MetricRow
            id="blood-oxygen"
            color="heart"
            icon={<HeartPulse size={16} />}
            title="Pulse oximetry"
            what="An estimate from the wrist of how much oxygen your blood carries."
            evidence="It is not a diagnostic test. Fit, circulation, skin temperature, movement, skin tone and altitude all affect it. Do not use a wearable value to make treatment decisions."
            source={<SourceLink href="https://www.fda.gov/medical-devices/products-and-medical-procedures/pulse-oximeters">FDA: pulse oximeter limitations</SourceLink>}
          >
            {panel("spo2Avg")}
          </MetricRow>
          <MetricRow
            id="bmi"
            icon={<Scale size={16} />}
            title="Profile and BMI"
            what="BMI is weight divided by height squared. It does not separate fat from muscle and bone, or show where fat is carried."
            evidence={profile.ageYears !== null && profile.ageYears < 20
              ? "Under age 20, BMI is judged with percentiles for age and sex, which this guide does not calculate."
              : "For adults 20 and older, CDC uses ranges of below 18.5, 18.5 to under 25, 25 to under 30, and 30 or more. These are screening ranges, not a diagnosis or a personal target."}
            forYou={profile.goal === "strength" || profile.trainingBackground === "trained"
              ? "Muscle raises BMI, so it can overstate body fat in people who train hard."
              : null}
            source={
              <>
                <SourceLink href="https://www.cdc.gov/bmi/about/index.html">CDC: what BMI can and cannot tell you</SourceLink>
                {separator}
                <SourceLink href="https://www.cdc.gov/bmi/adult-calculator/bmi-categories.html">CDC adult categories</SourceLink>
              </>
            }
          >
            <div className="rounded-2xl bg-canvas/60 px-5 py-4 text-ink">
              <div className="text-3xl font-semibold tabular-nums tracking-tight">{bmi === null ? "Not calculated" : bmi.toFixed(1)}</div>
              <p className="mt-1 text-xs leading-5 text-muted">
                {bmi === null
                  ? "Add your height and weight in Settings."
                  : bmiCategory ?? (profile.ageYears === null ? "Add your age to see the adult range." : "Adult ranges do not apply.")}
              </p>
            </div>
          </MetricRow>
        </div>
      </section>

      <section className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(260px,0.8fr)]">
        <div className="panel p-5 sm:p-8">
          <div className="flex items-start gap-3">
            
            <div className="max-w-prose">
              <h2 className="text-xl font-semibold tracking-tight">A longevity-clinician perspective</h2>
              <p className="mt-2 text-sm leading-6 text-muted">
                In <em>Outlive</em>, physician Peter Attia presents exercise as a major lever in a proactive, individualized approach to healthspan, alongside other dimensions of health. That is a clinical framework—not a public-health cutoff, proof that a particular wearable score extends life, or a personalized exercise prescription. The guideline above is the consensus reference; this perspective helps explain why sustained activity and physical capacity matter over time.
              </p>
              <p className="mt-3 text-xs leading-5">
                <SourceLink href="https://peterattiamd.com/outlive/">Peter Attia, MD — Outlive: The Science & Art of Longevity</SourceLink>
              </p>
            </div>
          </div>
        </div>
        <aside className="panel p-5 sm:p-8">
          <h2 className="text-xl font-semibold tracking-tight">A note on targets</h2>
          <p className="mt-2 text-sm leading-6 text-muted">
            A precise healthy range depends on clinical history, medications, symptoms, measurement method, and more than the profile details entered here. Discuss persistent concerns or major changes with a qualified clinician.
          </p>
        </aside>
      </section>
      <p className="max-w-prose text-xs leading-5 text-muted">
        Educational context only, not medical advice, diagnosis or treatment. Profile and wearable values are shown only within your signed-in account.
      </p>
    </div>
  );
}
