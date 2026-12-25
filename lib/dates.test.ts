import assert from "node:assert/strict";
import test from "node:test";
import { addDays, greetingFor, isValidTimeZone, lastDays, localDateKey } from "./dates";

test("assigns an early-morning Dubai workout to its local day", () => {
  const startedAt = new Date("2026-12-23T22:00:00.000Z"); // 02:00 on December 24 in Dubai
  assert.equal(localDateKey(startedAt, "Asia/Dubai"), "2026-12-24");
  assert.equal(localDateKey(startedAt, "UTC"), "2026-12-23");
});

test("moves across month, year and leap-day boundaries", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2028-03-01", -1), "2028-02-29");
  assert.deepEqual(lastDays("2027-01-01", 3), ["2026-12-30", "2026-12-31", "2027-01-01"]);
});

test("greets by local time of day", () => {
  const greeting = (time: string) => greetingFor(new Date(`2026-12-25T${time}:00Z`), "Asia/Dubai");
  assert.equal(greeting("04:00"), "Good morning"); // 08:00
  assert.equal(greeting("08:00"), "Good afternoon"); // 12:00
  assert.equal(greeting("14:00"), "Good evening"); // 18:00
  assert.equal(greeting("20:30"), "Good evening"); // 00:30
});

test("accepts only time zones the runtime understands", () => {
  assert.equal(isValidTimeZone("Asia/Dubai"), true);
  assert.equal(isValidTimeZone("Mars/Olympus"), false);
  assert.equal(isValidTimeZone(""), false);
  assert.equal(isValidTimeZone(null), false);
});
