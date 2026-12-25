import { hash } from "bcryptjs";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getPrisma } from "@/lib/prisma";
import { checkAuthAttempt, getClientIpFromHeaders } from "@/lib/auth-rate-limit";
import {
  isPublicRegistrationEnabled,
  parseRegistrationInput,
  readBoundedJsonRequest,
} from "@/lib/registration";

export const runtime = "nodejs";
const MAX_BODY_BYTES = 8_192;

export async function POST(request: Request) {
  if (!isPublicRegistrationEnabled()) {
    return NextResponse.json({ error: "Public registration is currently closed." }, { status: 403 });
  }
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: "Account registration is unavailable until the database is configured." }, { status: 503 });
  }
  const requestBody = await readBoundedJsonRequest(request, MAX_BODY_BYTES);
  if (!requestBody.ok) {
    return NextResponse.json(
      { error: requestBody.reason === "too-large" ? "Registration request is too large." : "Enter a valid registration form." },
      { status: requestBody.reason === "too-large" ? 413 : 400 },
    );
  }
  const body = requestBody.value;
  const rawEmail = body && typeof body === "object" && !Array.isArray(body) &&
    typeof (body as Record<string, unknown>).email === "string"
      ? String((body as Record<string, unknown>).email).trim().toLowerCase()
      : "";
  let allowed: boolean;
  try {
    allowed = await checkAuthAttempt({
      kind: "registration",
      email: rawEmail,
      clientIp: getClientIpFromHeaders(request.headers),
    });
  } catch (error) {
    console.error("Registration rate limiting is unavailable.", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ error: "Registration is temporarily unavailable." }, { status: 503 });
  }
  if (!allowed) {
    return NextResponse.json({ error: "Too many account requests. Try again in 15 minutes." }, { status: 429 });
  }

  const parsed = parseRegistrationInput(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    await getPrisma().user.create({
      data: {
        email: parsed.value.email,
        name: parsed.value.name,
        passwordHash: await hash(parsed.value.password, 12),
      },
      select: { id: true },
    });
    return NextResponse.json({ created: true }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "An account with that email already exists." }, { status: 409 });
    }
    console.error("Account registration failed.", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ error: "Could not create your account. Try again later." }, { status: 500 });
  }
}
