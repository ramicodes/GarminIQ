import type { PrismaClient } from "@prisma/client";
import { dateFromKey, dateToKey } from "@/lib/dates";
import { lastDay, NOTES, statusOf, type ExperimentPlan, type Hoped, type Measure, type NewExperiment, type Status } from "@/lib/experiments";

export interface CheckIn { date: string; kept: boolean; notes: string[] }
export interface StoredExperiment extends ExperimentPlan {
  id: string;
  change: string;
  addedOn: string;
  status: Status;
  checkIns: CheckIn[];
}

/** All experiments of one account, newest start first. */
export async function loadExperiments(database: PrismaClient, userId: string, today: string): Promise<StoredExperiment[]> {
  const rows = await database.experiment.findMany({
    where: { userId },
    orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
    include: { checkIns: { orderBy: { date: "asc" } } },
  });
  return rows.map((row) => {
    const plan: ExperimentPlan = {
      measure: row.measure as Measure,
      hoped: row.hoped as Hoped,
      startDate: dateToKey(row.startDate),
      days: row.days,
      stoppedOn: row.stoppedOn && dateToKey(row.stoppedOn),
    };
    return {
      ...plan,
      id: row.id,
      change: row.change,
      addedOn: dateToKey(row.addedOn),
      status: statusOf(plan, today),
      checkIns: row.checkIns.map(({ date, kept, notes }) => ({ date: dateToKey(date), kept, notes })),
    };
  });
}

/** Saves an experiment. Returns null when another one is still running, because two changes at once cannot be told apart. */
export async function createExperiment(database: PrismaClient, userId: string, value: NewExperiment, today: string): Promise<string | null> {
  return database.$transaction(async (transaction) => {
    // Locked, so two requests at the same moment cannot both start one.
    await transaction.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${userId} FOR NO KEY UPDATE`;
    const plan = { ...value, stoppedOn: null };
    if (statusOf(plan, today) === "running"
      && (await loadExperiments(transaction as PrismaClient, userId, today)).some(({ status }) => status === "running")) return null;
    const { id } = await transaction.experiment.create({
      data: { ...value, userId, startDate: dateFromKey(value.startDate), addedOn: dateFromKey(today) },
      select: { id: true },
    });
    return id;
  });
}

async function findRunning(database: PrismaClient, userId: string, id: string, today: string) {
  return (await loadExperiments(database, userId, today)).find((item) => item.id === id && item.status === "running") ?? null;
}

/** Returns false when the day cannot be checked in. */
export async function saveCheckIn(database: PrismaClient, userId: string, id: string, input: unknown, today: string): Promise<boolean> {
  if (!input || typeof input !== "object") return false;
  const { date, kept, notes } = input as Record<string, unknown>;
  if (typeof date !== "string" || typeof kept !== "boolean" || !Array.isArray(notes)) return false;
  const experiment = await findRunning(database, userId, id, today);
  if (!experiment || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < experiment.startDate || date > today || date > lastDay(experiment)) return false;
  const data = { kept, notes: NOTES.filter((note) => notes.includes(note)) };
  const day = dateFromKey(date);
  if (Number.isNaN(day.getTime())) return false;
  await database.experimentCheckIn.upsert({
    where: { experimentId_date: { experimentId: id, date: day } },
    create: { experimentId: id, date: day, ...data },
    update: data,
    select: { id: true },
  });
  return true;
}

export async function stopExperiment(database: PrismaClient, userId: string, id: string, today: string): Promise<boolean> {
  if (!(await findRunning(database, userId, id, today))) return false;
  const { count } = await database.experiment.updateMany({ where: { id, userId, stoppedOn: null }, data: { stoppedOn: dateFromKey(today) } });
  return count === 1;
}

export async function deleteExperiment(database: PrismaClient, userId: string, id: string): Promise<boolean> {
  return (await database.experiment.deleteMany({ where: { id, userId } })).count === 1;
}
