import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { checkVital, isValidMedicalId, MEDICAL_ID_ALPHABET, medicalIdCheckChar, nameSimilarity, normalizeMedicalId, normalizePhone, parseCredential, findNfcCredential } from './index';

test('medical ID checksum accepts valid and rejects altered IDs', () => {
  const body = 'YND3DSA';
  const id = `S7-MA-${body}${medicalIdCheckChar(body)}`;
  assert.equal(isValidMedicalId(id), true);
  const altered = id.slice(0, 6) + (body[0] === 'Y' ? 'Z' : 'Y') + id.slice(7);
  assert.equal(isValidMedicalId(altered), false);
  assert.equal(isValidMedicalId('S7-MA-123'), false);
});

test('normalisation fixes common transcription errors (O→0, I/L→1)', () => {
  assert.equal(normalizeMedicalId(' s7-ma-abcO lI23 '), 'S7-MA-ABC01123');
  assert.equal(MEDICAL_ID_ALPHABET.includes('O'), false);
});

test('credentials must carry the S7ETNA prefix and enough entropy', () => {
  assert.equal(parseCredential('s7q:1:' + 'x'.repeat(43))?.kind, 'QR');
  assert.equal(parseCredential('s7q:1:short'), null);
  assert.equal(parseCredential('https://evil.example/?id=1'), null);
});

test('vital plausibility and Moroccan phone normalisation', () => {
  assert.equal(checkVital('TEMPERATURE', 38.9), 'ABNORMAL');
  assert.equal(checkVital('TEMPERATURE', 52), 'INVALID');
  assert.equal(normalizePhone('06 61 45 78 23'), '+212661457823');
});

test('name similarity tolerates accents and small typos', () => {
  assert.ok(nameSimilarity('Aïcha Boukili', 'Aicha Boukili') > 0.95);
  assert.ok(nameSimilarity('Youssef Amrani', 'Youssef Amrany') > 0.85);
  assert.ok(nameSimilarity('Youssef Amrani', 'Khadija Zerouali') < 0.5);
});

test('finds the NFC credential among NDEF text records and ignores anything else', () => {
  const token = 'A'.repeat(43);
  assert.equal(findNfcCredential(['', 'en', `  s7n:1:${token}
`]), `s7n:1:${token}`);
  assert.equal(findNfcCredential([`https://example.org`, `s7n:1:${token}`]), `s7n:1:${token}`);
  assert.equal(findNfcCredential([`s7q:1:${token}`]), null); // a QR token on a tag is not a card
  assert.equal(findNfcCredential(['s7n:1:tooshort']), null);
  assert.equal(findNfcCredential([]), null);
});
