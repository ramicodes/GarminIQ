import { NextResponse } from "next/server";
import { deleteExperiment, saveCheckIn, stopExperiment } from "@/lib/experiment-data";
import { handleExperimentRequest } from "@/lib/experiment-request";

export const runtime = "nodejs";
type Params = { params: Promise<{ id: string }> };

/** Saves one day's check-in. */
export async function PUT(request: Request, { params }: Params) {
  const { id } = await params;
  return handleExperimentRequest(request, async ({ database, userId, today, input }) =>
    (await saveCheckIn(database, userId, id, input, today))
      ? NextResponse.json({ saved: true })
      : NextResponse.json({ error: "That day can't be checked in. Reload the page and try again." }, { status: 400 }));
}

/** Stops a running experiment, which then never shows an answer. */
export async function PATCH(request: Request, { params }: Params) {
  const { id } = await params;
  return handleExperimentRequest(request, async ({ database, userId, today, input }) => {
    if ((input as { stop?: unknown } | null)?.stop !== true) return NextResponse.json({ error: "Nothing to change." }, { status: 400 });
    return (await stopExperiment(database, userId, id, today))
      ? NextResponse.json({ stopped: true })
      : NextResponse.json({ error: "This experiment is not running." }, { status: 404 });
  });
}

export async function DELETE(request: Request, { params }: Params) {
  const { id } = await params;
  return handleExperimentRequest(request, async ({ database, userId }) =>
    (await deleteExperiment(database, userId, id))
      ? NextResponse.json({ deleted: true })
      : NextResponse.json({ error: "This experiment no longer exists." }, { status: 404 }));
}
