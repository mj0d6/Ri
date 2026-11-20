import test from "node:test";
import assert from "node:assert/strict";
import {
  CONFIGURED_ADMIN_EMAIL,
  isValidSupabaseConfig,
  signLocalAdminSession,
  verifyConfiguredAdminCredentials,
  verifyLocalAdminSession,
} from "./admin-credentials.server";

test("isValidSupabaseConfig rejects empty, placeholder, or non-URL values", () => {
  assert.equal(isValidSupabaseConfig("", ""), false);
  assert.equal(isValidSupabaseConfig("not-a-url", "some-key"), false);
  assert.equal(isValidSupabaseConfig("ftp://example.com", "some-key"), false);
  assert.equal(isValidSupabaseConfig("https://hknebtncaxtudthfanfd.supabase.co", "undefined"), false);
  assert.equal(isValidSupabaseConfig("https://hknebtncaxtudthfanfd.supabase.co", "sb_publishable_123"), true);
});

test("verifyConfiguredAdminCredentials accepts valid configured admin email and password", () => {
  assert.equal(
    verifyConfiguredAdminCredentials("rifanis@hotmail.com", "Mm@99887766"),
    true,
  );
  assert.equal(
    verifyConfiguredAdminCredentials("  Rifanis@Hotmail.com ", "Mm@99887766"),
    true,
  );
});

test("verifyConfiguredAdminCredentials rejects invalid email or password", () => {
  assert.equal(verifyConfiguredAdminCredentials("rifanis@hotmail.com", "Mm@99887765"), false);
  assert.equal(verifyConfiguredAdminCredentials("rifanis@hotmail.com", ""), false);
  assert.equal(verifyConfiguredAdminCredentials("other@hotmail.com", "Mm@99887766"), false);
  assert.equal(verifyConfiguredAdminCredentials("", "Mm@99887766"), false);
  assert.equal(verifyConfiguredAdminCredentials(null, null), false);
});

test("local admin session signing and verification enforces integrity and expiry", () => {
  const secret = "unit-test-secret";
  const now = 1_700_000_000_000;
  const token = signLocalAdminSession({ email: CONFIGURED_ADMIN_EMAIL, ttlMs: 60_000, nowMs: now }, secret);

  const valid = verifyLocalAdminSession(token, { secret, nowMs: now + 10_000 });
  assert.deepEqual(valid, {
    id: "admin-rifanis",
    email: "rifanis@hotmail.com",
    role: "admin",
    exp: now + 60_000,
  });

  // Expired
  assert.equal(verifyLocalAdminSession(token, { secret, nowMs: now + 60_000 }), null);

  // Tampered signature
  const tampered = `${token.slice(0, -1)}X`;
  assert.equal(verifyLocalAdminSession(tampered, { secret, nowMs: now + 10_000 }), null);

  // Wrong secret
  assert.equal(verifyLocalAdminSession(token, { secret: "wrong-secret", nowMs: now + 10_000 }), null);

  // Malformed
  assert.equal(verifyLocalAdminSession("not-a-token", { secret }), null);
  assert.equal(verifyLocalAdminSession(null, { secret }), null);
});
