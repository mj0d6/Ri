// Server-only first-admin bootstrap orchestration and readiness diagnostics.
// Never import this module from browser/client files.
import bcrypt from "bcryptjs";
import {
  evaluateFirstAdminEligibility,
  isLegacySupabaseUrl,
  normalizeEmail,
  validateAdminPassword,
} from "./admin-bootstrap-rules";

type AdminClient = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];

export interface BootstrapStatus {
  supabaseConfigured: boolean;
  isStandaloneProject: boolean;
  supabaseHost: string | null;
  adminEmailConfigured: boolean;
  migrationsReady: boolean;
  missingObjects: string[];
  firstAdminExists: boolean;
  firstAdminLinkedToAuth: boolean;
  firstAdminHasAdminRole: boolean;
  firstAdminHasPasswordHash: boolean;
  schemaError?: string;
}

export type BootstrapResult =
  | {
      ok: true;
      createdAuthUser: boolean;
      createdAppUser: boolean;
      assignedAdminRole: boolean;
      passwordSet: boolean;
      hasPasswordHash: boolean;
      status: BootstrapStatus;
    }
  | {
      ok: false;
      statusCode: number;
      reason:
        | "supabase_not_configured"
        | "legacy_supabase_blocked"
        | "admin_email_not_configured"
        | "email_mismatch"
        | "migrations_not_applied"
        | "admin_already_exists"
        | "invalid_password"
        | "bootstrap_failed";
      message: string;
      status?: BootstrapStatus;
    };

function isMissingSchemaObjectError(err: { code?: string | null; message?: string | null } | null): boolean {
  if (!err) return false;
  const code = err.code ?? "";
  const msg = (err.message ?? "").toLowerCase();
  return (
    code === "PGRST205" ||
    code === "PGRST202" ||
    code === "42P01" ||
    code === "42883" ||
    msg.includes("could not find the table") ||
    msg.includes("could not find the function") ||
    msg.includes("does not exist")
  );
}

async function getAdmin(): Promise<AdminClient> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function findAuthUserByEmail(admin: AdminClient, email: string) {
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error || !data?.users?.length) return null;
    const hit = data.users.find((u) => (u.email || "").toLowerCase() === email);
    if (hit) return hit;
    if (data.users.length < 200) return null;
  }
  return null;
}

function getSupabaseEnvMeta() {
  const url = process.env["SUPABASE_URL"]?.trim() || "";
  const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim() || "";
  let host: string | null = null;
  try {
    if (url) host = new URL(url).host;
  } catch {
    host = null;
  }
  return {
    configured: Boolean(host && serviceKey && serviceKey !== "undefined" && serviceKey !== "null"),
    isLegacy: isLegacySupabaseUrl(url),
    host,
  };
}

