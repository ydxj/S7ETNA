import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { addDaysYmd, ageFrom, displayMedicalId, moroccoLocalToUtc, relativeDue } from './index';

test('Morocco wall-clock time converts to UTC', () => {
  assert.equal(moroccoLocalToUtc('2026-11-10', '08:00').toISOString(), '2026-11-10T07:00:00.000Z');
  assert.equal(addDaysYmd('2026-12-31', 1), '2027-01-01');
});

test('age, display and due-state helpers', () => {
  assert.equal(ageFrom('1994-05-17', new Date('2026-11-08')), 32);
  assert.equal(displayMedicalId('S7-MA-YND3DSAA'), 'S7-MA-YND3 DSAA');
  const now = new Date('2026-11-08T10:00:00Z');
  assert.equal(relativeDue(new Date('2026-11-08T08:00:00Z'), now), 'OVERDUE');
  assert.equal(relativeDue(new Date('2026-11-08T10:30:00Z'), now), 'DUE');
  assert.equal(relativeDue(new Date('2026-11-08T14:00:00Z'), now), 'UPCOMING');
});
