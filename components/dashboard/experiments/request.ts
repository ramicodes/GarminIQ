/** Sends one experiment action and returns the server's reply, or the reason it failed in plain words. */
export async function sendExperiment(path: string, method: "POST" | "PUT" | "PATCH" | "DELETE", body?: unknown): Promise<{ id?: string; error?: string }> {
  try {
    const response = await fetch(`/api/experiments${path}`, {
      method,
      ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
    const result = await response.json() as { id?: string; error?: string };
    return response.ok ? result : { error: result.error ?? "That could not be saved. Try again." };
  } catch {
    return { error: "Could not reach the server. Check your connection and try again." };
  }
}
export const chip = (on: boolean) =>
  `min-h-11 rounded-full border px-4 py-2 text-[15px] font-medium transition-colors ${on ? "border-ink bg-ink text-canvas" : "border-line hover:bg-primary-soft"}`;
export const pill = "inline-flex min-h-12 items-center justify-center rounded-full px-6 py-2 text-base font-semibold transition-colors disabled:opacity-50";