export async function getAdminBootstrapStatus(): Promise<BootstrapStatus> {
  const envMeta = getSupabaseEnvMeta();
  const configuredAdminEmail = normalizeEmail(process.env["ADMIN_EMAIL"]);

  const base: BootstrapStatus = {
    supabaseConfigured: envMeta.configured,
    isStandaloneProject: envMeta.configured && !envMeta.isLegacy,
    supabaseHost: envMeta.host,
    adminEmailConfigured: Boolean(configuredAdminEmail),
    migrationsReady: false,
    missingObjects: [],
    firstAdminExists: false,
    firstAdminLinkedToAuth: false,
    firstAdminHasAdminRole: false,
    firstAdminHasPasswordHash: false,
  };

  if (!envMeta.configured || envMeta.isLegacy) {
    return base;
  }

  const admin = await getAdmin();
  const missingObjects: string[] = [];

  const [appUsersCheck, userRolesCheck, verifyPwCheck] = await Promise.all([
    admin.from("app_users").select("id, email, role, auth_user_id, password_hash").eq("role", "admin"),
    admin.from("user_roles").select("user_id, role").eq("role", "admin"),
    admin.rpc("verify_password", { input_password: "probe", stored_hash: "$2a$06$invalidinvalidinvalidin" }),
  ]);

  if (isMissingSchemaObjectError(appUsersCheck.error)) missingObjects.push("public.app_users");
  if (isMissingSchemaObjectError(userRolesCheck.error)) missingObjects.push("public.user_roles");
  if (isMissingSchemaObjectError(verifyPwCheck.error)) missingObjects.push("public.verify_password");

  const firstSchemaErr = appUsersCheck.error || userRolesCheck.error || verifyPwCheck.error;

  if (missingObjects.length > 0) {
    return {
      ...base,
      migrationsReady: false,
      missingObjects,
      schemaError: firstSchemaErr?.message,
    };
  }

  const adminUsers = appUsersCheck.data || [];
  const adminRoles = userRolesCheck.data || [];
  const matchingAdmin = configuredAdminEmail
    ? adminUsers.find((u) => normalizeEmail(u.email) === configuredAdminEmail)
    : adminUsers[0];

  const hasRole = Boolean(
    matchingAdmin?.auth_user_id &&
      adminRoles.some((r) => r.user_id === matchingAdmin.auth_user_id),
  );

  return {
    ...base,
    migrationsReady: true,
    missingObjects: [],
    firstAdminExists: Boolean(matchingAdmin),
    firstAdminLinkedToAuth: Boolean(matchingAdmin?.auth_user_id),
    firstAdminHasAdminRole: hasRole,
    firstAdminHasPasswordHash: Boolean(matchingAdmin?.password_hash),
  };
}

