import type { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";
import { getPrisma } from "../lib/prisma";
import { assertDemoSeedAllowed } from "../lib/registration";

let prisma: PrismaClient | undefined;
const DAY_MS = 24 * 60 * 60 * 1000;
const SEED_EMAIL = "demo@garminiq.local";

function randomGenerator(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

async function main() {
  assertDemoSeedAllowed();
  prisma = getPrisma();
  const demoPassword = process.env.DEMO_USER_PASSWORD;
  if (demoPassword && (demoPassword.length < 12 || demoPassword.length > 128)) {
    throw new Error("DEMO_USER_PASSWORD must be between 12 and 128 characters.");
  }
  const demoPasswordHash = demoPassword ? await hash(demoPassword, 12) : undefined;
  const user = await prisma.user.upsert({
    where: { email: SEED_EMAIL },
    update: { name: "Alex Morgan", ...(demoPasswordHash ? { passwordHash: demoPasswordHash } : {}) },
    create: {
      email: SEED_EMAIL,
      name: "Alex Morgan",
      passwordHash: demoPasswordHash ?? null,
    },
  });
  const random = randomGenerator(20250308);
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  for (let offset = 29; offset >= 0; offset -= 1) {
    const date = new Date(today.getTime() - offset * DAY_MS);
    const day = 29 - offset;
    const hardSession = day % 6 === 2 || day % 6 === 3;
    const longRun = day % 7 === 5;
    const trainingLoad = (hardSession ? 1 : 0) + (longRun ? 0.7 : 0);
    const noise = (random() - 0.5) * 2;
    const sleepDurationMin = Math.round(
      clamp(445 - trainingLoad * 32 + noise * 48 + (day % 4 === 0 ? 20 : 0), 300, 540),
    );
    const sleepScore = Math.round(
      clamp(86 - trainingLoad * 10 + (sleepDurationMin - 420) * 0.12 + noise * 7, 42, 98),
    );
    const restingHeartRateBpm = Math.round(
      clamp(52 + trainingLoad * 3 - (sleepScore - 75) * 0.12 + noise * 2.5, 43, 74),
    );
    const hrvMs = Math.round(
      clamp(67 + (sleepScore - 75) * 0.75 - trainingLoad * 7 + noise * 8, 24, 112),
    );
    const stressAvg = Math.round(
      clamp(29 + trainingLoad * 9 + (70 - sleepScore) * 0.25 + noise * 8, 10, 78),
    );
    const bodyBattery = Math.round(
      clamp(87 - trainingLoad * 15 + (sleepScore - 75) * 0.45 - stressAvg * 0.12 + noise * 6, 25, 100),
    );
    const isRestDay = day % 6 === 0;
    const dailyValues = {
      restingHeartRateBpm,
      hrvMs,
      sleepScore,
      sleepDurationMin,
      steps: Math.round(clamp(7600 + (random() - 0.4) * 7800 + (longRun ? 5000 : 0), 1800, 22000)),
      activeCalories: Math.round(clamp(420 + trainingLoad * 260 + random() * 180, 180, 1200)),
      stressAvg,
      bodyBattery,
      spo2Avg: Number(clamp(97.2 + random() * 2.3, 95, 99.8).toFixed(1)),
      weightKg: Number((72.4 + Math.sin(day / 5) * 0.35 + noise * 0.14).toFixed(1)),
    };

    await prisma.dailyMetric.upsert({
      where: { userId_date: { userId: user.id, date } },
      update: dailyValues,
      create: { userId: user.id, date, ...dailyValues },
    });

    if (!isRestDay && (hardSession || longRun || day % 4 === 0)) {
      const garminActivityId = `demo-${date.toISOString().slice(0, 10)}`;
      const activityValues = {
        startedAt: new Date(date.getTime() + 6 * 60 * 60 * 1000),
        durationSeconds: Math.round((longRun ? 58 : 36 + random() * 18) * 60),
        distanceMeters: Number((longRun ? 9200 : 5100 + random() * 2800).toFixed(0)),
        calories: Math.round(320 + trainingLoad * 250 + random() * 90),
        averageHeartRateBpm: Math.round(138 + trainingLoad * 10 + random() * 8),
        maxHeartRateBpm: Math.round(164 + trainingLoad * 12 + random() * 8),
        aerobicTrainingEffect: Number((2.3 + trainingLoad * 0.8 + random() * 0.4).toFixed(1)),
        elevationGainMeters: Math.round(20 + random() * 95),
      };
      await prisma.activity.upsert({
        where: { userId_garminActivityId: { userId: user.id, garminActivityId } },
        update: activityValues,
        create: { userId: user.id, garminActivityId, activityType: "Running", ...activityValues },
      });
    }

    if (sleepScore < 58 || restingHeartRateBpm > 64) {
      const type = sleepScore < 58 ? "LOW_SLEEP_SCORE" : "ELEVATED_RESTING_HR";
      const title = sleepScore < 58 ? "Sleep score below baseline" : "Resting heart rate elevated";
      await prisma.anomalyAlert.upsert({
        where: { userId_date_type: { userId: user.id, date, type } },
        update: {
          severity: sleepScore < 48 || restingHeartRateBpm > 69 ? "HIGH" : "MEDIUM",
          title,
          detail:
            sleepScore < 58
              ? `Sleep score was ${sleepScore}; compare recovery and training load before your next hard session.`
              : `Resting heart rate was ${restingHeartRateBpm} bpm; review recent recovery and other symptoms.`,
        },
        create: {
          userId: user.id,
          date,
          type,
          severity: sleepScore < 48 || restingHeartRateBpm > 69 ? "HIGH" : "MEDIUM",
          title,
          detail:
            sleepScore < 58
              ? `Sleep score was ${sleepScore}; compare recovery and training load before your next hard session.`
              : `Resting heart rate was ${restingHeartRateBpm} bpm; review recent recovery and other symptoms.`,
        },
      });
    }
  }

  console.log("Seeded 30 days of correlated demo biometrics for demo@garminiq.local.");
}

main()
  .catch((error: unknown) => {
    console.error("Failed to seed GarminIQ demo data:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (prisma) await prisma.$disconnect();
  });
