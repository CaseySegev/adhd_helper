// Piece 3 checks. Run with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { automaticDeadline, buildPlan, normalizeTask, toDateKey } from '../src/scheduling.ts';

// "Now" is Sunday 20 December 2026, 09:00. Every day's window is 16:00-21:00 unless a test says otherwise.
const NOW = new Date(2026, 11, 20, 9, 0);
const everyDay = () => Array.from({ length: 7 }, () => ({ start: '16:00', end: '21:00' }));

function task(id, minutes, extra = {}) {
  return {
    id,
    description: id,
    category: 'Other',
    createdAt: new Date(2026, 11, 20, 8, 0).toISOString(),
    deadline: '2026-12-27',
    deadlineIsAutomatic: true,
    important: false,
    steps: minutes.map((m, i) => ({
      id: `${id}-${i}`,
      title: `${id} step ${i}`,
      finishLine: 'done',
      stepType: 'other',
      baseMinutes: m,
      estimateMinutes: m,
    })),
    ...extra,
  };
}

const stepsOf = (plan) => plan.items.filter((i) => i.kind === 'step');
const mins = (d) => d.getHours() * 60 + d.getMinutes();
const minutesBetween = (a, b) => (b - a) / 60000;

test('no step is planned outside the day\'s working window', () => {
  const hours = everyDay();
  hours[0] = { start: '16:00', end: '21:00' }; // Sunday
  hours[1] = { start: '10:00', end: '13:00' }; // Monday
  hours[2] = null; // Tuesday empty
  const plan = buildPlan([task('a', [50, 50, 50, 50, 50, 50, 50, 50]), task('b', [40, 40, 40])], hours, NOW);
  assert.ok(plan.items.length > 0);
  for (const item of plan.items) {
    const w = hours[item.start.getDay()];
    assert.ok(w, `planned on an empty day: ${item.start}`);
    assert.ok(mins(item.start) >= toMin(w.start), `starts too early: ${item.start}`);
    assert.ok(mins(item.end) <= toMin(w.end), `ends too late: ${item.end}`);
  }
});
const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

test('a new task starts in the earliest free time, even if its deadline is weeks away', () => {
  const plan = buildPlan([task('a', [30], { deadline: '2027-01-15', deadlineIsAutomatic: false })], everyDay(), NOW);
  const first = stepsOf(plan)[0];
  assert.equal(toDateKey(first.start), '2026-12-20'); // today, not the week before it's due
  assert.equal(mins(first.start), 16 * 60); // when today's window opens
});

test('after 45 minutes of work, a 10-minute break comes between steps, never inside one', () => {
  const plan = buildPlan([task('a', [30, 30, 30, 30])], everyDay(), NOW);
  const kinds = plan.items.map((i) => i.kind);
  assert.deepEqual(kinds, ['step', 'step', 'break', 'step', 'step']);
  const brk = plan.items[2];
  assert.equal(minutesBetween(brk.start, brk.end), 10);
  assert.equal(brk.start.getTime(), plan.items[1].end.getTime()); // right after a step ends
  assert.equal(plan.items[3].start.getTime(), brk.end.getTime());
  for (const s of stepsOf(plan)) {
    assert.ok(!(brk.start > s.start && brk.start < s.end), 'break starts inside a step');
  }
});

test('a step over 45 minutes is followed by a break before the next step', () => {
  const plan = buildPlan([task('a', [50, 20])], everyDay(), NOW);
  assert.deepEqual(plan.items.map((i) => i.kind), ['step', 'break', 'step']);
});

test('no day is planned past the daily maximum (3 hours)', () => {
  const plan = buildPlan([task('a', [45, 45, 45, 45, 45, 45, 45, 45, 45, 45])], everyDay(), NOW);
  const perDay = {};
  for (const s of stepsOf(plan)) {
    const key = toDateKey(s.start);
    perDay[key] = (perDay[key] ?? 0) + minutesBetween(s.start, s.end);
  }
  assert.ok(Object.keys(perDay).length > 1);
  for (const [day, total] of Object.entries(perDay)) assert.ok(total <= 180, `${day}: ${total}`);
  assert.equal(plan.clashes.length, 0);
});

