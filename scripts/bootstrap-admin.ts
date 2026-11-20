/**
 * Standalone server CLI script to safely bootstrap the FIRST admin user
 * using server environment variables (ADMIN_EMAIL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
 * and optional ADMIN_INIT_PASSWORD.
 *
 * Usage:
 *   ADMIN_EMAIL=rifanis@hotmail.com npx tsx scripts/bootstrap-admin.ts
 */
import { bootstrapFirstAdmin, getAdminBootstrapStatus } from "../src/lib/admin-bootstrap.server";

try {
  process.loadEnvFile?.(".env");
} catch {
  /* .env optional when Secrets are injected by environment */
}

async function main() {
  const initialPassword = process.env["ADMIN_INIT_PASSWORD"]?.trim() || null;

  console.log("[bootstrap-admin] Checking Supabase readiness...");
  const preStatus = await getAdminBootstrapStatus();
  console.log(JSON.stringify(preStatus, null, 2));

  const result = await bootstrapFirstAdmin({ initialPassword });
  if (!result.ok) {
    console.error(`[bootstrap-admin] Stopped (${result.reason}): ${result.message}`);
    process.exit(1);
  }

  console.log("[bootstrap-admin] Success:");
  console.log(
    JSON.stringify(
      {
        createdAuthUser: result.createdAuthUser,
        createdAppUser: result.createdAppUser,
        assignedAdminRole: result.assignedAdminRole,
        passwordSet: result.passwordSet,
        status: result.status,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error("[bootstrap-admin] Fatal error:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
