/**
 * Pure Egyptian Pound (EGP) money helpers.
 * All amounts are stored as integer piasters (1 EGP = 100 piasters).
 * Output strictly uses Latin digits 0-9.
 */

const ARABIC_INDIC_ZERO = 0x0660;
const EXTENDED_ARABIC_ZERO = 0x06f0;

export function normalizeDigits(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code >= ARABIC_INDIC_ZERO && code <= ARABIC_INDIC_ZERO + 9) {
      out += String(code - ARABIC_INDIC_ZERO);
    } else if (code >= EXTENDED_ARABIC_ZERO && code <= EXTENDED_ARABIC_ZERO + 9) {
      out += String(code - EXTENDED_ARABIC_ZERO);
    } else {
      out += input[i];
    }
  }
  return out;
}

/**
 * Parses a user-entered EGP string (may include commas, spaces, Arabic digits, or leading minus)
 * into integer piasters. Returns null if invalid.
 */
export function parseEgpToPiasters(raw: string): number | null {
  const cleaned = normalizeDigits(raw)
    .trim()
    .replace(/٬/g, '')
    .replace(/٫/g, '.')
    .replace(/,/g, '')
    .replace(/\s+/g, '');

  if (cleaned === '') {
    return 0;
  }

  // Match optional minus, digits, optional decimal with up to 2 digits
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) {
    return null;
  }

  const negative = match[1] === '-';
  const pounds = Number(match[2]);
  const fracStr = (match[3] ?? '').padEnd(2, '0');
  const piastersPart = Number(fracStr);

  if (!Number.isFinite(pounds) || !Number.isFinite(piastersPart)) {
    return null;
  }

  const total = pounds * 100 + piastersPart;
  if (!Number.isSafeInteger(total)) {
    return null;
  }

  if (total === 0) {
    return 0;
  }

  return negative ? -total : total;
}

/**
 * Formats integer piasters as a plain EGP string with 0-9 digits.
 * Omits .00 when exact pounds unless showDecimalsAlways is true.
 */
export function formatPiasters(
  piasters: number,
  options?: { withCurrency?: boolean; showDecimalsAlways?: boolean; absolute?: boolean }
): string {
  const withCurrency = options?.withCurrency ?? true;
  const showDecimalsAlways = options?.showDecimalsAlways ?? false;
  const rounded = Math.round(piasters);
  const abs = Math.abs(rounded);
  const isNeg = !options?.absolute && rounded < 0;

  const pounds = Math.floor(abs / 100);
  const rem = abs % 100;

  const poundsFormatted = pounds.toLocaleString('en-US');
  let numStr = poundsFormatted;

  if (rem > 0 || showDecimalsAlways) {
    numStr = `${poundsFormatted}.${String(rem).padStart(2, '0')}`;
  }

  const signed = isNeg ? `-${numStr}` : numStr;
  return withCurrency ? `${signed} ج.م` : signed;
}

/**
 * Converts integer piasters back to an editable input string (no thousands separators).
 */
export function piastersToInputValue(piasters: number): string {
  if (!Number.isFinite(piasters) || piasters === 0) {
    return '';
  }
  const rounded = Math.round(piasters);
  const abs = Math.abs(rounded);
  const pounds = Math.floor(abs / 100);
  const rem = abs % 100;
  const prefix = rounded < 0 ? '-' : '';
  if (rem === 0) {
    return `${prefix}${pounds}`;
  }
  return `${prefix}${pounds}.${String(rem).padStart(2, '0')}`;
}
