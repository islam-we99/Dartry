import type { OwnerProfile, StorageResult } from '../types';
import { toEgyptE164 } from '../utils/phone';
import { isSupabaseConfigured, supabase, SUPABASE_NOT_CONFIGURED_ERROR } from '../db/supabase';

export interface OwnerAuthResult extends StorageResult<OwnerProfile> {
  /** True when the OTP was sent successfully. */
  sent?: boolean;
}

interface ProfileRow {
  id: string;
  name: string | null;
  business_name: string | null;
  created_at: string;
  updated_at: string;
}

const DEFAULT_BUSINESS_NAME = 'PC Trader Pro';
const INVALID_PHONE_ERROR = 'اكتب رقم تليفون مصري صح، زي 01012345678.';

function rowToProfile(row: ProfileRow, phone: string): OwnerProfile {
  return {
    id: row.id,
    phone,
    name: row.name ?? '',
    businessName: row.business_name || DEFAULT_BUSINESS_NAME,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Translates common Supabase Auth error messages into Arabic. */
function translateAuthError(message: string | undefined, fallback: string): string {
  const m = (message ?? '').toLowerCase();
  if (
    m.includes('invalid otp') ||
    m.includes('token has expired') ||
    m.includes('otp_expired') ||
    m.includes('expired')
  ) {
    return 'الكود غلط أو انتهت مدته. اطلب كود جديد وجرب تاني.';
  }
  if (m.includes('rate limit') || m.includes('too many') || m.includes('security')) {
    return 'محاولات كتير في وقت قصير. استنى شوية وجرب تاني.';
  }
  if (m.includes('invalid phone') || m.includes('phone number')) {
    return INVALID_PHONE_ERROR;
  }
  if (m.includes('sms') || m.includes('twilio') || m.includes('provider')) {
    return 'مقدرناش نبعت الكود دلوقتي. جرب تاني بعد شوية.';
  }
  if (m.includes('failed to fetch') || m.includes('network')) {
    return 'مش قادرين نوصل للسيرفر. اتأكد من الإنترنت وجرب تاني.';
  }
  return fallback;
}

/** Loads the profile row for the user, and creates it from sign-up data if it is missing. */
async function ensureProfile(userId: string, phone: string): Promise<OwnerAuthResult> {
  const existing = await supabase
    .from('profiles')
    .select('id, name, business_name, created_at, updated_at')
    .eq('id', userId)
    .maybeSingle();

  if (existing.error) {
    return {
      ok: false,
      error: translateAuthError(existing.error.message, 'مقدرناش نقرأ بيانات الحساب. جرب تاني.'),
    };
  }
  if (existing.data) {
    return { ok: true, data: rowToProfile(existing.data as ProfileRow, phone) };
  }

  // First sign-in after the OTP is confirmed: create the row.
  const { data: userData } = await supabase.auth.getUser();
  const meta = (userData.user?.user_metadata ?? {}) as { name?: string; business_name?: string };
  const inserted = await supabase
    .from('profiles')
    .insert({
      id: userId,
      name: (meta.name ?? '').trim() || phone,
      business_name: (meta.business_name ?? '').trim() || DEFAULT_BUSINESS_NAME,
    })
    .select('id, name, business_name, created_at, updated_at')
    .single();

  if (inserted.error) {
    return {
      ok: false,
      error: translateAuthError(inserted.error.message, 'مقدرناش نجهز بيانات الحساب. جرب تاني.'),
    };
  }
  return { ok: true, data: rowToProfile(inserted.data as ProfileRow, phone) };
}

/** Returns the logged-in owner, or null when there is no session. */
export async function getCurrentProfile(): Promise<OwnerAuthResult> {
  if (!isSupabaseConfigured) {
    return { ok: false, error: SUPABASE_NOT_CONFIGURED_ERROR };
  }
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      return { ok: false, error: translateAuthError(error.message, 'مقدرناش نتحقق من الجلسة. جرب تاني.') };
    }
    const user = data.session?.user;
    if (!user) {
      return { ok: true, data: undefined };
    }
    return await ensureProfile(user.id, user.phone ?? '');
  } catch {
    return { ok: false, error: 'مش قادرين نوصل للسيرفر. اتأكد من الإنترنت وجرب تاني.' };
  }
}

