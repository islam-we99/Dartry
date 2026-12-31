import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** True when both env vars are present. */
export const isSupabaseConfigured = Boolean(url && anonKey);

/**
 * Shared Supabase client.
 * If the env vars are missing we still create a client with a placeholder URL
 * so the app does not crash at import time; auth functions return a clear
 * Arabic error in that case.
 */
export const supabase = createClient(
  url || 'https://placeholder.supabase.co',
  anonKey || 'placeholder-anon-key'
);

export const SUPABASE_NOT_CONFIGURED_ERROR =
  'إعدادات السحابة مش موجودة. تأكد من وجود VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY في ملف البيئة أو في إعدادات فيركسل.';
