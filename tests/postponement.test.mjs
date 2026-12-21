// Piece 5 checks (postponement: re-planning the day when timing changes). Run with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { MIN, itemsFromPlan, makeReplanner, replanNow, startEarly, startRun, tap, advance } from '../src/runner.ts';
import { buildPlan, toDateKey } from '../src/scheduling.ts';

const T0 = new Date(2026, 11, 20, 16, 0).getTime(); // Sunday 16:00
const at = (m) => T0 + m * MIN;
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

// A run built from the real scheduler, plus the function that re-plans it.
function setup(tasks, hours = everyDay()) {
  const plan = buildPlan(tasks, hours, new Date(T0));
  const run = startRun(itemsFromPlan(plan, tasks), T0);
  const replan = makeReplanner(tasks, hours, buildPlan);
  return { run, replan, tasks, hours };
}
const stepsLeft = (s) => s.queue.filter((i) => i.kind === 'step');
const startOf = (s, id) => stepsLeft(s).find((i) => i.stepId === id)?.plannedStart;

test('late start: the step keeps its full length and the rest of the day moves later', () => {
  const { run, replan } = setup([task('a', [30, 30])]);
  assert.equal(startOf(run, 'a-1'), at(30));
  // The prompt came at 16:00, but the user presses Start at 16:20.
  let s = tap(run, 'start', at(20), replan);
  assert.equal(s.current.endsAt, at(50)); // still 30 minutes
  assert.equal(startOf(s, 'a-1'), at(50)); // the next step now starts after it, not at 16:30
});

test('early finish: the rest of the day moves earlier', () => {
  const { run, replan } = setup([task('a', [30, 30])]);
  let s = tap(run, 'start', at(0), replan);
  s = tap(s, 'done', at(10), replan); // done after 10 minutes instead of 30
  // the next step is no longer planned for 16:30; it is offered right away
  const next = s.open ? s.open.buttons.map((b) => b.id) : [];
  assert.ok(next.includes('next'), 'early finish offers Start next');
  assert.ok(startOf(s, 'a-1') <= at(10) + 5 * MIN, 'the next step moved up');
});

test('taking the 5-minute break after an early finish moves the next step after the break', () => {
  const { run, replan } = setup([task('a', [30, 30])]);
  let s = tap(run, 'start', at(0), replan);
  s = tap(s, 'done', at(10), replan);
  s = tap(s, 'break5', at(10), replan);
  assert.ok(startOf(s, 'a-1') >= at(15), 'the next step starts after the break ends');
});

test('starting another step early puts the running one on hold with its time left, and it comes back', () => {
  const tasks = [task('a', [30]), task('b', [20], { deadline: '2026-12-28' })];
  const { run, replan } = setup(tasks);
  let s = tap(run, 'start', at(0), replan); // a-0 runs 16:00-16:30
  s = startEarly(s, 'b-0', at(10), replan); // 10 minutes in, switch to b-0
  assert.equal(s.current.item.stepId, 'b-0');
  assert.equal(s.current.endsAt, at(30)); // b-0 runs 20 minutes from now
  assert.equal(s.open, null, 'no start prompt: the user already chose');
  const back = stepsLeft(s).find((i) => i.stepId === 'a-0');
  assert.ok(back, 'the held step is still in the plan');
  assert.equal(back.estimateMinutes, 20, 'with only its remaining 20 minutes');
  assert.equal(back.plannedStart, at(30), 'right after the early one');
});

test('a held step records the time from before the hold too', () => {
  const tasks = [task('a', [30]), task('b', [20], { deadline: '2026-12-28' })];
  const { run, replan } = setup(tasks);
  let s = tap(run, 'start', at(0), replan);
  s = startEarly(s, 'b-0', at(10), replan);
  s = tap(s, 'done', at(30), replan);
  s = advance(s, at(30));
  s = tap(s, 'start', at(30), replan);
  s = tap(s, 'done', at(50), replan);
  const rec = s.records.find((r) => r.stepId === 'a-0');
  assert.equal(Math.round(rec.actualMinutes), 30); // 10 before the hold + 20 after
});

test('starting early works between steps and ends a break', () => {
  const tasks = [task('a', [30, 30])];
  const { run, replan } = setup(tasks);
  let s = tap(run, 'start', at(0), replan);
  s = tap(s, 'done', at(10), replan);
  s = tap(s, 'break5', at(10), replan);
  s = startEarly(s, 'a-1', at(11), replan);
  assert.equal(s.current.item.stepId, 'a-1');
  assert.equal(s.breakInfo, null);
});

test('Keep going: the added time pushes the next steps later', () => {
  const { run, replan } = setup([task('a', [30, 30])]);
  let s = tap(run, 'start', at(0), replan);
  s = advance(s, at(27)); // check-in near the end
  s = tap(s, 'keep', at(27), replan);
  s = tap(s, 'keep:10', at(27), replan);
  assert.equal(s.current.endsAt, at(40));
  assert.equal(startOf(s, 'a-1'), at(40));
});

