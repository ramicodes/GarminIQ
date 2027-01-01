import type { PrismaClient } from "@prisma/client";
import { localDateKey } from "@/lib/dates";
import { DEMO_TIME_ZONE, demoData } from "@/lib/demo/data";
import type { Viewer } from "@/lib/viewer";

type Row = Record<string, unknown>;
interface Query {
  where?: Record<string, unknown>;
  orderBy?: Record<string, "asc" | "desc"> | Array<Record<string, "asc" | "desc">>;
  select?: Record<string, boolean>;
  take?: number;
}

const order = (value: unknown) => (value instanceof Date ? value.getTime() : value) as number;

function matches(row: Row, where: Query["where"] = {}) {
  return Object.entries(where).every(([field, rule]) => {
    // There is only one person in the demo.
    if (field === "userId") return true;
    if (rule === null || typeof rule !== "object") return row[field] === rule;
    return Object.entries(rule).every(([test, limit]) => {
      const [value, bound] = [order(row[field]), order(limit)];
      if (test === "gte") return value >= bound;
      if (test === "lte") return value <= bound;
      if (test === "lt") return value < bound;
      throw new Error(`The demo cannot filter with "${test}".`);
    });
  });
}

const pick = (row: Row, select?: Query["select"]): Row =>
  select ? Object.fromEntries(Object.keys(select).map((field) => [field, row[field]])) : row;

function table(rows: readonly Row[]) {
  const findMany = async ({ where, orderBy, select, take }: Query = {}) => {
    const found = rows.filter((row) => matches(row, where));
    const [sort] = [orderBy ?? []].flat();
    if (sort) {
      const [[field, way]] = Object.entries(sort);
      found.sort((a, b) => (order(a[field]) - order(b[field])) * (way === "asc" ? 1 : -1));
    }
    return found.slice(0, take).map((row) => pick(row, select));
  };
  return { findMany, findFirst: async (query: Query) => (await findMany({ ...query, take: 1 }))[0] ?? null };
}

/**
 * The invented person behind the demo, in the shape the dashboard pages read. It offers only the reads
 * those pages make and has no way to write, so the demo can't touch a real account.
 */
export function demoViewer(now = new Date()): Viewer {
  const { user, metrics, activities, alerts, experiments } = demoData(localDateKey(now, DEMO_TIME_ZONE));
  const rows = (items: readonly object[]) => table(items as Row[]);
  const database = {
    user: { findUnique: async ({ select }: Query) => pick(user, select) },
    dailyMetric: rows(metrics),
    activity: rows(activities),
    anomalyAlert: rows(alerts),
    experiment: rows(experiments),
  };
  return { database: database as unknown as PrismaClient, userId: "demo", assistant: false };
}
