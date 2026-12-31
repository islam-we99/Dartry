import type { OwnerProfile, SessionState, StorageResult } from '../types';
import { generateId, validatePassword } from '../utils/validation';

const OWNER_KEY = 'pctp_owner_profile_v1';
const SESSION_KEY = 'pctp_session_v1';

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function generateSalt(): string {
  const arr = new Uint8Array(16);
  crypto.getRandomValues(arr);
  return bytesToHex(arr);
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: enc.encode(salt),
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derived));
}

function safeGetItem(key: string): StorageResult<string | null> {
  try {
    return { ok: true, data: window.localStorage.getItem(key) };
  } catch {
    return {
      ok: false,
      errorKind: 'unavailable',
      error: 'المتصفح مش سامح بحفظ البيانات على الجهاز ده. افتح التطبيق في نافذة عادية وجرب تاني.',
    };
  }
}

function safeSetItem(key: string, value: string): StorageResult<void> {
  try {
    window.localStorage.setItem(key, value);
    return { ok: true };
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.code === 22);
    return {
      ok: false,
      errorKind: isQuota ? 'quota' : 'unavailable',
      error: isQuota
        ? 'مساحة الحفظ على الجهاز اتملت. امسح ملفات قديمة من المتصفح وجرب تاني.'
        : 'مقدرناش نحفظ البيانات على الجهاز ده. تأكد إن التخزين المحلي مسموح في المتصفح.',
    };
  }
}

export function loadOwnerProfile(): StorageResult<OwnerProfile | null> {
  const raw = safeGetItem(OWNER_KEY);
  if (!raw.ok) {
    return { ok: false, error: raw.error, errorKind: raw.errorKind };
  }
  if (!raw.data) {
    return { ok: true, data: null };
  }
  try {
    const parsed = JSON.parse(raw.data) as OwnerProfile;
    if (!parsed || typeof parsed.id !== 'string' || typeof parsed.passwordHash !== 'string') {
      return {
        ok: false,
        errorKind: 'corrupted',
        error: 'بيانات الحساب المحفوظة فيها مشكلة ومش قادرين نقرأها. تواصل مع الدعم أو أعد تهيئة المتصفح.',
      };
    }
    return { ok: true, data: parsed };
  } catch {
    return {
      ok: false,
      errorKind: 'corrupted',
      error: 'بيانات الحساب المحفوظة اتعطبت ومش قادرين نقرأها. جرب تحديث الصفحة.',
    };
  }
}

export function loadSession(): SessionState | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SessionState;
    if (!parsed || typeof parsed.ownerId !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage removal errors on sign out
  }
}

export async function createOwnerAccount(input: {
  name: string;
  businessName: string;
  password: string;
  confirmPassword: string;
}): Promise<StorageResult<OwnerProfile>> {
  const name = input.name.trim();
  const businessName = input.businessName.trim() || 'PC Trader Pro';

  if (!name) {
    return { ok: false, error: 'اكتب اسمك الأول عشان نعمل حساب المالك.' };
  }

  const pwdErr = validatePassword(input.password);
  if (pwdErr) {
    return { ok: false, error: pwdErr };
  }

  if (input.password !== input.confirmPassword) {
    return { ok: false, error: 'كلمتي المرور مش متطابقين. اكتب نفس الكلمة في الخانتين.' };
  }

  const salt = generateSalt();
  const passwordHash = await hashPassword(input.password, salt);
  const now = new Date().toISOString();

  const profile: OwnerProfile = {
    id: generateId('owner'),
    name,
    businessName,
    salt,
    passwordHash,
    createdAt: now,
    updatedAt: now,
  };

  const saved = safeSetItem(OWNER_KEY, JSON.stringify(profile));
  if (!saved.ok) {
    return { ok: false, error: saved.error, errorKind: saved.errorKind };
  }

  const session: SessionState = { ownerId: profile.id, loggedInAt: now };
  safeSetItem(SESSION_KEY, JSON.stringify(session));
  return { ok: true, data: profile };
}

export async function signInOwner(password: string): Promise<StorageResult<OwnerProfile>> {
  if (!password) {
    return { ok: false, error: 'اكتب كلمة المرور عشان تدخل على حسابك.' };
  }

  const loaded = loadOwnerProfile();
  if (!loaded.ok) {
    return { ok: false, error: loaded.error, errorKind: loaded.errorKind };
  }
  if (!loaded.data) {
    return { ok: false, error: 'مفيش حساب متسجل على الجهاز ده لسه. أنشئ حسابك الأول.' };
  }

  const computed = await hashPassword(password, loaded.data.salt);
  if (computed !== loaded.data.passwordHash) {
    return {
      ok: false,
      error: 'كلمة المرور غير صحيحة. تأكد من الكتابة وحروف الكيبورد وجرب تاني.',
    };
  }

  const session: SessionState = {
    ownerId: loaded.data.id,
    loggedInAt: new Date().toISOString(),
  };
  safeSetItem(SESSION_KEY, JSON.stringify(session));
  return { ok: true, data: loaded.data };
}

export function updateOwnerDetails(input: {
  name: string;
  businessName: string;
}): StorageResult<OwnerProfile> {
  const loaded = loadOwnerProfile();
  if (!loaded.ok || !loaded.data) {
    return { ok: false, error: loaded.error ?? 'مفيش حساب متسجل حاليًا.' };
  }
  const name = input.name.trim();
  if (!name) {
    return { ok: false, error: 'اكتب اسمك الأول قبل الحفظ.' };
  }
  const updated: OwnerProfile = {
    ...loaded.data,
    name,
    businessName: input.businessName.trim() || 'PC Trader Pro',
    updatedAt: new Date().toISOString(),
  };
  const saved = safeSetItem(OWNER_KEY, JSON.stringify(updated));
  if (!saved.ok) {
    return { ok: false, error: saved.error, errorKind: saved.errorKind };
  }
  return { ok: true, data: updated };
}

export async function changeOwnerPassword(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<StorageResult<OwnerProfile>> {
  const loaded = loadOwnerProfile();
  if (!loaded.ok || !loaded.data) {
    return { ok: false, error: loaded.error ?? 'مفيش حساب متسجل حاليًا.' };
  }

  const checkCurrent = await hashPassword(input.currentPassword, loaded.data.salt);
  if (checkCurrent !== loaded.data.passwordHash) {
    return { ok: false, error: 'كلمة المرور الحالية غير صحيحة. جرب تاني.' };
  }

  const pwdErr = validatePassword(input.newPassword);
  if (pwdErr) {
    return { ok: false, error: pwdErr };
  }

  if (input.newPassword !== input.confirmPassword) {
    return { ok: false, error: 'كلمة المرور الجديدة وتأكيدها مش متطابقين.' };
  }

  const salt = generateSalt();
  const passwordHash = await hashPassword(input.newPassword, salt);
  const updated: OwnerProfile = {
    ...loaded.data,
    salt,
    passwordHash,
    updatedAt: new Date().toISOString(),
  };
  const saved = safeSetItem(OWNER_KEY, JSON.stringify(updated));
  if (!saved.ok) {
    return { ok: false, error: saved.error, errorKind: saved.errorKind };
  }
  return { ok: true, data: updated };
}
