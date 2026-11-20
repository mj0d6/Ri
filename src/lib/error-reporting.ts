// Reports client-side render errors to the console and window error listeners.
export function reportClientError(
  error: unknown,
  context?: Record<string, unknown>,
): void {
  try {
    console.error("[app] client error", error, context ?? {});
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("app:error", { detail: { error, context: context ?? {} } }),
      );
    }
  } catch {
    /* never let error reporting throw */
  }
}
