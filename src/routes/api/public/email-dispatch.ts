import { createFileRoute } from "@tanstack/react-router";

// Processes already-queued email events (queued only by database triggers).
// Takes no input, returns only counts; safe to call repeatedly.
export const Route = createFileRoute("/api/public/email-dispatch")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          if (request.headers.has("authorization")) {
            const { authenticateCronRequest } = await import("@/integrations/supabase/cron-auth");
            const authError = await authenticateCronRequest(request);
            if (authError) return authError;
          }
          const { dispatchPendingEmails } = await import("@/lib/email-events.server");
          const r = await dispatchPendingEmails();
          return Response.json({ ok: true, ...r });
        } catch (e) {
          console.error("[email-dispatch] failed", e instanceof Error ? e.message : "error");
          return Response.json({ ok: false }, { status: 500 });
        }
      },
    },
  },
});
