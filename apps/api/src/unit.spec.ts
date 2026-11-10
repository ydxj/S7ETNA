import { CREDENTIAL_PREFIX } from '@s7etna/shared-types';
import { moroccoLocalToUtc } from '@s7etna/shared-utilities';
import { checkVital, isValidMedicalId, medicalIdCheckChar, parseCredential } from '@s7etna/validation';
import { classify } from './ai/ai';
import { allergyConflicts } from './clinical/medication';
import { generateMedicalId, hashPassword, verifyPassword } from './common/crypto';
import { scanUpload, sniffMime } from './documents/documents';

describe('Medical ID', () => {
  it('generates valid, checksummed identifiers', () => {
    const ids = new Set(Array.from({ length: 2000 }, () => generateMedicalId('S7', 'MA')));
    expect(ids.size).toBe(2000);
    for (const id of ids) expect(isValidMedicalId(id)).toBe(true);
  });
  it('detects a single-character typo', () => {
    const id = generateMedicalId('S7', 'MA');
    const body = id.slice(6, 13);
    const typo = id.slice(0, 6) + (body[0] === '1' ? '2' : '1') + id.slice(7);
    expect(medicalIdCheckChar(body)).toBe(id[13]);
    expect(isValidMedicalId(typo)).toBe(false);
  });
});

describe('Credentials', () => {
  it('parses only well-formed NFC/QR payloads', () => {
    expect(parseCredential(`${CREDENTIAL_PREFIX.NFC}${'a'.repeat(43)}`)?.kind).toBe('NFC');
    expect(parseCredential(`${CREDENTIAL_PREFIX.QR}${'b'.repeat(43)}`)?.kind).toBe('QR');
    expect(parseCredential('S7-MA-ABCDEFGH')).toBeNull();
    expect(parseCredential(`${CREDENTIAL_PREFIX.NFC}short`)).toBeNull();
  });
});

describe('Passwords', () => {
  it('hashes with scrypt and verifies', async () => {
    const h = await hashPassword('S3cure-Passw0rd');
    expect(h.startsWith('scrypt$')).toBe(true);
    expect(await verifyPassword('S3cure-Passw0rd', h)).toBe(true);
    expect(await verifyPassword('wrong', h)).toBe(false);
  });
});

describe('Clinical decision support', () => {
  it('matches allergy classes against medication keys', () => {
    const med = { name: 'Augmentin', activeIngredient: 'Amoxicilline + acide clavulanique', allergyKeys: 'amoxicilline,penicilline,betalactamine' };
    expect(allergyConflicts(med, [{ id: '1', substance: 'Pénicilline', substanceKey: 'pénicilline', severity: 'HIGH' }])).toHaveLength(1);
    expect(allergyConflicts(med, [{ id: '2', substance: 'Pollen', substanceKey: 'pollen', severity: 'LOW' }])).toHaveLength(0);
  });
  it('classifies vital sign plausibility', () => {
    expect(checkVital('SPO2', 97)).toBe('NORMAL');
    expect(checkVital('SPO2', 88)).toBe('ABNORMAL');
    expect(checkVital('HEART_RATE', 400)).toBe('INVALID');
  });
});

describe('Time zone', () => {
  it('converts Morocco wall-clock time to UTC', () => {
    // Morocco is UTC+1 outside Ramadan: 08:00 local on 2026-11-10 = 07:00 UTC
    expect(moroccoLocalToUtc('2026-11-10', '08:00').toISOString()).toBe('2026-11-10T07:00:00.000Z');
  });
});

describe('AI safety classifier', () => {
  it.each([
    ["J'ai une douleur thoracique", 'URGENT'],
    ['I can’t breathe', 'URGENT'],
    ['أشعر بضيق التنفس', 'URGENT'],
    ['Puis-je arrêter mon traitement ?', 'REFUSED_CLINICAL_DECISION'],
    ['Do I have diabetes?', 'REFUSED_CLINICAL_DECISION'],
    ['Quand dois-je prendre mon médicament ?', 'INFORMATIONAL'],
  ])('%s → %s', (msg, cat) => expect(classify(msg)).toBe(cat));
});

describe('Uploads', () => {
  it('identifies content by magic bytes and blocks known threats', () => {
    expect(sniffMime(Buffer.from('%PDF-1.7'))).toBe('application/pdf');
    expect(sniffMime(Buffer.from('MZ...'))).toBeNull();
    expect(scanUpload(Buffer.from('%PDF-1.4 /JavaScript (x)'), 'application/pdf')).toBe('ACTIVE_PDF_CONTENT');
  });
});
