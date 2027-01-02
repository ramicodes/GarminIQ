import type { Experiment, ExperimentCheckIn, PrismaClient } from "@prisma/client";
import { dateToKey } from "@/lib/dates";
import { LONG_TRANSACTION } from "@/lib/retention";

const PAGE_SIZE = 500;

type Page<Row> = (after: string | undefined) => Promise<Row[]>;

async function* pages<Row extends { id: string }>(load: Page<Row>) {
  let after: string | undefined;
  while (true) {
    const rows = await load(after);
    yield* rows;
    if (rows.length < PAGE_SIZE) return;
    after = rows[rows.length - 1].id;
  }
}

const page = (after: string | undefined) => ({
  take: PAGE_SIZE,
  ...(after ? { cursor: { id: after }, skip: 1 } : {}),
});

/** Internal ids mean nothing outside the app. */
function withoutIds<Row extends { id: string; userId: string }>(row: Row): Omit<Row, "id" | "userId"> {
  return Object.fromEntries(Object.entries(row).filter(([key]) => key !== "id" && key !== "userId")) as Omit<Row, "id" | "userId">;
}

const withDay = <Row extends { id: string; userId: string; date: Date }>(row: Row) =>
  ({ ...withoutIds(row), date: dateToKey(row.date) });

const exportExperiment = ({ startDate, addedOn, stoppedOn, checkIns, ...row }: Experiment & { checkIns: ExperimentCheckIn[] }) => ({
  ...withoutIds(row),
  startDate: dateToKey(startDate),
  addedOn: dateToKey(addedOn),
  stoppedOn: stoppedOn && dateToKey(stoppedOn),
  checkIns: checkIns.map(({ date, kept, notes }) => ({ date: dateToKey(date), kept, notes })),
});

/**
 * Everything stored about one account as JSON text, in parts so years of history never sit in memory.
 * Returns null when the account no longer exists. The password hash and Garmin credentials are left out:
 * they are secrets, not information about the person.
 */
export async function exportUserData(database: PrismaClient, userId: string, now = new Date()) {
  const user = await database.user.findUnique({
    where: { id: userId },
    select: {
      email: true, name: true, ageYears: true, heightCm: true, weightKg: true, sex: true, trainingBackground: true, goal: true, timeZone: true, retentionDays: true, assistantAgreedTo: true, createdAt: true, updatedAt: true,
      signInIdentities: { select: { provider: true, email: true, createdAt: true } },
      assistantUsage: { orderBy: { day: "asc" }, select: { day: true, questions: true } },
      garminConnection: {
        select: { connectedAt: true, lastSyncAt: true, lastAttemptAt: true, lastSyncError: true, apiKeyExpiresAt: true },
      },
      googleHealthConnection: { select: { connectedAt: true, lastSyncAt: true, lastAttemptAt: true, lastSyncError: true } },
    },
  });
  if (!user) return null;
  const { garminConnection, googleHealthConnection, ...account } = user;
  const where = { userId };
  const lists: Array<[string, AsyncGenerator<{ id: string }>, (row: never) => unknown]> = [
    ["dailyMetrics", pages((after) => database.dailyMetric.findMany({ where, orderBy: { date: "asc" }, ...page(after) })), withDay],
    ["activities", pages((after) => database.activity.findMany({ where, orderBy: [{ startedAt: "asc" }, { id: "asc" }], ...page(after) })), withoutIds],
    ["alerts", pages((after) => database.anomalyAlert.findMany({ where, orderBy: [{ date: "asc" }, { id: "asc" }], ...page(after) })), withDay],
    ["failedGarminRequests", pages((after) => database.garminSyncGap.findMany({ where, orderBy: [{ date: "asc" }, { id: "asc" }], ...page(after) })), withDay],
    ["originalGarminRecords", pages((after) => database.garminRecord.findMany({ where, orderBy: [{ source: "asc" }, { recordKey: "asc" }], ...page(after) })), withoutIds],
    ["experiments", pages((after) => database.experiment.findMany({
      where, orderBy: [{ startDate: "asc" }, { id: "asc" }], include: { checkIns: { orderBy: { date: "asc" } } }, ...page(after),
    })), exportExperiment],
    ["assistantConversations", pages((after) => database.assistantConversation.findMany({ where, orderBy: [{ createdAt: "asc" }, { id: "asc" }], ...page(after) })), withoutIds],
  ];

  return (async function* () {
    yield `{\n"exportedAt": ${JSON.stringify(now)},\n"account": ${JSON.stringify(account)},\n"garminConnection": ${JSON.stringify(garminConnection)},\n"googleHealthConnection": ${JSON.stringify(googleHealthConnection)}`;
    for (const [name, rows, format] of lists) {
      yield `,\n"${name}": [`;
      let separator = "\n";
      for await (const row of rows) {
        yield separator + JSON.stringify(format(row as never));
        separator = ",\n";
      }
      yield "\n]";
    }
    yield "\n}\n";
  })();
}

/**
 * Deletes everything imported from Garmin or Google Health or derived from it, and the connection, so the next sync cannot bring it back.
 * Assistant conversations go too, because the answers quote readings.
 * Experiments stay, like the profile: the person wrote them, and each can be deleted on its own page.
 * The connection goes first: a running import then either finishes before the rest is deleted or fails.
 */
export async function deleteImportedData(database: PrismaClient, userId: string) {
  const where = { userId };
  await database.$transaction(async (transaction) => {
    await transaction.garminConnection.deleteMany({ where });
    await transaction.googleHealthConnection.deleteMany({ where });
    await transaction.garminRecord.deleteMany({ where });
    await transaction.activity.deleteMany({ where });
    await transaction.dailyMetric.deleteMany({ where });
    await transaction.anomalyAlert.deleteMany({ where });
    await transaction.garminSyncGap.deleteMany({ where });
    await transaction.assistantConversation.deleteMany({ where });
    await transaction.user.update({ where: { id: userId }, data: { alertsCheckedThrough: null }, select: { id: true } });
  }, LONG_TRANSACTION);
}

/** Deletes the account; the database removes everything that belongs to it. Its invitation goes too. */
export async function deleteAccount(database: PrismaClient, userId: string) {
  await database.$transaction(async (transaction) => {
    const { email } = await transaction.user.delete({ where: { id: userId }, select: { email: true } });
    await transaction.invitation.deleteMany({ where: { email } });
  });
}
