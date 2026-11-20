export const EXPECTED_PROJECT_REF = "hknebtncaxtudthfanfd";
export const LEGACY_PROJECT_REF = "qyxfaeqaayaetfmehedz";

export interface ExistingAdminRole {
  user_id: string;
}

export interface ExistingAdminUser {
  id: string;
  email: string | null;
  auth_user_id: string | null;
}

export type EligibilityResult =
  | { allowed: true; adminEmail: string }
  | {
      allowed: false;
      reason:
        | "admin_email_not_configured"
        | "email_mismatch"
        | "admin_already_exists";
      message: string;
    };

export function normalizeEmail(value?: string | null): string | null {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return null;
  }
  return normalized;
}

export function isLegacySupabaseUrl(url?: string | null): boolean {
  if (!url) return false;
  return url.toLowerCase().includes(LEGACY_PROJECT_REF);
}

export function validateAdminPassword(
  password: string,
): { ok: true } | { ok: false; error: string } {
  const trimmed = password.trim();
  if (trimmed.length < 10) {
    return {
      ok: false,
      error: "كلمة المرور يجب أن لا تقل عن 10 أحرف",
    };
  }
  if (trimmed !== password) {
    return {
      ok: false,
      error: "كلمة المرور يجب أن لا تبدأ أو تنتهي بمسافات",
    };
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return {
      ok: false,
      error: "كلمة المرور يجب أن تحتوي على أحرف وأرقام على الأقل",
    };
  }
  return { ok: true };
}

/**
 * Enforces the "first-admin-only" security invariant:
 * - Requires a valid server-configured ADMIN_EMAIL.
 * - Rejects if the requested email (when supplied) differs from ADMIN_EMAIL.
 * - Rejects if ANY other user already holds role='admin' in app_users or user_roles.
 * - Allows idempotent re-run ONLY when no other admin exists and the only admin
 *   record (if any) belongs to the exact same configured ADMIN_EMAIL.
 */
export function evaluateFirstAdminEligibility(params: {
  configuredAdminEmail: string | null;
  requestedEmail?: string | null;
  existingAdminRoles: ExistingAdminRole[];
  existingAdminUsers: ExistingAdminUser[];
}): EligibilityResult {
  const configured = normalizeEmail(params.configuredAdminEmail);
  if (!configured) {
    return {
      allowed: false,
      reason: "admin_email_not_configured",
      message: "متغير ADMIN_EMAIL غير مضبوط أو غير صالح على الخادم.",
    };
  }

  if (params.requestedEmail !== undefined && params.requestedEmail !== null) {
    const requested = normalizeEmail(params.requestedEmail);
    if (!requested || requested !== configured) {
      return {
        allowed: false,
        reason: "email_mismatch",
        message: "البريد المطلوب لا يطابق ADMIN_EMAIL المعتمد على الخادم.",
      };
    }
  }

  const foreignAdminUser = params.existingAdminUsers.find((u) => {
    const email = normalizeEmail(u.email);
    return email !== configured;
  });

  if (foreignAdminUser) {
    return {
      allowed: false,
      reason: "admin_already_exists",
      message: "يوجد حساب مدير مختلف مسبقاً. تهيئة المدير الأول مقتصرة على مدير واحد فقط.",
    };
  }

  const matchingAdminUsers = params.existingAdminUsers.filter(
    (u) => normalizeEmail(u.email) === configured,
  );
  const matchingAuthIds = new Set(
    matchingAdminUsers
      .map((u) => u.auth_user_id)
      .filter((id): id is string => Boolean(id)),
  );

  if (params.existingAdminRoles.length > 0) {
    if (matchingAdminUsers.length === 0) {
      return {
        allowed: false,
        reason: "admin_already_exists",
        message: "يوجد دور admin مسجل مسبقاً لمستخدم آخر في user_roles.",
      };
    }
    const foreignRole = params.existingAdminRoles.find(
      (r) => !matchingAuthIds.has(r.user_id),
    );
    if (foreignRole) {
      return {
        allowed: false,
        reason: "admin_already_exists",
        message: "يوجد مستخدم آخر لديه صلاحية admin في جدول user_roles.",
      };
    }
  }

  return { allowed: true, adminEmail: configured };
}
