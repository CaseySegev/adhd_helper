// Piece 1 checks. Run with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAYS,
  canFinishSetup,
  defaultNotificationLevels,
  defaultWorkingHours,
  nextPermissionStep,
  setDayWindow,
  workingHoursProblem,
} from '../src/settings.ts';

test('without notification permission, setup cannot finish', () => {
  for (const status of ['undetermined', 'denied']) {
    assert.equal(canFinishSetup(status, defaultWorkingHours()), false);
  }
  assert.equal(canFinishSetup('granted', defaultWorkingHours()), true);
});

test('first time: explain and ask; denied once: ask again; phone refuses to ask: open settings', () => {
  assert.equal(nextPermissionStep('undetermined', true, 0), 'ask');
  assert.equal(nextPermissionStep('denied', true, 1), 'ask-again'); // Android-style
  assert.equal(nextPermissionStep('denied', false, 1), 'open-settings'); // iPhone-style
  assert.equal(nextPermissionStep('granted', true, 1), 'done');
});

test('each day can have its own window, and a day can be empty', () => {
  let hours = defaultWorkingHours();
  hours = setDayWindow(hours, 0, { start: '16:00', end: '21:00' }); // Sunday
  hours = setDayWindow(hours, 5, { start: '10:00', end: '13:00' }); // Friday
  hours = setDayWindow(hours, 2, null); // Tuesday empty
  assert.equal(hours.length, DAYS.length);
  assert.deepEqual(hours[5], { start: '10:00', end: '13:00' });
  assert.deepEqual(hours[0], { start: '16:00', end: '21:00' });
  assert.equal(hours[2], null);
  assert.equal(workingHoursProblem(hours), null);
});

test('a window that ends before it starts is not accepted', () => {
  const hours = setDayWindow(defaultWorkingHours(), 1, { start: '18:00', end: '09:00' });
  assert.match(workingHoursProblem(hours), /Monday/);
});

test('at least one working day is required', () => {
  const none = defaultWorkingHours().map(() => null);
  assert.notEqual(workingHoursProblem(none), null);
  assert.equal(canFinishSetup('granted', none), false);
});

test('default notification levels exist for every type (one-tap accept)', () => {
  const levels = defaultNotificationLevels();
  assert.deepEqual(Object.keys(levels).sort(), [
    'breakTime',
    'checkIn',
    'endOfDay',
    'startOfDay',
    'startPrompt',
  ]);
  assert.equal(levels.startPrompt, 'standard');
  assert.equal(levels.checkIn, 'standard');
  assert.equal(levels.breakTime, 'gentle');
});
