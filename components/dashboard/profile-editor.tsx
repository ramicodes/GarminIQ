"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  calculateBmi,
  getAdultBmiCategory,
  PROFILE_CHOICES,
  type ChoiceField,
  type GuidanceProfile,
  type ProfileField,
  type UserProfileInput,
} from "@/lib/profile";
import { APP_NAME } from "@/lib/site";

type ProfileDraft = Record<ProfileField, string>;
type FieldErrors = Partial<Record<ProfileField, string>>;

function toDraft(profile: UserProfileInput & GuidanceProfile, timeZone: string): ProfileDraft {
  return {
    ageYears: profile.ageYears?.toString() ?? "",
    heightCm: profile.heightCm?.toString() ?? "",
    weightKg: profile.weightKg?.toString() ?? "",
    sex: profile.sex ?? "",
    trainingBackground: profile.trainingBackground ?? "",
    goal: profile.goal ?? "",
    timeZone,
  };
}

export function ProfileEditor({
  profile,
  timeZone,
  timeZones,
}: {
  profile: UserProfileInput & GuidanceProfile;
  timeZone: string;
  timeZones: string[];
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<ProfileDraft>(() => toDraft(profile, timeZone));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [requestError, setRequestError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  const bmi = useMemo(() => {
    const heightCm = draft.heightCm ? Number(draft.heightCm) : null;
    const weightKg = draft.weightKg ? Number(draft.weightKg) : null;
    return calculateBmi(
      heightCm !== null && Number.isFinite(heightCm) ? heightCm : null,
      weightKg !== null && Number.isFinite(weightKg) ? weightKg : null,
    );
  }, [draft.heightCm, draft.weightKg]);
  const ageYears = draft.ageYears ? Number(draft.ageYears) : null;
  const bmiCategory = bmi === null ? null : getAdultBmiCategory(bmi, ageYears);

  function updateField(field: ProfileField, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setMessage("");
    setRequestError("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setErrors({});
    setRequestError("");
    setMessage("");
    try {
      const response = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const result = await response.json() as {
        saved?: boolean;
        error?: string;
        errors?: FieldErrors;
      };
      if (!response.ok) {
        if (result.errors) setErrors(result.errors);
        else setRequestError(result.error ?? "Profile could not be saved.");
        return;
      }

      setMessage("Profile saved. Your metric context has been updated.");
      router.refresh();
    } catch {
      setRequestError(`Could not reach ${APP_NAME}. Check your connection and try again.`);
    } finally {
      setPending(false);
    }
  }

  const inputClass = "mt-1 h-10 w-full rounded-control border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

  return (
    <section id="profile" className="mb-5 scroll-mt-24 panel p-5 sm:p-8">
      <h2 className="text-xl font-semibold tracking-tight">Your profile</h2>
      <p className="mt-1 text-sm leading-5 text-muted">
        Add optional profile details. They stay with your {APP_NAME} account and are not read from Garmin.
      </p>
      <form className="mt-4" onSubmit={save} noValidate>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-sm font-medium">
            Age
            <span className="mt-1 block text-xs font-normal text-muted">years</span>
            <input
              className={inputClass}
              type="number"
              name="ageYears"
              min={13}
              max={120}
              step={1}
              inputMode="numeric"
              value={draft.ageYears}
              onChange={(event) => updateField("ageYears", event.target.value)}
              aria-invalid={Boolean(errors.ageYears)}
              aria-describedby={errors.ageYears ? "ageYears-error" : undefined}
            />
            {errors.ageYears && <span id="ageYears-error" className="mt-1 block text-xs text-danger">{errors.ageYears}</span>}
          </label>
          <label className="block text-sm font-medium">
            Height
            <span className="mt-1 block text-xs font-normal text-muted">centimeters</span>
            <input
              className={inputClass}
              type="number"
              name="heightCm"
              min={80}
              max={250}
              step="0.1"
              inputMode="decimal"
              value={draft.heightCm}
              onChange={(event) => updateField("heightCm", event.target.value)}
              aria-invalid={Boolean(errors.heightCm)}
              aria-describedby={errors.heightCm ? "heightCm-error" : undefined}
            />
            {errors.heightCm && <span id="heightCm-error" className="mt-1 block text-xs text-danger">{errors.heightCm}</span>}
          </label>
          <label className="block text-sm font-medium">
            Weight
            <span className="mt-1 block text-xs font-normal text-muted">kilograms</span>
            <input
              className={inputClass}
              type="number"
              name="weightKg"
              min={20}
              max={500}
              step="0.1"
              inputMode="decimal"
              value={draft.weightKg}
              onChange={(event) => updateField("weightKg", event.target.value)}
              aria-invalid={Boolean(errors.weightKg)}
              aria-describedby={errors.weightKg ? "weightKg-error" : undefined}
            />
            {errors.weightKg && <span id="weightKg-error" className="mt-1 block text-xs text-danger">{errors.weightKg}</span>}
          </label>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <ChoiceSelect field="sex" label="Sex" hint="changes the notes on heart rate and HRV" value={draft.sex} error={errors.sex} onChange={updateField} className={inputClass} />
          <ChoiceSelect field="trainingBackground" label="Training background" hint="changes the heart rate reference and activity advice" value={draft.trainingBackground} error={errors.trainingBackground} onChange={updateField} className={inputClass} />
          <ChoiceSelect field="goal" label="Main goal" hint="decides what your weekly summary focuses on" value={draft.goal} error={errors.goal} onChange={updateField} className={inputClass} />
        </div>
        <label className="mt-3 block text-sm font-medium sm:max-w-sm">
          Time zone
          <span className="mt-1 block text-xs font-normal text-muted">decides which day your workouts and readings belong to</span>
          <select
            className={inputClass}
            name="timeZone"
            value={draft.timeZone}
            onChange={(event) => updateField("timeZone", event.target.value)}
            aria-invalid={Boolean(errors.timeZone)}
            aria-describedby={errors.timeZone ? "timeZone-error" : undefined}
          >
            {timeZones.map((zone) => <option key={zone} value={zone}>{zone.replaceAll("_", " ")}</option>)}
          </select>
          {errors.timeZone && <span id="timeZone-error" className="mt-1 block text-xs text-danger">{errors.timeZone}</span>}
        </label>
        {bmi !== null && (
          <p className="mt-4 rounded-control bg-canvas/60 px-4 py-3 text-sm" aria-live="polite">
            <span className="font-semibold">Calculated BMI: {bmi.toFixed(1)}</span>
            <span className="ml-2 text-muted">
              {bmiCategory ?? "BMI categories for people under 20 require age- and sex-specific percentiles."}
            </span>
          </p>
        )}
        {message && <p className="mt-3 text-sm text-primary" role="status">{message}</p>}
        {requestError && <p className="mt-3 text-sm text-danger" role="alert">{requestError}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending} aria-busy={pending}>
            {pending ? "Saving…" : "Save profile"}
          </Button>
          <span className="text-xs text-muted">BMI is calculated from height and weight; it is not stored separately.</span>
        </div>
      </form>
    </section>
  );
}

function ChoiceSelect({
  field,
  label,
  hint,
  value,
  error,
  onChange,
  className,
}: {
  field: ChoiceField;
  label: string;
  hint: string;
  value: string;
  error?: string;
  onChange: (field: ProfileField, value: string) => void;
  className: string;
}) {
  return (
    <label className="flex flex-col text-sm font-medium">
      {label}
      <span className="mb-auto mt-1 block text-xs font-normal text-muted">{hint}</span>
      <select
        className={className}
        name={field}
        value={value}
        onChange={(event) => onChange(field, event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${field}-error` : undefined}
      >
        <option value="">Not set</option>
        {Object.entries(PROFILE_CHOICES[field]).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
      {error && <span id={`${field}-error`} className="mt-1 block text-xs text-danger">{error}</span>}
    </label>
  );
}
