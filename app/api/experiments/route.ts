import { NextResponse } from "next/server";
import { createExperiment } from "@/lib/experiment-data";
import { handleExperimentRequest } from "@/lib/experiment-request";
import { validateExperiment } from "@/lib/experiments";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return handleExperimentRequest(request, async ({ database, userId, today, input }) => {
    const result = validateExperiment(input, today);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
    const id = await createExperiment(database, userId, result.value, today);
    if (!id) {
      return NextResponse.json({ error: "Another experiment is still running. Two changes at once can't be told apart, so finish or stop that one first." }, { status: 409 });
    }
    return NextResponse.json({ id });
  });
}
