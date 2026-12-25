export const MAX_WEBHOOK_BODY_BYTES = 1_048_576;

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export interface GarminPushEnvelope {
  type: "push";
  eventId: string;
  payload: { [key: string]: JsonValue } | JsonValue[];
}

export interface GarminPingEnvelope {
  type: "ping";
}

export type GarminWebhookEnvelope = GarminPushEnvelope | GarminPingEnvelope;

export function isJsonValue(value: unknown): value is JsonValue {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value))
  ) {
    return true;
  }
  if (Array.isArray(value)) return value.every(isJsonValue);
  if (typeof value !== "object") return false;
  return Object.values(value).every(isJsonValue);
}

export function isJsonObject(value: unknown): value is { [key: string]: JsonValue } {
  return typeof value === "object" && value !== null && !Array.isArray(value) && isJsonValue(value);
}

export function parseGarminWebhookEnvelope(value: unknown): GarminWebhookEnvelope | null {
  if (!isJsonObject(value)) return null;
  if (value.type === "ping") return { type: "ping" };

  if (
    value.type !== "push" ||
    typeof value.eventId !== "string" ||
    value.eventId.length < 1 ||
    value.eventId.length > 200 ||
    !(isJsonObject(value.payload) || (Array.isArray(value.payload) && isJsonValue(value.payload)))
  ) {
    return null;
  }
  return { type: "push", eventId: value.eventId, payload: value.payload };
}
