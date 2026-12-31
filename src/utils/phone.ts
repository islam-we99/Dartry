import { normalizeDigits } from './money';

/**
 * Cleans an Egyptian phone number for display/validation.
 */
export function cleanPhone(raw: string): string {
  const normalized = normalizeDigits(raw).trim();
  return normalized.replace(/[^\d+]/g, '');
}

/**
 * Converts an Egyptian or international phone number into a wa.me URL.
 * Returns null if there aren't enough digits.
 */
export function buildWhatsAppUrl(raw: string): string | null {
  const cleaned = cleanPhone(raw);
  if (!cleaned) {
    return null;
  }

  let digits = cleaned.replace(/^\+/, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }

  // Common Egyptian mobile/landline local formats starting with 0 (e.g., 010..., 02...)
  if (digits.startsWith('0') && digits.length >= 10 && digits.length <= 11) {
    digits = `2${digits}`;
  } else if (digits.length === 10 && digits.startsWith('1')) {
    // Entered without leading 0, e.g. 1012345678
    digits = `20${digits}`;
  }

  if (digits.length < 8 || digits.length > 15) {
    return null;
  }

  return `https://wa.me/${digits}`;
}

export function buildTelUrl(raw: string): string | null {
  const cleaned = cleanPhone(raw);
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length < 7) {
    return null;
  }
  return `tel:${cleaned}`;
}
