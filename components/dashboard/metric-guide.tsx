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
  title,
  what,
  evidence,
  forYou,
  source,
  children,
}: {
  id: string;
  icon: React.ReactNode;
  title: string;
  what: React.ReactNode;
  evidence: React.ReactNode;
  /** Guidance that depends on the profile. */
  forYou?: React.ReactNode;
  source: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <article id={id} className="grid scroll-mt-20 gap-4 py-6 target:bg-primary-soft/40 lg:grid-cols-[minmax(0,1.5fr)_minmax(250px,1fr)] lg:gap-8">
      <div className="max-w-prose text-sm leading-6 text-muted">
        <h3 className="flex items-start gap-2 text-sm font-semibold text-ink">
          <span className="mt-0.5 shrink-0 text-primary" aria-hidden="true">{icon}</span>
          {title}
        </h3>
        <p className="mt-2">{what}</p>
        <p className="mt-2"><span className="font-medium text-ink">What the evidence supports: </span>{evidence}</p>
        {forYou && <p className="mt-2 border-l-2 border-primary-border pl-3 text-ink">{forYou}</p>}
        <div className="mt-2 text-xs leading-5">{source}</div>
      </div>
      <div className="space-y-2">{children}</div>
    </article>
  );
}

export function MetricGuide({
  profile,
  timeZone,
  timeZones,
  today,
  signals,
}: {
  profile: UserProfileInput & GuidanceProfile;
  timeZone: string;
  timeZones: string[];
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
      <header className="max-w-3xl">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Metric guide</h1>
        <p className="mt-2 text-sm leading-6 text-muted">
          What each reading is, how yours compares with your own usual, and what the evidence supports.
        </p>
      </header>

      <ProfileEditor profile={profile} timeZone={timeZone} timeZones={timeZones} />

      <section id="reading-together" className="scroll-mt-20 rounded-card border border-primary-border bg-primary-soft px-4 py-4 sm:px-5">
        <div className="flex items-start gap-3">
          <Sparkles className="mt-0.5 shrink-0 text-primary" size={18} aria-hidden="true" />
          <div className="max-w-3xl">
            <h2 className="text-sm font-semibold">How to read these signals together</h2>
            <p className="mt-1 text-sm leading-6 text-ink">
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

      <section className="rounded-card border border-line bg-surface px-4 shadow-card sm:px-6">
        <div className="border-b border-line py-5">
          <h2 className="text-lg font-semibold">Your signals, in context</h2>
          <p className="mt-1 text-sm leading-6 text-muted">
            Your usual range covers most of the 60 days before the past week. A week counts as higher or lower only when its average is further from the middle than ordinary variation explains. Missing days are never treated as zero.
          </p>
        </div>
        <div className="divide-y divide-line">
          <MetricRow
            id="hrv"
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
            icon={<Moon size={16} />}
            title="Sleep duration and score"
            what="Time asleep is estimated from movement and heart rate. The sleep score is Garmin’s own summary of duration, stages and stress, not a clinical test."
            evidence={sleepGuidance
              ? `For your age, CDC guidance is ${sleepGuidance}. Quality, timing, regularity and how you feel in the day matter too. No score marks the line between good and bad sleep.`
              : "CDC recommendations vary by age, and most adults need 7 hours or more. Quality, timing, regularity and how you feel in the day matter too. No score marks the line between good and bad sleep."}
            forYou={!sleepGuidance && "Add your age above to see the recommendation for your age group."}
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
            <div className="rounded-control bg-canvas px-3 py-3 text-ink">
              <div className="text-lg font-semibold tabular-nums">{bmi === null ? "Not calculated" : bmi.toFixed(1)}</div>
              <p className="mt-1 text-xs leading-5 text-muted">
                {bmi === null
                  ? "Add your height and weight above."
                  : bmiCategory ?? (profile.ageYears === null ? "Add your age to see the adult range." : "Adult ranges do not apply.")}
              </p>
            </div>
          </MetricRow>
        </div>
      </section>

      <section className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(260px,0.8fr)]">
        <div className="panel p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <Sparkles className="mt-0.5 shrink-0 text-primary" size={18} aria-hidden="true" />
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
        <aside className="rounded-card border border-line bg-canvas p-5 sm:p-6">
          <h2 className="text-base font-semibold">A note on targets</h2>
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
