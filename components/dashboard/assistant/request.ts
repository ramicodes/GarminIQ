/** Sends one assistant action and returns the reason it failed in plain words, or null. */
export async function sendAssistant(path: string, method: "PUT" | "DELETE"): Promise<string | null> {
  try {
    const response = await fetch(`/api/assistant${path}`, { method });
    return response.ok ? null : readFailure(await response.text());
  } catch {
    return OFFLINE;
  }
}
const OFFLINE = "Could not reach the server. Check your connection and try again.";

/** A refused request carries JSON and a failed answer a sentence. Anything else is a browser message about the connection. */
export function readFailure(message: string): string {
  try {
    const { error } = JSON.parse(message) as { error?: unknown };
    if (typeof error === "string") return error;
  } catch {
    if (message.startsWith("The assistant")) return message;
  }
  return OFFLINE;
}
