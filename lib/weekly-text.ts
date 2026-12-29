import type { GuidanceProfile } from "@/lib/profile";
import { TRAINING_WEEKS, type WeeklySummary } from "@/lib/weekly";

export const hours = (minutes: number) => {
  const total = Math.round(minutes);
  return total < 60 ? `${total} min` : `${Math.floor(total / 60)}h ${String(total % 60).padStart(2, "0")}m`;
};
export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export function trainingText({ training }: WeeklySummary) {
  if (!training.sessions) {
    return training.usualMinutes !== null && training.usualMinutes >= 1
      ? `No workouts were recorded. Your average over the ${TRAINING_WEEKS} weeks before was ${hours(training.usualMinutes)} a week.`
      : "No workouts were recorded.";
  }
  const base = `${plural(training.sessions, "workout")}, ${hours(training.minutes)} in total.`;
  if (training.usualMinutes === null) return `${base} There are too few earlier weeks to compare with.`;
  const comparison = training.change === "more" ? "clearly more than" : training.change === "less" ? "clearly less than" : "similar to";
  return `${base} That is ${comparison} your average of ${hours(training.usualMinutes)} a week over the ${TRAINING_WEEKS} weeks before.`;
}

/** One paragraph chosen by the person's goal. */
export function goalText(summary: WeeklySummary, profile: GuidanceProfile & { ageYears: number | null }) {
  const { training, shortNights, outlook } = summary;
  if (profile.goal === "endurance") {
    const longest = training.longest ? `Your longest session was ${hours(training.longest.minutes)} (${training.longest.type}). ` : "";
    if (training.change === "more" && outlook === "below") return `${longest}Training was up while recovery signals were down. That doesn't prove one caused the other, but a few easier days is a reasonable choice.`;
    if (training.change === "more") return `${longest}Training was up and your recovery signals don't clearly argue against it. See whether that still holds next week.`;
    if (training.change === "less") return `${longest}This was a lighter week than usual. If that wasn't planned, build back up gradually.`;
    if (training.change === null) return `${longest}There are too few earlier weeks to say whether this was more or less than usual.`;
    return `${longest}Training was close to your usual, so nothing here points to a change.`;
  }
  if (profile.goal === "strength") {
    return `Strength work was recorded on ${plural(training.strengthDays, "day")}. CDC recommends muscle-strengthening on 2 or more days a week. Only workouts whose Garmin type mentions strength, weights or resistance are counted.`;
  }
  if (profile.goal === "sleep") {
    if (profile.ageYears === null) return "Add your age in the Metric guide to compare your nights with the recommendation for your age.";
    if (!shortNights) return "No nights were recorded this week, so there is nothing to compare with the recommendation for your age.";
    return shortNights.nights === 0
      ? `Every recorded night reached ${hours(shortNights.minimumMinutes)}, the minimum recommended for your age.`
      : `${shortNights.nights} of ${plural(shortNights.of, "recorded night")} were shorter than ${hours(shortNights.minimumMinutes)}, the minimum recommended for your age.`;
  }
  if (profile.goal === "health") {
    return profile.ageYears !== null && profile.ageYears < 18
      ? "CDC recommends 60 minutes or more of moderate-to-vigorous activity every day at your age. Recorded workouts are only part of that."
      : `You recorded ${hours(training.minutes)} of workouts. CDC recommends at least 150 minutes of moderate activity a week, or 75 minutes of vigorous activity, plus strength work on 2 days. Recorded time doesn't show intensity, and brisk walking counts even if you didn't record it.`;
  }
  return null;
}
