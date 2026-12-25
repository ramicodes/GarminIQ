export const GARMIN_PERSONAL_API_TOKEN_URL =
  "https://personal.connectapi.garmin.com/personalapitoken-service/personal-api/personal-api-key/token";

export interface GarminPersonalApiToken {
  accessToken: string;
  expiresAt: Date | null;
}

export class GarminPersonalApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "GarminPersonalApiError";
  }
}

export async function exchangeGarminPersonalApiKey(
  apiKey: string,
  fetcher: typeof fetch = fetch,
): Promise<GarminPersonalApiToken> {
  const normalizedKey = apiKey.trim();
  if (!normalizedKey || normalizedKey.length > 4096 || /[\r\n]/.test(normalizedKey)) {
    throw new GarminPersonalApiError("Enter a valid Garmin Personal API key.");
  }

  let response: Response;
  try {
    response = await fetcher(GARMIN_PERSONAL_API_TOKEN_URL, {
      method: "POST",
      headers: {
        Authorization: `ApiKey ${normalizedKey}`,
        Accept: "*/*",
      },
      cache: "no-store",
      redirect: "error",
    });
  } catch {
    throw new GarminPersonalApiError("Could not reach Garmin. Try again later.");
  }

  if (!response.ok) {
    const message = response.status === 401 || response.status === 403
      ? "Garmin did not accept this API key. Check the key and Personal API access."
      : response.status === 429
        ? "Garmin rate-limited the connection attempt. Wait a little and try again."
        : "Garmin could not connect this account. Try again later.";
    throw new GarminPersonalApiError(message, response.status);
  }

  const accessToken = (await response.text()).trim();
  let claims: unknown;
  try {
    const parts = accessToken.split(".");
    if (parts.length !== 3 || parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))) {
      throw new Error("Invalid JWT format");
    }
    claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as unknown;
  } catch {
    throw new GarminPersonalApiError("Garmin returned an unexpected token response; expected a JWT with an expiration.");
  }
  if (
    typeof claims !== "object" ||
    claims === null ||
    !("exp" in claims) ||
    typeof claims.exp !== "number" ||
    !Number.isFinite(claims.exp) ||
    claims.exp * 1000 <= Date.now() ||
    !Number.isFinite(new Date(claims.exp * 1000).getTime())
  ) {
    throw new GarminPersonalApiError("Garmin returned an unexpected token response; expiration is missing or invalid.");
  }

  // Expiration is scheduling metadata, not local proof of the token's authenticity.
  return { accessToken, expiresAt: new Date(claims.exp * 1000) };
}
