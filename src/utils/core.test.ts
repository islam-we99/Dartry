import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatPiasters,
  normalizeDigits,
  parseEgpToPiasters,
  piastersToInputValue,
} from './money';
import { buildTelUrl, buildWhatsAppUrl, cleanPhone, phoneToAuthEmail, toEgyptE164 } from './phone';
import {
  normalizeSearchText,
  validatePassword,
  validateProductName,
  validateSupplierName,
} from './validation';

test('normalizeDigits converts Arabic-Indic digits to 0-9', () => {
  assert.equal(normalizeDigits('٠١٢٣٤٥٦٧٨٩'), '0123456789');
  assert.equal(normalizeDigits('٤٢٥٠٫٥٠'), '4250٫50');
});

test('parseEgpToPiasters stores integer piasters accurately', () => {
  assert.equal(parseEgpToPiasters(''), 0);
  assert.equal(parseEgpToPiasters('1000'), 100000);
  assert.equal(parseEgpToPiasters('1,156.67'), 115667);
  assert.equal(parseEgpToPiasters('4250.5'), 425050);
  assert.equal(parseEgpToPiasters('-500.25'), -50025);
  assert.equal(parseEgpToPiasters('١٤٢٥٠٫٥٠'), 1425050);
  assert.equal(parseEgpToPiasters('0.00'), 0);
  assert.equal(parseEgpToPiasters('-0'), 0);
  assert.equal(parseEgpToPiasters('abc'), null);
  assert.equal(parseEgpToPiasters('12.345'), null);
});

test('formatPiasters formats integer piasters with 0-9 digits', () => {
  assert.equal(formatPiasters(1425000), '14,250 ج.م');
  assert.equal(formatPiasters(115667), '1,156.67 ج.م');
  assert.equal(formatPiasters(5050), '50.50 ج.م');
  assert.equal(formatPiasters(-425000, { absolute: true }), '4,250 ج.م');
  assert.equal(formatPiasters(100000, { withCurrency: false, showDecimalsAlways: true }), '1,000.00');
});

test('piastersToInputValue converts back for form fields', () => {
  assert.equal(piastersToInputValue(0), '');
  assert.equal(piastersToInputValue(425000), '4250');
  assert.equal(piastersToInputValue(425050), '4250.50');
  assert.equal(piastersToInputValue(-30000), '-300');
});

test('Egyptian phone cleanup and WhatsApp link builder', () => {
  assert.equal(cleanPhone('٠١٠ ١٢٣٤-٥٦٧٨'), '01012345678');
  assert.equal(buildWhatsAppUrl('01012345678'), 'https://wa.me/201012345678');
  assert.equal(buildWhatsAppUrl('+20 12 3456 7890'), 'https://wa.me/201234567890');
  assert.equal(buildWhatsAppUrl('00201112345678'), 'https://wa.me/201112345678');
  assert.equal(buildWhatsAppUrl('1012345678'), 'https://wa.me/201012345678');
  assert.equal(buildWhatsAppUrl('123'), null);
  assert.equal(buildTelUrl('010-1234-5678'), 'tel:01012345678');
});

test('toEgyptE164 normalizes Egyptian mobile numbers for OTP auth', () => {
  assert.equal(toEgyptE164('01012345678'), '+201012345678');
  assert.equal(toEgyptE164('٠١٠ ١٢٣٤-٥٦٧٨'), '+201012345678');
  assert.equal(toEgyptE164('1012345678'), '+201012345678');
  assert.equal(toEgyptE164('+20 101 234 5678'), '+201012345678');
  assert.equal(toEgyptE164('00201112345678'), '+201112345678');
  assert.equal(toEgyptE164('01512345678'), '+201512345678');
  assert.equal(toEgyptE164('01312345678'), null);
  assert.equal(toEgyptE164('0101234567'), null);
  assert.equal(toEgyptE164(''), null);
});

test('phoneToAuthEmail builds the internal login account from a phone number', () => {
  assert.equal(phoneToAuthEmail('01012345678'), '201012345678@phone.daftarak.app');
  assert.equal(phoneToAuthEmail('+20 101 234 5678'), '201012345678@phone.daftarak.app');
  assert.equal(phoneToAuthEmail('123'), null);
});

test('Arabic search normalization and validation helpers', () => {
  assert.equal(normalizeSearchText('أحمد النّور'), normalizeSearchText('احمد النور'));
  assert.equal(normalizeSearchText('شركة'), normalizeSearchText('شركه'));
  assert.notEqual(validatePassword('12345'), null);
  assert.equal(validatePassword('123456'), null);
  assert.notEqual(validateSupplierName('', []), null);
  assert.notEqual(validateSupplierName('شركة النور', ['شركه النور']), null);
  assert.equal(validateSupplierName('شركة الفجر', ['شركه النور']), null);
  assert.notEqual(validateProductName('RTX 4060', ['rtx 4060']), null);
  assert.equal(validateProductName('RTX 4070', ['RTX 4060']), null);
});
