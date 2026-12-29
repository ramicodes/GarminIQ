import { isValidTimeZone } from "@/lib/dates";

export interface UserProfileInput {
  ageYears: number | null;
  heightCm: number | null;
  weightKg: number | null;
}

/** Each option is offered only because it changes something the guide or weekly summary says. */
export const PROFILE_CHOICES = {
  sex: { female: "Female", male: "Male" },
  trainingBackground: {
    starting: "New to regular training",
    regular: "Train most weeks",
    trained: "Well trained, several years of regular training",
  },
  goal: {
    health: "General health",
    endurance: "Endurance",
    strength: "Strength",
    sleep: "Better sleep and recovery",
  },
} as const;
export type ChoiceField = keyof typeof PROFILE_CHOICES;
export type Sex = keyof (typeof PROFILE_CHOICES)["sex"];
export type TrainingBackground = keyof (typeof PROFILE_CHOICES)["trainingBackground"];
export type Goal = keyof (typeof PROFILE_CHOICES)["goal"];

export interface GuidanceProfile {
  sex: Sex | null;
  trainingBackground: TrainingBackground | null;
  goal: Goal | null;
}

/** A stored or submitted choice, or null when it is blank or no longer offered. */
export function readChoice<Field extends ChoiceField>(field: Field, value: unknown): GuidanceProfile[Field] {
  return typeof value === "string" && Object.hasOwn(PROFILE_CHOICES[field], value) ? value as GuidanceProfile[Field] : null;
}

export function readGuidanceProfile(user: Record<ChoiceField, string | null> | null): GuidanceProfile {
  return {
    sex: readChoice("sex", user?.sex),
    trainingBackground: readChoice("trainingBackground", user?.trainingBackground),
    goal: readChoice("goal", user?.goal),
  };
}

export type ProfileField = keyof UserProfileInput | ChoiceField | "timeZone";
export type ProfileValidationErrors = Partial<Record<ProfileField, string>>;

export type ProfileValidationResult =
  | { ok: true; value: UserProfileInput & Partial<GuidanceProfile> & { timeZone?: string } }
  | { ok: false; errors: ProfileValidationErrors };

function optionalNumber(value: unknown): number | null | undefined {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "number" && typeof value !== "string") return undefined;
  if (typeof value === "string" && !value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function validateProfileInput(input: unknown): ProfileValidationResult {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, errors: { ageYears: "Enter a valid profile." } };
  }

  const fields = input as Record<string, unknown>;
  const ageYears = optionalNumber(fields.ageYears);
  const heightCm = optionalNumber(fields.heightCm);
  const weightKg = optionalNumber(fields.weightKg);
  const errors: ProfileValidationErrors = {};

  if (ageYears === undefined || (ageYears !== null && (!Number.isInteger(ageYears) || ageYears < 13 || ageYears > 120))) {
    errors.ageYears = "Enter an age from 13 to 120, or leave it blank.";
  }
  if (heightCm === undefined || (heightCm !== null && (heightCm < 80 || heightCm > 250))) {
    errors.heightCm = "Enter a height from 80 to 250 cm, or leave it blank.";
  }
  if (weightKg === undefined || (weightKg !== null && (weightKg < 20 || weightKg > 500))) {
    errors.weightKg = "Enter a weight from 20 to 500 kg, or leave it blank.";
  }

  // An omitted time zone leaves the saved one unchanged.
  const timeZone = fields.timeZone;
  if (timeZone !== undefined && !isValidTimeZone(timeZone)) {
    errors.timeZone = "Choose a valid time zone.";
  }

  // As with the time zone, an omitted choice is left unchanged. A blank one is cleared.
  const choices: Partial<GuidanceProfile> = {};
  for (const field of Object.keys(PROFILE_CHOICES) as ChoiceField[]) {
    const value = fields[field];
    if (value === undefined) continue;
    const choice = readChoice(field, value);
    if (choice === null && value !== null && value !== "") errors[field] = "Choose one of the options, or leave it blank.";
    else Object.assign(choices, { [field]: choice });
  }

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      ageYears: ageYears as number | null,
      heightCm: heightCm as number | null,
      weightKg: weightKg as number | null,
      ...choices,
      ...(timeZone === undefined ? {} : { timeZone: timeZone as string }),
    },
  };
}

export function calculateBmi(heightCm: number | null, weightKg: number | null): number | null {
  if (heightCm === null || weightKg === null || heightCm <= 0 || weightKg <= 0) return null;
  return weightKg / ((heightCm / 100) ** 2);
}

export function getAdultBmiCategory(bmi: number, ageYears: number | null) {
  if (ageYears === null || ageYears < 20) return null;
  if (bmi < 18.5) return "Below the adult reference range";
  if (bmi < 25) return "Within the adult reference range";
  if (bmi < 30) return "Above the adult reference range";
  return "At or above the adult obesity screening threshold";
}

export function getSleepRecommendation(ageYears: number | null): string | null {
  if (ageYears === null || ageYears < 13) return null;
  if (ageYears <= 17) return "8–10 hours for ages 13–17";
  if (ageYears <= 60) return "7 or more hours for ages 18–60";
  if (ageYears <= 64) return "7–9 hours for ages 61–64";
  return "7–8 hours for ages 65 and older";
}

/** Shortest night within the public guidance for an age, in minutes. */
export function minimumSleepMinutes(ageYears: number | null): number | null {
  if (ageYears === null || ageYears < 13) return null;
  return ageYears <= 17 ? 480 : 420;
}
