import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSupabaseFetch,
  isNewSupabaseApiKey,
  isSecretSupabaseApiKey,
} from './key-helpers';

test('recognizes sb_secret_ and sb_publishable_ formats and rejects legacy JWTs', () => {
  assert.equal(isNewSupabaseApiKey('sb_secret_abc123'), true);
  assert.equal(isNewSupabaseApiKey('  sb_publishable_xyz  '), true);
  assert.equal(isNewSupabaseApiKey('eyJhbGciOiJIUzI1NiJ9.payload.sig'), false);

  assert.equal(isSecretSupabaseApiKey('sb_secret_abc123'), true);
  assert.equal(isSecretSupabaseApiKey('sb_publishable_xyz'), false);
});

test('createSupabaseFetch strips Bearer sb_secret_ while setting apikey header', async () => {
  const secretKey = 'sb_secret_example_test_value';
  let capturedHeaders: Headers | undefined;

  const wrappedFetch = createSupabaseFetch(secretKey, async (_input, init) => {
    capturedHeaders = new Headers(init?.headers);
    return new Response('{}', { status: 200 });
  });

  await wrappedFetch('https://hknebtncaxtudthfanfd.supabase.co/auth/v1/admin/users', {
    headers: {
      Authorization: `Bearer ${secretKey}`,
    },
  });

  assert.equal(capturedHeaders?.get('apikey'), secretKey);
  assert.equal(capturedHeaders?.has('Authorization'), false);
});

test('createSupabaseFetch preserves genuine user JWT Authorization alongside sb_secret_ apikey', async () => {
  const secretKey = 'sb_secret_example_test_value';
  const userJwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyLTEifQ.signature';
  let capturedHeaders: Headers | undefined;

  const wrappedFetch = createSupabaseFetch(` ${secretKey} `, async (_input, init) => {
    capturedHeaders = new Headers(init?.headers);
    return new Response('{}', { status: 200 });
  });

  await wrappedFetch('https://hknebtncaxtudthfanfd.supabase.co/auth/v1/user', {
    headers: {
      Authorization: `Bearer ${userJwt}`,
    },
  });

  assert.equal(capturedHeaders?.get('apikey'), secretKey);
  assert.equal(capturedHeaders?.get('Authorization'), `Bearer ${userJwt}`);
});

test('createSupabaseFetch strips Bearer sb_publishable_ key from Authorization header', async () => {
  const pubKey = 'sb_publishable_example_test_value';
  let capturedHeaders: Headers | undefined;

  const wrappedFetch = createSupabaseFetch(pubKey, async (_input, init) => {
    capturedHeaders = new Headers(init?.headers);
    return new Response('{}', { status: 200 });
  });

  await wrappedFetch('https://hknebtncaxtudthfanfd.supabase.co/rest/v1/app_users', {
    headers: {
      authorization: `bearer ${pubKey}`,
    },
  });

  assert.equal(capturedHeaders?.get('apikey'), pubKey);
  assert.equal(capturedHeaders?.has('Authorization'), false);
});
