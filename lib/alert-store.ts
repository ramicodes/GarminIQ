import type { Prisma, PrismaClient } from "@prisma/client";
import { ALERT_TYPES, findAlerts } from "@/lib/alerts";
import { loadDailyRecords } from "@/lib/daily-records";
import { addDays, dateFromKey, dateToKey, localDateKey } from "@/lib/dates";

/** Late readings can move the first day of the same change slightly. */
const SAME_CHANGE_DAYS = 10;

/**
 * Brings stored alerts in line with the readings. Acknowledged alerts stay acknowledged,
 * and open ones are resolved once the change has passed.
 */
export async function refreshAlerts(database: PrismaClient, userId: string, now = new Date()) {
  const { timeZone } = await database.user.findUniqueOrThrow({ where: { id: userId }, select: { timeZone: true } });
  const today = localDateKey(now, timeZone);
  const findings = findAlerts(await loadDailyRecords(database, userId, timeZone, today)).filter((item) => item.active);
  const stored = await database.anomalyAlert.findMany({
    where: { userId, type: { in: [...ALERT_TYPES] } },
    orderBy: { date: "desc" },
  });

  const kept = new Set<string>();
  const writes: Prisma.PrismaPromise<unknown>[] = [];
  for (const { type, date, severity, title, detail } of findings) {
    const slack = type === "UNUSUAL_NIGHT" ? 0 : SAME_CHANGE_DAYS;
    const sameType = stored.filter((alert) => alert.type === type && !kept.has(alert.id));
    const existing = sameType.find((alert) => dateToKey(alert.date) === date) ?? sameType.find((alert) => {
      const key = dateToKey(alert.date);
      return alert.status !== "RESOLVED" && key >= addDays(date, -slack) && key <= addDays(date, slack);
    });
    if (existing) {
      kept.add(existing.id);
      writes.push(database.anomalyAlert.update({
        where: { id: existing.id },
        data: { severity, title, detail, ...(existing.status === "RESOLVED" ? { status: "OPEN" as const } : {}) },
      }));
    } else {
      writes.push(database.anomalyAlert.create({
        data: { userId, date: dateFromKey(date), type, severity, title, detail },
      }));
    }
  }
  const passed = stored.filter((alert) => alert.status === "OPEN" && !kept.has(alert.id)).map((alert) => alert.id);
  writes.push(
    database.anomalyAlert.updateMany({ where: { id: { in: passed }, status: "OPEN" }, data: { status: "RESOLVED" } }),
    database.user.update({ where: { id: userId }, data: { alertsCheckedThrough: dateFromKey(today) } }),
  );
  await database.$transaction(writes);
}

/** Returns false when the alert is not an open one belonging to this account. */
export async function acknowledgeAlert(database: PrismaClient, userId: string, id: string) {
  const { count } = await database.anomalyAlert.updateMany({
    where: { id, userId, status: "OPEN" },
    data: { status: "ACKNOWLEDGED" },
  });
  return count === 1;
}
