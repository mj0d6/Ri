export function isNewSupabaseApiKey(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.startsWith('sb_publishable_') || trimmed.startsWith('sb_secret_');
}

export function isSecretSupabaseApiKey(value: string): boolean {
  return value.trim().startsWith('sb_secret_');
}

/**
 * Wraps fetch for Supabase clients so modern opaque API keys (`sb_publishable_*`,
 * `sb_secret_*`) are always sent via `apikey` and never forwarded as `Authorization: Bearer ...`,
 * while preserving genuine user JWT bearer headers (e.g., `auth.getUser(token)` or user RLS sessions).
 */
export function createSupabaseFetch(
  supabaseKey: string,
  baseFetch: typeof fetch = fetch,
): typeof fetch {
  const normalizedKey = supabaseKey.trim();
  const isNewKey = isNewSupabaseApiKey(normalizedKey);

  return (input, init) => {
    const headers = new Headers(
      typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined,
    );

    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    }

    if (isNewKey) {
      const auth = headers.get('Authorization')?.trim();
      if (auth && /^bearer\s+/i.test(auth)) {
        const bearerToken = auth.replace(/^bearer\s+/i, '').trim();
        if (bearerToken === normalizedKey || isNewSupabaseApiKey(bearerToken)) {
          headers.delete('Authorization');
        }
      }
    }

    headers.set('apikey', normalizedKey);
    return baseFetch(input, { ...init, headers });
  };
}
