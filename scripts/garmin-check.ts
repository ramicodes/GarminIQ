/**
 * Checks GarminIQ's requests against a real Garmin account without a database.
 * Prints statuses, field names and counts only, never readings, the key or the token.
 *
 *   GARMIN_API_KEY=... npm run garmin:check
 */
import { addDays, DEFAULT_TIME_ZONE, localDateKey } from "../lib/dates";
import { exchangeGarminPersonalApiKey } from "../lib/garmin/personal-api";
import { fetchGarminSyncResponses, mapGarminSyncResponses } from "../lib/garmin/sync";

async function check(label: string, token: string, start: string, end: string) {
  const responses = await fetchGarminSyncResponses(token, start, end);
  const mapped = mapGarminSyncResponses(
    responses.dailySummaries,
    responses.sleepSummaries,
    responses.hrvSummaries,
    responses.activities,
    start,
    end,
    DEFAULT_TIME_ZONE,
  );
  const fields = new Map<string, number>();
  for (const { values } of mapped.metrics) {
    for (const key of Object.keys(values)) fields.set(key, (fields.get(key) ?? 0) + 1);
  }
  console.log(`\n${label} (${start} to ${end})`);
  console.log(`  failed sources: ${responses.warnings.join(", ") || "none"}`);
  console.log(`  days with readings: ${mapped.metrics.length}, activities: ${mapped.activities.length}`);
  for (const [field, count] of [...fields].sort()) console.log(`  ${field}: ${count} days`);
}

async function main() {
  const apiKey = process.env.GARMIN_API_KEY;
  if (!apiKey) throw new Error("Set GARMIN_API_KEY to your Garmin Personal API key.");
  const { accessToken } = await exchangeGarminPersonalApiKey(apiKey);
  console.log("Key accepted.");
  const today = localDateKey(new Date(), DEFAULT_TIME_ZONE);
  await check("Last 7 days", accessToken, addDays(today, -6), today);
  await check("A year ago", accessToken, addDays(today, -364), addDays(today, -337));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "The check failed.");
  process.exitCode = 1;
});
