/**
 * Checks GarminIQ's requests against a real Garmin account without a database.
 * Prints field names, counts and dates without sleep or HRV only, never readings, the key or the token.
 *
 *   GARMIN_API_KEY=... npm run garmin:check
 */
import { addDays, DEFAULT_TIME_ZONE, localDateKey } from "../lib/dates";
import { exchangeGarminPersonalApiKey } from "../lib/garmin/personal-api";
import { fetchGarminSyncResponses, mapGarminSyncResponses } from "../lib/garmin/sync";

/** Rows Garmin sent, so an absent reading can be told apart from one GarminIQ failed to read. */
function rowCount(response: unknown): number {
  if (Array.isArray(response)) return response.length;
  if (typeof response !== "object" || response === null) return 0;
  const rows = Object.values(response).find(Array.isArray);
  return rows?.length ?? 0;
}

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
  console.log(
    `  rows from Garmin: daily summaries ${rowCount(responses.dailySummaries)}, sleep ${rowCount(responses.sleepSummaries)}, HRV ${rowCount(responses.hrvSummaries)}`,
  );
  console.log(`  days with readings: ${mapped.metrics.length}, activities: ${mapped.activities.length}`);
  for (const [field, count] of [...fields].sort()) console.log(`  ${field}: ${count} days`);
  for (const [name, field] of [["sleep", "sleepDurationMin"], ["HRV", "hrvMs"]] as const) {
    const present = new Set(mapped.metrics.filter(({ values }) => values[field] !== undefined).map(({ date }) => date));
    const missing: string[] = [];
    for (let date = start; date <= end; date = addDays(date, 1)) if (!present.has(date)) missing.push(date);
    console.log(`  days without ${name}: ${missing.join(", ") || "none"}`);
  }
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