test('Stop for now: the step moves to a later day, and the rest of today moves up', () => {
  // Two tasks: the second has the later deadline, so it comes after the first.
  const tasks = [task('a', [30, 30]), task('b', [30], { deadline: '2026-12-28' })];
  const { run, replan } = setup(tasks);
  let s = tap(run, 'start', at(0), replan);
  s = tap(s, 'stop', at(5), replan);
  const day = (ms) => toDateKey(new Date(ms));
  const all = [...(s.current ? [{ ...s.current.item }] : []), ...stepsLeft(s)];
  const a0 = all.find((i) => i.stepId === 'a-0');
  assert.ok(a0, 'the stopped step is still in the plan');
  assert.notEqual(day(a0.plannedStart), day(T0), 'it moved to another day');
  // the other task is taken up into today, so no time is wasted
  assert.equal(s.current.item.stepId, 'b-0');
  // and the stopped task keeps its own order: a-1 never comes before a-0
  const a1 = all.find((i) => i.stepId === 'a-1');
  assert.ok(a1.plannedStart >= a0.plannedStart + 30 * MIN);
});

test('a delay pushes the rest of the day later', () => {
  const { run, replan } = setup([task('a', [30, 30])]);
  let s = tap(run, 'delay', at(0), replan);
  s = tap(s, 'delay:15', at(0), replan);
  assert.equal(startOf(s, 'a-1'), at(45));
});

test('completed steps are never planned again', () => {
  const { run, replan } = setup([task('a', [30, 30, 30])]);
  let s = tap(run, 'start', at(0), replan);
  s = tap(s, 'done', at(30), replan);
  s = tap(s, 'stop', at(40), replan);
  const everything = [s.current?.item.stepId, ...stepsLeft(s).map((i) => i.stepId)].filter(Boolean);
  assert.ok(!everything.includes('a-0'));
});

test('a task added during a run joins the plan, and the running step is untouched', () => {
  const { run, replan } = setup([task('a', [30])]);
  let s = tap(run, 'start', at(0), replan);
  const both = [task('a', [30]), task('b', [20])];
  s = replanNow(s, at(10), makeReplanner(both, everyDay(), buildPlan));
  assert.equal(s.current.item.stepId, 'a-0');
  assert.deepEqual(stepsLeft(s).map((i) => i.stepId), ['b-0']);
  assert.equal(startOf(s, 'b-0'), at(30));
});

test('steps that were not reached today move to the next days', () => {
  const { run } = setup([task('a', [60, 60, 60])]); // 3 hours: 16:00-19:00 + breaks
  // Nothing was answered until 20:30. Only 30 minutes of the window are left.
  const replan = makeReplanner([task('a', [60, 60, 60])], everyDay(), buildPlan);
  let s = replanNow(run, at(4 * 60 + 30), replan);
  const day = (ms) => toDateKey(new Date(ms));
  for (const i of stepsLeft(s)) {
    assert.equal(
      new Date(i.plannedStart).getHours() >= 16 && new Date(i.plannedStart).getHours() < 21,
      true,
      'every step sits inside the working window',
    );
  }
  assert.ok(stepsLeft(s).some((i) => day(i.plannedStart) !== day(T0)), 'something moved to a later day');
});

test('overload: a step that only fits before the deadline by going over 3 hours is placed there, with a warning', () => {
  // 4 hours of work due today, window 16:00-21:00: it fits only by going over the 3-hour maximum.
  const t = task('a', [60, 60, 60, 60], { deadline: '2026-12-20', deadlineIsAutomatic: false });
  const plan = buildPlan([t], everyDay(), new Date(T0));
  assert.equal(plan.clashes.length, 0, 'no clash: everything is placed');
  assert.equal(plan.overloads.length, 1, 'but the overloaded day is flagged');
  assert.equal(plan.overloads[0].dateKey, '2026-12-20');
  assert.ok(plan.overloads[0].plannedMinutes > 180);
  assert.ok(plan.overloads[0].options.length >= 2 && plan.overloads[0].options.length <= 3);
});

test('no overload warning when the day stays within the maximum', () => {
  const plan = buildPlan([task('a', [60, 60])], everyDay(), new Date(T0));
  assert.equal(plan.overloads.length, 0);
});

test('the daily maximum counts work already done today when re-planning', () => {
  const t = task('a', [60, 60, 60]);
  const plan = buildPlan([t], everyDay(), new Date(T0), 180, { workToday: 120 });
  const today = plan.items.filter((i) => i.kind === 'step' && toDateKey(i.start) === '2026-12-20');
  assert.equal(today.length, 1, 'only one more hour fits today');
});

test('re-planning keeps the run valid: no more than 3 notifications per waiting period', () => {
  const { run, replan } = setup([task('a', [30, 30, 30])]);
  let s = tap(run, 'delay', at(0), replan);
  s = tap(s, 'delay:5', at(0), replan);
  const count = s.shown.filter((x) => x.period === s.shown[0].period).length;
  assert.ok(count <= 3);
});
