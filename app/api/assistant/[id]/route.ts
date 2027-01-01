import { NextResponse } from "next/server";
import { handleAssistantRequest, refuse } from "@/lib/assistant-request";
import { deleteConversation } from "@/lib/assistant-store";

export const runtime = "nodejs";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return handleAssistantRequest(async ({ database, userId }) =>
    (await deleteConversation(database, userId, id)) ? NextResponse.json({ ok: true }) : refuse("This conversation no longer exists.", 404));
}