test('with two tasks, the nearer deadline goes first', () => {
  const later = task('later', [30, 30], { deadline: '2026-12-26' });
  const sooner = task('sooner', [30, 30], { deadline: '2026-12-22' });
  const plan = buildPlan([later, sooner], everyDay(), NOW);
  assert.ok(plan.startOfTask['sooner'] < plan.startOfTask['later']);
});

test('an important task goes first only when no deadline is at risk', () => {
  // Safe case: lots of room, so the important task goes first.
  const a = task('a', [30], { deadline: '2026-12-23' });
  const b = task('b', [30], { deadline: '2026-12-26', important: true });
  const easy = buildPlan([a, b], everyDay(), NOW);
  assert.ok(easy.startOfTask['b'] < easy.startOfTask['a']);
  assert.equal(easy.clashes.length, 0);

  // Tight case: if "b" went first, "a" would miss its deadline, so "a" goes first.
  const tightA = task('a', [50, 50, 50, 50, 50, 50], { deadline: '2026-12-21' });
  const tightB = task('b', [50, 50, 50, 50], { deadline: '2026-12-30', important: true });
  const tight = buildPlan([tightB, tightA], everyDay(), NOW);
  assert.ok(tight.startOfTask['a'] < tight.startOfTask['b']);
  assert.ok(!tight.clashes.some((c) => c.taskId === 'a'), 'a should still meet its deadline');
});

test('a task with no deadline gets one 7 days after it was added', () => {
  assert.equal(automaticDeadline(new Date(2026, 11, 20)), '2026-12-27');
  const t = normalizeTask({ id: 'old', createdAt: new Date(2026, 11, 20).toISOString() });
  assert.equal(t.deadline, '2026-12-27');
  assert.equal(t.deadlineIsAutomatic, true);
});

test('no task is spread over more than 1 week from its first step', () => {
  const mondayOnly = everyDay().map(() => null);
  mondayOnly[1] = { start: '10:00', end: '13:00' };
  const big = task('big', [75, 75, 75, 75, 75, 75, 75, 75, 75, 75], {
    deadline: '2027-03-01',
    deadlineIsAutomatic: false,
  });
  const plan = buildPlan([big], mondayOnly, NOW);
  const steps = stepsOf(plan);
  assert.ok(steps.length > 0 && steps.length < 10);
  const span = minutesBetween(steps[0].start, steps[steps.length - 1].end);
  assert.ok(span <= 7 * 1440, `spread over ${span / 1440} days`);
  assert.equal(plan.clashes.length, 1);
  assert.equal(plan.clashes[0].reason, 'week');
});

test('a task that cannot fit before its deadline gets a warning with 2-3 options', () => {
  const big = task('big', [75, 75, 75, 75, 75, 75, 75, 75, 75, 75], { deadline: '2026-12-21' });
  const plan = buildPlan([big], everyDay(), NOW);
  assert.equal(plan.clashes.length, 1);
  const clash = plan.clashes[0];
  assert.equal(clash.reason, 'deadline');
  assert.ok(clash.options.length >= 2 && clash.options.length <= 3);
  assert.ok(clash.unscheduledStepIds.length > 0);
  // nothing is planned past the deadline
  for (const s of stepsOf(plan)) assert.ok(toDateKey(s.end) <= '2026-12-21');
});

test('steps from different tasks can share a day, and steps in one task keep their order', () => {
  const plan = buildPlan([task('a', [30], { deadline: '2026-12-22' }), task('b', [30, 30, 30])], everyDay(), NOW);
  const steps = stepsOf(plan);
  assert.equal(toDateKey(steps[0].start), toDateKey(steps[1].start));
  const bSteps = steps.filter((s) => s.taskId === 'b').map((s) => s.stepId);
  assert.deepEqual(bSteps, ['b-0', 'b-1', 'b-2']);
});
