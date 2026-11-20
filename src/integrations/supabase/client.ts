import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';
import { createSupabaseFetch } from './key-helpers';

function readClientSupabaseEnv() {
  const procEnv = typeof process !== 'undefined' ? process.env : undefined;
  const url = (import.meta.env['VITE_SUPABASE_URL'] || procEnv?.['SUPABASE_URL'] || '').trim();
  const key = (
    import.meta.env['VITE_SUPABASE_PUBLISHABLE_KEY'] ||
    procEnv?.['SUPABASE_PUBLISHABLE_KEY'] ||
    ''
  ).trim();
  return { url, key };
}

export function isSupabaseClientConfigured(): boolean {
  const { url, key } = readClientSupabaseEnv();
  if (!url || !key || key === 'undefined' || key === 'null') return false;
  try {
    const parsed = new URL(url);
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function createSupabaseClient() {
  const { url: SUPABASE_URL, key: SUPABASE_PUBLISHABLE_KEY } = readClientSupabaseEnv();

  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    const missing = [
      ...(!SUPABASE_URL ? ['VITE_SUPABASE_URL / SUPABASE_URL'] : []),
      ...(!SUPABASE_PUBLISHABLE_KEY ? ['VITE_SUPABASE_PUBLISHABLE_KEY / SUPABASE_PUBLISHABLE_KEY'] : []),
    ];
    const message = `Missing Supabase environment variable(s): ${missing.join(', ')}. Configure them in Secrets or .env.`;
    console.error(`[Supabase] ${message}`);
    throw new Error(message);
  }

  return createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    global: {
      fetch: createSupabaseFetch(SUPABASE_PUBLISHABLE_KEY),
    },
    auth: {
      storage: typeof window !== 'undefined' ? window.localStorage : undefined,
      persistSession: true,
      autoRefreshToken: true,
    },
  });
}

let _supabase: ReturnType<typeof createSupabaseClient> | undefined;

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";
export const supabase = new Proxy({} as ReturnType<typeof createSupabaseClient>, {
  get(_, prop, receiver) {
    if (!_supabase) _supabase = createSupabaseClient();
    return Reflect.get(_supabase, prop, receiver);
  },
});