export async function bootstrapFirstAdmin(options?: {
  requestedEmail?: string | null;
  initialPassword?: string | null;
}): Promise<BootstrapResult> {
  const envMeta = getSupabaseEnvMeta();
  if (!envMeta.configured) {
    return {
      ok: false,
      statusCode: 500,
      reason: "supabase_not_configured",
      message: "متغيرات SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY غير مضبوطة على الخادم.",
    };
  }
  if (envMeta.isLegacy) {
    return {
      ok: false,
      statusCode: 400,
      reason: "legacy_supabase_blocked",
      message: "تم منع العملية لأن عنوان Supabase يشير إلى المشروع القديم.",
    };
  }

  const status = await getAdminBootstrapStatus();
  if (!status.migrationsReady) {
    return {
      ok: false,
      statusCode: 412,
      reason: "migrations_not_applied",
      message: `جداول/دوال قاعدة البيانات غير مطبّقة بعد في Supabase الجديد: ${status.missingObjects.join(", ")}`,
      status,
    };
  }

  const admin = await getAdmin();
  const configuredAdminEmail = normalizeEmail(process.env["ADMIN_EMAIL"]);

  const [{ data: existingAdminUsers, error: usersErr }, { data: existingAdminRoles, error: rolesErr }] =
    await Promise.all([
      admin.from("app_users").select("id, email, auth_user_id").eq("role", "admin"),
      admin.from("user_roles").select("user_id").eq("role", "admin"),
    ]);

  if (usersErr || rolesErr) {
    return {
      ok: false,
      statusCode: 500,
      reason: "bootstrap_failed",
      message: usersErr?.message || rolesErr?.message || "تعذر فحص حالة المدير في قاعدة البيانات.",
      status,
    };
  }

  const eligibility = evaluateFirstAdminEligibility({
    configuredAdminEmail,
    requestedEmail: options?.requestedEmail,
    existingAdminRoles: existingAdminRoles || [],
    existingAdminUsers: existingAdminUsers || [],
  });

  if (!eligibility.allowed) {
    return {
      ok: false,
      statusCode: eligibility.reason === "admin_already_exists" ? 409 : 400,
      reason: eligibility.reason,
      message: eligibility.message,
      status,
    };
  }

  if (options?.initialPassword) {
    const pwCheck = validateAdminPassword(options.initialPassword);
    if (!pwCheck.ok) {
      return {
        ok: false,
        statusCode: 400,
        reason: "invalid_password",
        message: pwCheck.error,
        status,
      };
    }
  }

  const adminEmail = eligibility.adminEmail;

  // 1. Ensure Supabase Auth user exists (never assign a hardcoded password)
  let authUser = await findAuthUserByEmail(admin, adminEmail);
  let createdAuthUser = false;

  if (!authUser) {
    const created = await admin.auth.admin.createUser({
      email: adminEmail,
      email_confirm: true,
      ...(options?.initialPassword ? { password: options.initialPassword } : {}),
      user_metadata: { role: "admin" },
    });
    if (created.error || !created.data?.user) {
      return {
        ok: false,
        statusCode: 500,
        reason: "bootstrap_failed",
        message: created.error?.message || "تعذر إنشاء حساب المدير في Supabase Auth.",
        status,
      };
    }
    authUser = created.data.user;
    createdAuthUser = true;
  } else if (options?.initialPassword) {
    const upd = await admin.auth.admin.updateUserById(authUser.id, {
      password: options.initialPassword,
      email_confirm: true,
    });
    if (upd.error) {
      return {
        ok: false,
        statusCode: 500,
        reason: "bootstrap_failed",
        message: upd.error.message || "تعذر تحديث كلمة مرور المدير في Supabase Auth.",
        status,
      };
    }
  }

  // 2. Ensure app_users record exists and is linked exclusively for ADMIN_EMAIL
  const { data: existingProfile } = await admin
    .from("app_users")
    .select("id, email, role, auth_user_id, password_hash")
    .eq("email", adminEmail)
    .maybeSingle();

  let createdAppUser = false;
  let passwordSet = false;
  let passwordHashToStore: string | undefined;

  if (options?.initialPassword && !existingProfile?.password_hash) {
    passwordHashToStore = bcrypt.hashSync(options.initialPassword, 10);
    passwordSet = true;
  }

  if (!existingProfile) {
    const adminId = `admin-${crypto.randomUUID().slice(0, 8)}`;
    const { error: insertErr } = await admin.from("app_users").insert({
      id: adminId,
      email: adminEmail,
      full_name: "مدير النظام",
      role: "admin",
      auth_user_id: authUser.id,
      phone_verified: true,
      ...(passwordHashToStore ? { password_hash: passwordHashToStore } : {}),
    });
    if (insertErr) {
      return {
        ok: false,
        statusCode: 500,
        reason: "bootstrap_failed",
        message: insertErr.message || "تعذر إنشاء سجل المدير في جدول app_users.",
        status,
      };
    }
    createdAppUser = true;
  } else {
    const patch: {
      role?: string;
      auth_user_id?: string;
      password_hash?: string;
    } = {};
    if (existingProfile.role !== "admin") patch.role = "admin";
    if (existingProfile.auth_user_id !== authUser.id) patch.auth_user_id = authUser.id;
    if (passwordHashToStore) patch.password_hash = passwordHashToStore;

    if (Object.keys(patch).length > 0) {
      const { error: updateErr } = await admin
        .from("app_users")
        .update(patch)
        .eq("id", existingProfile.id);
      if (updateErr) {
        return {
          ok: false,
          statusCode: 500,
          reason: "bootstrap_failed",
          message: updateErr.message || "تعذر ربط سجل المدير في جدول app_users.",
          status,
        };
      }
    }
  }

  // 3. Ensure user_roles row ('admin') exists for authUser.id only
  const { error: roleErr } = await admin
    .from("user_roles")
    .upsert({ user_id: authUser.id, role: "admin" }, { onConflict: "user_id,role" });

  if (roleErr) {
    return {
      ok: false,
      statusCode: 500,
      reason: "bootstrap_failed",
      message: roleErr.message || "تعذر ربط دور admin في جدول user_roles.",
      status,
    };
  }

  const finalStatus = await getAdminBootstrapStatus();
  return {
    ok: true,
    createdAuthUser,
    createdAppUser,
    assignedAdminRole: true,
    passwordSet,
    hasPasswordHash: finalStatus.firstAdminHasPasswordHash,
    status: finalStatus,
  };
}
