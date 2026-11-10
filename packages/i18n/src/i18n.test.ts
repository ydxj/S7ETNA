import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { direction, missingKeys, translate } from './index';

test('Arabic and English dictionaries are complete relative to French', () => {
  assert.deepEqual(missingKeys('ar'), []);
  assert.deepEqual(missingKeys('en'), []);
});

test('interpolates parameters and falls back to the key', () => {
  assert.equal(translate('fr', 'dashboard.greeting', { name: 'Salma' }), 'Bonjour, Salma');
  assert.equal(translate('ar', 'patient.age', { n: 32 }), '32 سنة');
  assert.equal(translate('en', 'does.not.exist'), 'does.not.exist');
});

test('Arabic is right-to-left', () => {
  assert.equal(direction('ar'), 'rtl');
  assert.equal(direction('fr'), 'ltr');
});
