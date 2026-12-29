import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";
import { APP_NAME } from "@/lib/site";
import { exportUserData } from "@/lib/user-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in before downloading your data." }, { status: 401 });
  }
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: "The database is not configured." }, { status: 503 });
  }
  const now = new Date();
  const parts = await exportUserData(getPrisma(), session.user.id, now);
  if (!parts) return NextResponse.json({ error: "This account no longer exists." }, { status: 401 });

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        // Larger chunks than one row at a time.
        let text = "";
        while (text.length < 65_536) {
          const { done, value } = await parts.next();
          if (done) {
            if (text) controller.enqueue(encoder.encode(text));
            controller.close();
            return;
          }
          text += value;
        }
        controller.enqueue(encoder.encode(text));
      } catch (error) {
        console.error("Data download failed.", error instanceof Error ? error.name : "UnknownError");
        // Breaks the download, so a partial file is not mistaken for a complete one.
        controller.error(error);
      }
    },
    async cancel() {
      await parts.return(undefined);
    },
  });
  const file = `${APP_NAME.toLowerCase()}-data-${now.toISOString().slice(0, 10)}.json`;
  return new Response(stream, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${file}"`,
    },
  });
}