/** Sends a one-time SMS code to the phone number. Works for both new and existing users. */
export async function sendPhoneOtp(input: {
  phone: string;
  name?: string;
  businessName?: string;
}): Promise<OwnerAuthResult> {
  if (!isSupabaseConfigured) {
    return { ok: false, error: SUPABASE_NOT_CONFIGURED_ERROR };
  }

  const phone = toEgyptE164(input.phone);
  if (!phone) {
    return { ok: false, error: INVALID_PHONE_ERROR };
  }

  try {
    const { error } = await supabase.auth.signInWithOtp({
      phone,
      options: {
        shouldCreateUser: true,
        data: {
          name: (input.name ?? '').trim(),
          business_name: (input.businessName ?? '').trim() || DEFAULT_BUSINESS_NAME,
        },
      },
    });
    if (error) {
      return { ok: false, error: translateAuthError(error.message, 'مقدرناش نبعت الكود. جرب تاني.') };
    }
    return { ok: true, sent: true, data: undefined };
  } catch {
    return { ok: false, error: 'مش قادرين نوصل للسيرفر. اتأكد من الإنترنت وجرب تاني.' };
  }
}

/** Checks the SMS code and signs the owner in. */
export async function verifyPhoneOtp(input: {
  phone: string;
  code: string;
}): Promise<OwnerAuthResult> {
  if (!isSupabaseConfigured) {
    return { ok: false, error: SUPABASE_NOT_CONFIGURED_ERROR };
  }

  const phone = toEgyptE164(input.phone);
  if (!phone) {
    return { ok: false, error: INVALID_PHONE_ERROR };
  }
  const token = input.code.replace(/\D/g, '');
  if (!token) {
    return { ok: false, error: 'اكتب الكود اللي وصلك في الرسالة.' };
  }

  try {
    const { data, error } = await supabase.auth.verifyOtp({ phone, token, type: 'sms' });
    if (error) {
      return { ok: false, error: translateAuthError(error.message, 'الكود مش صح. جرب تاني.') };
    }
    if (!data.user) {
      return { ok: false, error: 'مقدرناش نأكد الكود. جرب تاني.' };
    }
    return await ensureProfile(data.user.id, phone);
  } catch {
    return { ok: false, error: 'مش قادرين نوصل للسيرفر. اتأكد من الإنترنت وجرب تاني.' };
  }
}

export async function signOutOwner(): Promise<void> {
  try {
    await supabase.auth.signOut();
  } catch {
    // Signing out locally is enough even if the network call fails.
  }
}

export async function updateOwnerDetails(input: {
  name: string;
  businessName: string;
}): Promise<OwnerAuthResult> {
  if (!isSupabaseConfigured) {
    return { ok: false, error: SUPABASE_NOT_CONFIGURED_ERROR };
  }
  const name = input.name.trim();
  if (!name) {
    return { ok: false, error: 'اكتب اسمك الأول قبل الحفظ.' };
  }

  try {
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      return { ok: false, error: 'مفيش حساب مسجل الدخول حاليًا.' };
    }
    const updated = await supabase
      .from('profiles')
      .update({
        name,
        business_name: input.businessName.trim() || DEFAULT_BUSINESS_NAME,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userData.user.id)
      .select('id, name, business_name, created_at, updated_at')
      .single();

    if (updated.error) {
      return { ok: false, error: translateAuthError(updated.error.message, 'مقدرناش نحفظ التعديلات. جرب تاني.') };
    }
    return { ok: true, data: rowToProfile(updated.data as ProfileRow, userData.user.phone ?? '') };
  } catch {
    return { ok: false, error: 'مش قادرين نوصل للسيرفر. اتأكد من الإنترنت وجرب تاني.' };
  }
}
