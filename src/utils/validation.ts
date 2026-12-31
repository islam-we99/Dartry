import { normalizeDigits } from './money';

export function normalizeSearchText(text: string): string {
  return normalizeDigits(text)
    .toLowerCase()
    .trim()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\u064B-\u065F]/g, '');
}

export function formatShortDateAr(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

export function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function validatePassword(password: string): string | null {
  if (!password || password.length < 4) {
    return 'كلمة المرور لازم تكون 4 حروف أو أرقام على الأقل. اكتب كلمة أطول وجرب تاني.';
  }
  return null;
}

export function validateSupplierName(name: string, existingNames: string[]): string | null {
  const trimmed = name.trim();
  if (!trimmed) {
    return 'اكتب اسم المورد الأول عشان نقدر نحفظه.';
  }
  if (trimmed.length > 100) {
    return 'اسم المورد طويل جدًا. اختصره لأقل من 100 حرف.';
  }
  const norm = normalizeSearchText(trimmed);
  const duplicate = existingNames.some((n) => normalizeSearchText(n) === norm);
  if (duplicate) {
    return 'الاسم ده موجود قبل كده عندك في الموردين. اختار اسم تاني أو عدّل المورد الموجود.';
  }
  return null;
}

export function validateProductName(name: string, existingNames: string[]): string | null {
  const trimmed = name.trim();
  if (!trimmed) {
    return 'اكتب اسم الصنف الأول عشان نقدر نحفظه.';
  }
  if (trimmed.length > 120) {
    return 'اسم الصنف طويل جدًا. اختصره لأقل من 120 حرف.';
  }
  const norm = normalizeSearchText(trimmed);
  const duplicate = existingNames.some((n) => normalizeSearchText(n) === norm);
  if (duplicate) {
    return 'الصنف ده متسجل قبل كده عندك. اختار اسم تاني أو عدّل الصنف الموجود.';
  }
  return null;
}
