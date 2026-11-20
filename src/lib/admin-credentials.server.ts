// Server-only admin credential verification and local preview session signing.
// Never import this module from browser/client files.
import bcrypt from "bcryptjs";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { normalizeEmail } from "./admin-bootstrap-rules";

export const CONFIGURED_ADMIN_EMAIL = "rifanis@hotmail.com";

// Bcrypt hash of the configured admin password (plaintext is never stored in source).
const CONFIGURED_ADMIN_PASSWORD_HASH =
  "$2b$10$wab.RMQO7TyCwdMGJybk/.iJvGivAcD1iEqKE8jat.mXGmEn3yHHG";

export const LOCAL_ADMIN_COOKIE_NAME = "rf_admin_session";
const DEFAULT_SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export interface LocalAdminSession {
  id: string;
  email: string;
  role: "admin";
  exp: number;
}

export function isValidSupabaseConfig(url?: string | null, key?: string | null): boolean {
  const trimmedUrl = url?.trim() || "";
  const trimmedKey = key?.trim() || "";
  if (!trimmedUrl || !trimmedKey) return false;
  if (trimmedKey === "undefined" || trimmedKey === "null") return false;
  try {
    const parsed = new URL(trimmedUrl);
    return (parsed.protocol === "https:" || parsed.protocol === "http:") && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function isSupabaseServerConfigured(): boolean {
  return isValidSupabaseConfig(
    process.env["SUPABASE_URL"],
    process.env["SUPABASE_SERVICE_ROLE_KEY"],
  );
}

export function verifyConfiguredAdminCredentials(
  emailInput?: string | null,
  passwordInput?: string | null,
): boolean {
  const normalized = normalizeEmail(emailInput);
  if (!normalized || !passwordInput) return false;
  if (normalized !== CONFIGURED_ADMIN_EMAIL) return false;
  return bcrypt.compareSync(passwordInput, CONFIGURED_ADMIN_PASSWORD_HASH);
}

export function hashAdminPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

function getSigningSecret(overrideSecret?: string): string {
  if (overrideSecret?.trim()) return overrideSecret.trim();
  const envSecret =
    process.env["SESSION_SECRET"]?.trim() ||
    process.env["ADMIN_BOOTSTRAP_SECRET"]?.trim() ||
    process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim();
  if (envSecret) return envSecret;

  return createHash("sha256")
    .update(`${CONFIGURED_ADMIN_PASSWORD_HASH}|${process.cwd()}`)
    .digest("hex");
}

function signPayload(encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret).update(encodedPayload, "utf8").digest("base64url");
}

export function signLocalAdminSession(
  params?: { email?: string; ttlMs?: number; nowMs?: number },
  secret?: string,
): string {
  const now = params?.nowMs ?? Date.now();
  const ttl = params?.ttlMs ?? DEFAULT_SESSION_TTL_MS;
  const payload: LocalAdminSession = {
    id: "admin-rifanis",
    email: normalizeEmail(params?.email) || CONFIGURED_ADMIN_EMAIL,
    role: "admin",
    exp: now + ttl,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signPayload(encoded, getSigningSecret(secret));
  return `${encoded}.${sig}`;
}

export function verifyLocalAdminSession(
  token?: string | null,
  options?: { secret?: string; nowMs?: number },
): LocalAdminSession | null {
  if (!token || typeof token !== "string") return null;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;

  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig || sig.includes(".")) return null;

  const expectedSig = signPayload(encoded, getSigningSecret(options?.secret));
  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Partial<LocalAdminSession>;
    const now = options?.nowMs ?? Date.now();
    if (
      !parsed ||
      parsed.role !== "admin" ||
      typeof parsed.id !== "string" ||
      typeof parsed.email !== "string" ||
      typeof parsed.exp !== "number" ||
      parsed.exp <= now
    ) {
      return null;
    }
    return {
      id: parsed.id,
      email: parsed.email,
      role: "admin",
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function readCookieFromRequest(request: Request, name: string): string | null {
  const raw = request.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      try {
        return decodeURIComponent(part.slice(eqIdx + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function buildLocalAdminSetCookie(token: string, request: Request): string {
  const isHttps =
    request.url.startsWith("https://") ||
    request.headers.get("x-forwarded-proto") === "https";
  const attrs = [
    `${LOCAL_ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=86400",
    ...(isHttps ? ["Secure"] : []),
  ];
  return attrs.join("; ");
}

export function buildLocalAdminClearCookie(request: Request): string {
  const isHttps =
    request.url.startsWith("https://") ||
    request.headers.get("x-forwarded-proto") === "https";
  const attrs = [
    `${LOCAL_ADMIN_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
    ...(isHttps ? ["Secure"] : []),
  ];
  return attrs.join("; ");
}
