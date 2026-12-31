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

/**
 * Converts an Egyptian mobile number (e.g. 01012345678) into E.164 format (+201012345678).
 * Returns null when the number is not a valid Egyptian mobile number.
 */
export function toEgyptE164(raw: string): string | null {
  let digits = normalizeDigits(raw).replace(/\D/g, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('20')) {
    // Already has the country code.
  } else if (digits.startsWith('0')) {
    digits = `20${digits.slice(1)}`;
  } else if (digits.startsWith('1') && digits.length === 10) {
    // Entered without the leading 0, e.g. 1012345678
    digits = `20${digits}`;
  }
  if (!/^201[0125]\d{8}$/.test(digits)) {
    return null;
  }
  return `+${digits}`;
}

/**
 * Builds the internal auth email for an Egyptian mobile number (temporary login without OTP).
 * Example: 01012345678 -> 201012345678@phone.daftarak.app
 */
export function phoneToAuthEmail(raw: string): string | null {
  const e164 = toEgyptE164(raw);
  if (!e164) {
    return null;
  }
  return `${e164.slice(1)}@phone.daftarak.app`;
}

export function buildTelUrl(raw: string): string | null {
  const cleaned = cleanPhone(raw);
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length < 7) {
    return null;
  }
  return `tel:${cleaned}`;
}
