import type { OwnerProfile, StorageResult } from '../types';
import { validatePassword } from '../utils/validation';
import { isSupabaseConfigured, supabase, SUPABASE_NOT_CONFIGURED_ERROR } from '../db/supabase';

export interface OwnerAuthResult extends StorageResult<OwnerProfile> {
  /** True when sign-up succeeded but the user must confirm the email first. */
  needsConfirmation?: boolean;
}

interface ProfileRow {
  id: string;
  name: string | null;
  business_name: string | null;
  created_at: string;
  updated_at: string;
}

const DEFAULT_BUSINESS_NAME = 'PC Trader Pro';

function rowToProfile(row: ProfileRow, email: string): OwnerProfile {
  return {
    id: row.id,
    email,
    name: row.name ?? '',
    businessName: row.business_name || DEFAULT_BUSINESS_NAME,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function validateEmail(email: string): string | null {
  if (!email) {
    return 'اكتب الإيميل الأول.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'الإيميل مش شكله صح. اكتبه زي المثال: name@example.com';
  }
  return null;
}

/** Translates common Supabase Auth error messages into Arabic. */
function translateAuthError(message: string | undefined, fallback: string): string {
  const m = (message ?? '').toLowerCase();
  if (m.includes('invalid login credentials')) {
    return 'الإيميل أو كلمة المرور غير صحيحة. تأكد من الكتابة وجرب تاني.';
  }
  if (m.includes('email not confirmed')) {
    return 'الإيميل لسه مش متأكد. افتح الإيميل واضغط على لينك التأكيد، وبعدها سجل الدخول.';
  }
  if (m.includes('already registered') || m.includes('already been registered')) {
    return 'الإيميل ده متسجل قبل كده. سجل الدخول بيه أو استخدم إيميل تاني.';
  }
  if (m.includes('password should be')) {
    return 'كلمة المرور قصيرة. لازم تكون 6 حروف على الأقل.';
  }
  if (m.includes('rate limit') || m.includes('too many')) {
    return 'محاولات كتير في وقت قصير. استنى شوية وجرب تاني.';
  }
  if (m.includes('failed to fetch') || m.includes('network')) {
    return 'مش قادرين نوصل للسيرفر. اتأكد من الإنترنت وجرب تاني.';
  }
  return fallback;
}

/** Loads the profile row for the user, and creates it from sign-up data if it is missing. */
async function ensureProfile(userId: string, email: string): Promise<OwnerAuthResult> {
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
    return { ok: true, data: rowToProfile(existing.data as ProfileRow, email) };
  }

  // First sign-in after sign-up (for example after email confirmation): create the row.
  const { data: userData } = await supabase.auth.getUser();
  const meta = (userData.user?.user_metadata ?? {}) as { name?: string; business_name?: string };
  const inserted = await supabase
    .from('profiles')
    .insert({
      id: userId,
      name: (meta.name ?? '').trim(),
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
  return { ok: true, data: rowToProfile(inserted.data as ProfileRow, email) };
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
    return await ensureProfile(user.id, user.email ?? '');
  } catch {
    return { ok: false, error: 'مش قادرين نوصل للسيرفر. اتأكد من الإنترنت وجرب تاني.' };
  }
}

export async function createOwnerAccount(input: {
  name: string;
  businessName: string;
  email: string;
  password: string;
  confirmPassword: string;
}): Promise<OwnerAuthResult> {
  if (!isSupabaseConfigured) {
    return { ok: false, error: SUPABASE_NOT_CONFIGURED_ERROR };
  }

  const name = input.name.trim();
  const businessName = input.businessName.trim() || DEFAULT_BUSINESS_NAME;
  const email = input.email.trim().toLowerCase();

  if (!name) {
    return { ok: false, error: 'اكتب اسمك الأول عشان نعمل حسابك.' };
  }
  const emailErr = validateEmail(email);
  if (emailErr) {
    return { ok: false, error: emailErr };
  }
  const pwdErr = validatePassword(input.password);
  if (pwdErr) {
    return { ok: false, error: pwdErr };
  }
  if (input.password !== input.confirmPassword) {
    return { ok: false, error: 'كلمتي المرور مش متطابقين. اكتب نفس الكلمة في الخانتين.' };
  }

  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password: input.password,
      options: { data: { name, business_name: businessName } },
    });
    if (error) {
      return { ok: false, error: translateAuthError(error.message, 'حصل خطأ أثناء إنشاء الحساب. جرب تاني.') };
    }
    if (!data.user) {
      return { ok: false, error: 'حصل خطأ أثناء إنشاء الحساب. جرب تاني.' };
    }

    // Email confirmation is enabled in Supabase: no session until the link is clicked.
    if (!data.session) {
      return { ok: true, needsConfirmation: true };
    }

    return await ensureProfile(data.user.id, email);
  } catch {
    return { ok: false, error: 'حصلت مشكلة في الاتصال. اتأكد من الإنترنت وجرب تاني.' };
  }
}

export async function signInOwner(emailInput: string, password: string): Promise<OwnerAuthResult> {
  if (!isSupabaseConfigured) {
    return { ok: false, error: SUPABASE_NOT_CONFIGURED_ERROR };
  }

  const email = emailInput.trim().toLowerCase();
  const emailErr = validateEmail(email);
  if (emailErr) {
    return { ok: false, error: emailErr };
  }
  if (!password) {
    return { ok: false, error: 'اكتب كلمة المرور عشان تدخل على حسابك.' };
  }

  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      return { ok: false, error: translateAuthError(error.message, 'مقدرناش نسجل الدخول. جرب تاني.') };
    }
    if (!data.user) {
      return { ok: false, error: 'مقدرناش نسجل الدخول. جرب تاني.' };
    }
    return await ensureProfile(data.user.id, data.user.email ?? email);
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
    return { ok: true, data: rowToProfile(updated.data as ProfileRow, userData.user.email ?? '') };
  } catch {
    return { ok: false, error: 'مش قادرين نوصل للسيرفر. اتأكد من الإنترنت وجرب تاني.' };
  }
}

export async function changeOwnerPassword(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<OwnerAuthResult> {
  if (!isSupabaseConfigured) {
    return { ok: false, error: SUPABASE_NOT_CONFIGURED_ERROR };
  }
  if (!input.currentPassword) {
    return { ok: false, error: 'اكتب كلمة المرور الحالية.' };
  }
  const pwdErr = validatePassword(input.newPassword);
  if (pwdErr) {
    return { ok: false, error: pwdErr };
  }
  if (input.newPassword !== input.confirmPassword) {
    return { ok: false, error: 'كلمة المرور الجديدة وتأكيدها مش متطابقين.' };
  }

  try {
    const { data: userData, error: userError } = await supabase.auth.getUser();
    const user = userData.user;
    if (userError || !user || !user.email) {
      return { ok: false, error: 'مفيش حساب مسجل الدخول حاليًا.' };
    }

    // Check the current password before changing it.
    const check = await supabase.auth.signInWithPassword({
      email: user.email,
      password: input.currentPassword,
    });
    if (check.error) {
      return { ok: false, error: 'كلمة المرور الحالية غير صحيحة. جرب تاني.' };
    }

    const { error } = await supabase.auth.updateUser({ password: input.newPassword });
    if (error) {
      return { ok: false, error: translateAuthError(error.message, 'مقدرناش نغير كلمة المرور. جرب تاني.') };
    }

    return await ensureProfile(user.id, user.email);
  } catch {
    return { ok: false, error: 'مش قادرين نوصل للسيرفر. اتأكد من الإنترنت وجرب تاني.' };
  }
}
