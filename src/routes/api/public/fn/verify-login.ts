import { createFileRoute } from "@tanstack/react-router";

const json = (body: unknown, status = 200, extraHeaders?: Record<string, string>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...extraHeaders },
  });

async function findAuthUserByEmail(
  admin: Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"],
  email: string,
) {
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error || !data?.users?.length) return null;
    const hit = data.users.find((u) => (u.email || "").toLowerCase() === email);
    if (hit) return hit;
    if (data.users.length < 200) return null;
  }
  return null;
}

export const Route = createFileRoute("/api/public/fn/verify-login")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const {
            isSupabaseServerConfigured,
            LOCAL_ADMIN_COOKIE_NAME,
            readCookieFromRequest,
            verifyLocalAdminSession,
          } = await import("@/lib/admin-credentials.server");

          const token = readCookieFromRequest(request, LOCAL_ADMIN_COOKIE_NAME);
          const session = verifyLocalAdminSession(token);
          if (session) {
            return json({
              authenticated: true,
              mode: "local",
              user: {
                id: session.id,
                fullName: "مدير النظام",
                name: "مدير النظام",
                email: session.email,
                role: "admin",
              },
            });
          }

          if (isSupabaseServerConfigured()) {
            return json({ authenticated: false, mode: "supabase" });
          }

          return json({ authenticated: false, mode: "local" });
        } catch (err) {
          console.error("verify-login GET error:", err);
          return json({ authenticated: false }, 500);
        }
      },
      DELETE: async ({ request }) => {
        const { buildLocalAdminClearCookie } = await import("@/lib/admin-credentials.server");
        return json(
          { success: true },
          200,
          { "Set-Cookie": buildLocalAdminClearCookie(request) },
        );
      },
      POST: async ({ request }) => {
        try {
          const {
            buildLocalAdminClearCookie,
            buildLocalAdminSetCookie,
            hashAdminPassword,
            isSupabaseServerConfigured,
            signLocalAdminSession,
            verifyConfiguredAdminCredentials,
          } = await import("@/lib/admin-credentials.server");

          const body = (await request.json().catch(() => ({}))) as {
            action?: string;
            username?: string;
            email?: string;
            password?: string;
          };

          if (body.action === "logout") {
            return json(
              { success: true },
              200,
              { "Set-Cookie": buildLocalAdminClearCookie(request) },
            );
          }

          const password = body.password ?? "";
          const email = (body.email ?? body.username ?? "").toLowerCase().trim();
          if (!email || !password) {
            return json({ success: false, error: "بيانات الدخول غير صحيحة" }, 401);
          }

          // When Supabase is not configured in the environment, authenticate via
          // server-side bcrypt verification and issue an HttpOnly HMAC-signed cookie.
          if (!isSupabaseServerConfigured()) {
            if (!verifyConfiguredAdminCredentials(email, password)) {
              return json({ success: false, error: "بيانات الدخول غير صحيحة" }, 401);
            }
            const token = signLocalAdminSession({ email });
            return json(
              {
                success: true,
                mode: "local",
                user: {
                  id: "admin-rifanis",
                  fullName: "مدير النظام",
                  name: "مدير النظام",
                  email,
                  role: "admin",
                },
              },
              200,
              { "Set-Cookie": buildLocalAdminSetCookie(token, request) },
            );
          }

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { mintSessionToken } = await import("@/lib/auth-session.server");

          let { data: user } = await supabaseAdmin
            .from("app_users")
            .select("*")
            .eq("email", email)
            .maybeSingle();

          let valid = false;

          if (user) {
            if (user.password_hash) {
              const { data: rpcValid, error: verifyError } = await supabaseAdmin.rpc("verify_password", {
                input_password: password,
                stored_hash: user.password_hash,
              });
              valid = !verifyError && Boolean(rpcValid);
            }

            // Allow admins whose password is managed directly in Supabase Auth (Dashboard / recovery link)
            if (!valid && user.role === "admin" && user.auth_user_id) {
              const { data: adminRoleRow } = await supabaseAdmin
                .from("user_roles")
                .select("role")
                .eq("user_id", user.auth_user_id)
                .eq("role", "admin")
                .maybeSingle();

              if (adminRoleRow) {
                const supabaseUrl = process.env["SUPABASE_URL"]?.trim();
                const publishableKey = (
                  process.env["SUPABASE_PUBLISHABLE_KEY"] ||
                  process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ||
                  ""
                ).trim();

                if (supabaseUrl && publishableKey) {
                  const { createClient } = await import("@supabase/supabase-js");
                  const { createSupabaseFetch } = await import("@/integrations/supabase/key-helpers");
                  const authClient = createClient(supabaseUrl, publishableKey, {
                    global: { fetch: createSupabaseFetch(publishableKey) },
                    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
                  });
                  const { data: signInData, error: signInErr } =
                    await authClient.auth.signInWithPassword({ email, password });

                  if (!signInErr && signInData?.user?.id === user.auth_user_id) {
                    valid = true;
                  }
                }
              }
            }

            // If an uninitialized admin row exists without a password hash yet, initialize it from verified config
            if (!valid && !user.password_hash && verifyConfiguredAdminCredentials(email, password)) {
              const passwordHash = hashAdminPassword(password);
              const { data: updatedUser } = await supabaseAdmin
                .from("app_users")
                .update({ role: "admin", password_hash: passwordHash, phone_verified: true })
                .eq("id", user.id)
                .select("*")
                .single();
              if (updatedUser) {
                user = updatedUser;
                valid = true;
              }
            }
          } else if (verifyConfiguredAdminCredentials(email, password)) {
            // Provision the configured admin record in Supabase if it does not exist yet
            let authUser = await findAuthUserByEmail(supabaseAdmin, email);
            if (!authUser) {
              const createdAuth = await supabaseAdmin.auth.admin.createUser({
                email,
                email_confirm: true,
                password,
                user_metadata: { role: "admin" },
              });
              authUser = createdAuth.data?.user ?? null;
            }

            if (authUser) {
              const passwordHash = hashAdminPassword(password);
              const { data: createdAppUser } = await supabaseAdmin
                .from("app_users")
                .insert({
                  id: `admin-${crypto.randomUUID().slice(0, 8)}`,
                  email,
                  full_name: "مدير النظام",
                  role: "admin",
                  auth_user_id: authUser.id,
                  phone_verified: true,
                  password_hash: passwordHash,
                })
                .select("*")
                .single();

              if (createdAppUser) {
                await supabaseAdmin
                  .from("user_roles")
                  .upsert({ user_id: authUser.id, role: "admin" }, { onConflict: "user_id,role" });
                user = createdAppUser;
                valid = true;
              }
            }
          }

          if (!user || !valid) {
            return json({ success: false, error: "بيانات الدخول غير صحيحة" }, 401);
          }

          const token_hash = await mintSessionToken(user);
          return json({
            success: true,
            token_hash,
            user: {
              id: user.id,
              fullName: user.full_name,
              name: user.full_name,
              email: user.email,
              phone: user.phone,
              national_id: user.national_id,
              role: user.role,
            },
          });
        } catch (err) {
          console.error("verify-login error:", err);
          return json({ success: false, error: "خطأ في الخادم" }, 500);
        }
      },
    },
  },
});
