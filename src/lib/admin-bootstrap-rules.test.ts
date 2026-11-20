import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluateFirstAdminEligibility,
  isLegacySupabaseUrl,
  normalizeEmail,
  validateAdminPassword,
} from "./admin-bootstrap-rules";

test("normalizeEmail trims, lowercases, and rejects invalid emails", () => {
  assert.equal(normalizeEmail("  Rifanis@Hotmail.com "), "rifanis@hotmail.com");
  assert.equal(normalizeEmail(""), null);
  assert.equal(normalizeEmail("not-an-email"), null);
});

test("isLegacySupabaseUrl catches legacy project URL", () => {
  assert.equal(isLegacySupabaseUrl("https://qyxfaeqaayaetfmehedz.supabase.co"), true);
  assert.equal(isLegacySupabaseUrl("https://hknebtncaxtudthfanfd.supabase.co"), false);
});

test("evaluateFirstAdminEligibility blocks missing ADMIN_EMAIL and mismatched emails", () => {
  const missing = evaluateFirstAdminEligibility({
    configuredAdminEmail: null,
    existingAdminRoles: [],
    existingAdminUsers: [],
  });
  assert.equal(missing.allowed, false);
  if (!missing.allowed) assert.equal(missing.reason, "admin_email_not_configured");

  const mismatch = evaluateFirstAdminEligibility({
    configuredAdminEmail: "rifanis@hotmail.com",
    requestedEmail: "other@example.com",
    existingAdminRoles: [],
    existingAdminUsers: [],
  });
  assert.equal(mismatch.allowed, false);
  if (!mismatch.allowed) assert.equal(mismatch.reason, "email_mismatch");
});

test("evaluateFirstAdminEligibility blocks promotion when another admin already exists", () => {
  const foreignUser = evaluateFirstAdminEligibility({
    configuredAdminEmail: "rifanis@hotmail.com",
    existingAdminRoles: [],
    existingAdminUsers: [
      { id: "admin-0", email: "someone@example.com", auth_user_id: "uuid-0" },
    ],
  });
  assert.equal(foreignUser.allowed, false);
  if (!foreignUser.allowed) assert.equal(foreignUser.reason, "admin_already_exists");

  const foreignRole = evaluateFirstAdminEligibility({
    configuredAdminEmail: "rifanis@hotmail.com",
    existingAdminRoles: [{ user_id: "other-auth-id" }],
    existingAdminUsers: [
      { id: "admin-1", email: "rifanis@hotmail.com", auth_user_id: "my-auth-id" },
    ],
  });
  assert.equal(foreignRole.allowed, false);
  if (!foreignRole.allowed) assert.equal(foreignRole.reason, "admin_already_exists");
});

test("evaluateFirstAdminEligibility allows clean bootstrap and idempotent re-run for same ADMIN_EMAIL", () => {
  const clean = evaluateFirstAdminEligibility({
    configuredAdminEmail: "Rifanis@Hotmail.com",
    existingAdminRoles: [],
    existingAdminUsers: [],
  });
  assert.deepEqual(clean, { allowed: true, adminEmail: "rifanis@hotmail.com" });

  const idempotent = evaluateFirstAdminEligibility({
    configuredAdminEmail: "rifanis@hotmail.com",
    requestedEmail: "rifanis@hotmail.com",
    existingAdminRoles: [{ user_id: "auth-uuid-1" }],
    existingAdminUsers: [
      { id: "admin-1", email: "rifanis@hotmail.com", auth_user_id: "auth-uuid-1" },
    ],
  });
  assert.deepEqual(idempotent, { allowed: true, adminEmail: "rifanis@hotmail.com" });
});

test("validateAdminPassword enforces minimum strength rules", () => {
  assert.equal(validateAdminPassword("short1").ok, false);
  assert.equal(validateAdminPassword("onlylettersonly").ok, false);
  assert.equal(validateAdminPassword(" StrongPass123").ok, false);
  assert.equal(validateAdminPassword("RifanisAdmin#2026").ok, true);
});
