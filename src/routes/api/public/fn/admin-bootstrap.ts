import { createFileRoute } from "@tanstack/react-router";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

async function authorizeBootstrapRequest(request: Request): Promise<Response | null> {
  const bootstrapSecret = process.env["ADMIN_BOOTSTRAP_SECRET"]?.trim();
  const serviceRoleKey = process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim();
  const allowedSecrets = [bootstrapSecret, serviceRoleKey].filter(
    (s): s is string => Boolean(s),
  );

  if (allowedSecrets.length === 0) {
    return json({ ok: false, error: "Server configuration error" }, 500);
  }

  const match = /^Bearer ([^\s,]+)$/i.exec(
    request.headers.get("authorization")?.trim() ?? "",
  );
  const token = match?.[1];
  if (!token) {
    return json({ ok: false, error: "Unauthorized" }, 401);
  }

  const { createHash, timingSafeEqual } = await import("node:crypto");
  const digest = (val: string) => createHash("sha256").update(val, "utf8").digest();
  const providedDigest = digest(token);

  const authorized = allowedSecrets.some((secret) =>
    timingSafeEqual(providedDigest, digest(secret)),
  );
  if (!authorized) {
    return json({ ok: false, error: "Unauthorized" }, 401);
  }

  return null;
}

export const Route = createFileRoute("/api/public/fn/admin-bootstrap")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      // Read-only readiness check returning strictly non-PII, non-secret status booleans
      GET: async () => {
        try {
          const { getAdminBootstrapStatus } = await import("@/lib/admin-bootstrap.server");
          const status = await getAdminBootstrapStatus();
          return json({ ok: true, status });
        } catch (err) {
          console.error("[admin-bootstrap] GET error:", err instanceof Error ? err.message : "error");
          return json({ ok: false, error: "Bootstrap status check failed" }, 500);
        }
      },
      // Protected server-side first-admin bootstrap (requires Authorization: Bearer <service_role or ADMIN_BOOTSTRAP_SECRET>)
      POST: async ({ request }) => {
        const authErr = await authorizeBootstrapRequest(request);
        if (authErr) return authErr;

        try {
          const body = (await request.json().catch(() => ({}))) as {
            email?: string;
            password?: string;
          };
          const { bootstrapFirstAdmin } = await import("@/lib/admin-bootstrap.server");
          const result = await bootstrapFirstAdmin({
            requestedEmail: body?.email ?? null,
            initialPassword: body?.password ?? null,
          });
          if (!result.ok) {
            return json(result, result.statusCode);
          }
          return json(result, 200);
        } catch (err) {
          console.error("[admin-bootstrap] POST error:", err instanceof Error ? err.message : "error");
          return json({ ok: false, error: "Bootstrap execution failed" }, 500);
        }
      },
    },
  },
});
