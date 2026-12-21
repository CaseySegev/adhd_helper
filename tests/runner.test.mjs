// Piece 4 checks (the rules of the notifications). Run with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { MIN, advance, dropTask, runIsEmpty, startRun, tap, upcoming } from '../src/runner.ts';

const T0 = new Date(2026, 11, 20, 16, 0).getTime(); // Sunday 16:00
const at = (minutes) => T0 + minutes * MIN;

function step(id, estimate, startMin) {
  return {
    kind: 'step',
    stepId: id,
    taskId: 't1',
    title: `Step ${id}`,
    finishLine: `${id} is finished`,
    stepType: 'writing',
    category: 'School',
    estimateMinutes: estimate,
    plannedStart: at(startMin),
  };
}
const brk = (startMin, minutes = 10) => ({ kind: 'break', minutes, plannedStart: at(startMin) });
const ids = (prompt) => prompt.buttons.map((b) => b.id);

// Gets a state where the first step's start prompt has been delayed twice and the "What's in the way?" prompt is up.
function reachWhatsInTheWay(items = [step('a', 30, 0), step('b', 30, 30)]) {
  let s = startRun(items, at(0));
  s = tap(s, 'delay', at(0));
  s = tap(s, 'delay:5', at(0));
  s = advance(s, at(5));
  s = tap(s, 'delay', at(5));
  s = tap(s, 'delay:5', at(5));
  s = advance(s, at(10));
  return s;
}

test('a start prompt appears at the planned time with Start / Delay / Smaller first step', () => {
  const s = startRun([step('a', 30, 0)], at(-30)); // started early: nothing yet
  assert.equal(s.open, null);
  const later = advance(s, at(0));
  assert.equal(later.open.kind, 'startPrompt');
  assert.deepEqual(later.open.buttons.map((b) => b.label), ['Start', 'Delay', 'Smaller first step']);
  assert.equal(later.open.title, 'Step a'); // the step name is on the lock screen
});

test('with no answer: 2 reminders, 5 minutes apart, then the plan pauses', () => {
  let s = startRun([step('a', 30, 0)], at(0));
  assert.equal(s.shown.length, 1);
  s = advance(s, at(5));
  s = advance(s, at(10));
  assert.deepEqual(s.shown.map((x) => x.at), [at(0), at(5), at(10)]);
  assert.equal(s.shown[2].prompt.strong, true); // the second reminder is stronger
  assert.equal(s.shown[1].prompt.strong, false);
  assert.equal(s.paused, null);
  s = advance(s, at(15.1));
  assert.equal(s.paused.where, 'start');
  s = advance(s, at(120));
  assert.equal(s.shown.length, 3); // nothing more is sent
});

test('after 2 delays, Delay is gone and "What\'s in the way?" shows 4 answers', () => {
  const s = reachWhatsInTheWay();
  assert.equal(s.open.kind, 'whatsInTheWay');
  assert.deepEqual(ids(s.open), ['reason:big', 'reason:low', 'reason:distracted', 'reason:time']);
  assert.ok(!ids(s.open).includes('delay'));
});

test('each "What\'s in the way?" answer leads to its matching option, and is saved', () => {
  // Too big -> Smaller first step
  let s = tap(reachWhatsInTheWay(), 'reason:big', at(10));
  assert.ok(s.current.starterFor, 'a starter step should be running');
  assert.equal(s.current.item.estimateMinutes, 3);
  assert.equal(s.reasons[0].reason, 'too-big');

  // Low energy -> Stop for now
  s = tap(reachWhatsInTheWay(), 'reason:low', at(10));
  assert.deepEqual(s.requeued, ['a']);
  assert.equal(s.reasons[0].reason, 'low-energy');

  // Not the right time -> Stop for now
  s = tap(reachWhatsInTheWay(), 'reason:time', at(10));
  assert.deepEqual(s.requeued, ['a']);
  assert.equal(s.reasons[0].reason, 'not-the-right-time');

  // Distracted -> Start now, or Smaller first step
  s = tap(reachWhatsInTheWay(), 'reason:distracted', at(10));
  assert.equal(s.open.kind, 'distractedChoice');
  assert.deepEqual(ids(s.open), ['start', 'smaller']);
  assert.equal(s.reasons[0].reason, 'distracted');
});

test('a 50-minute step: check-ins at 5 and 2.5 minutes left', () => {
  let s = startRun([step('a', 50, 0)], at(0));
  s = tap(s, 'start', at(0));
  const ahead = upcoming(s, at(0));
  assert.deepEqual(ahead.map((x) => x.at), [at(45), at(47.5)]);
  assert.ok(ahead.every((x) => x.prompt.kind === 'checkIn'));
  assert.deepEqual(ids(ahead[0].prompt), ['done', 'keep', 'stop']);
});

test('the second check-in only comes if the first got no answer', () => {
  let s = startRun([step('a', 50, 0)], at(0));
  s = tap(s, 'start', at(0));
  s = advance(s, at(45));
  assert.equal(s.shown.filter((x) => x.prompt.kind === 'checkIn').length, 1);
  s = tap(s, 'done', at(46)); // answered
  s = advance(s, at(50));
  assert.equal(s.shown.filter((x) => x.prompt.kind === 'checkIn').length, 1);
});

test('no answer to the check-ins: the plan pauses when the step\'s time runs out', () => {
  let s = startRun([step('a', 50, 0)], at(0));
  s = tap(s, 'start', at(0));
  s = advance(s, at(49));
  assert.equal(s.paused, null);
  s = advance(s, at(50.1));
  assert.equal(s.paused.where, 'end');
  assert.equal(s.shown.filter((x) => x.prompt.kind === 'checkIn').length, 2);
});

test('a 3-minute step gets one check-in at the end and no early reminder', () => {
  let s = startRun([step('a', 3, 0)], at(0));
  s = tap(s, 'start', at(0));
  assert.deepEqual(upcoming(s, at(0)).map((x) => x.at), [at(3)]);
  s = advance(s, at(2.9));
  assert.equal(s.shown.filter((x) => x.prompt.kind === 'checkIn').length, 0);
  s = advance(s, at(3));
  assert.equal(s.shown.filter((x) => x.prompt.kind === 'checkIn').length, 1);
  s = advance(s, at(4));
  assert.equal(s.paused.where, 'end'); // no answer: the plan pauses
});

test('"Keep going" only appears with the check-in near the end, not while a step has plenty of time', () => {
  let s = startRun([step('a', 50, 0)], at(0));
  s = tap(s, 'start', at(0));
  s = advance(s, at(20));
  assert.equal(s.open, null); // nothing waiting: Done and Stop for now are available in the app
  const tried = tap(s, 'keep', at(20));
  assert.equal(tried.current.endsAt, s.current.endsAt); // nothing changed
  assert.equal(tried.open, null);

  s = advance(s, at(45)); // the first check-in
  assert.deepEqual(ids(s.open), ['done', 'keep', 'stop']);
  s = tap(s, 'keep', at(45));
  assert.equal(s.open.kind, 'keepGoingChoice');
});

test('after "Keep going", the same reminder rule applies to the added time', () => {
  let s = startRun([step('a', 30, 0)], at(0));
  s = tap(s, 'start', at(0));
  s = advance(s, at(27));
  s = tap(s, 'keep', at(27));
  assert.deepEqual(ids(s.open), ['keep:5', 'keep:10', 'keep:15']);
  s = tap(s, 'keep:10', at(27));
  assert.equal(s.current.endsAt, at(40)); // 30 + 10 more
  // 10 added minutes: first reminder 1 minute before the new end, second halfway to the end
  assert.deepEqual(upcoming(s, at(27)).map((x) => x.at), [at(39), at(39.5)]);
});

test('one waiting period never sends more than 3 notifications (random walk)', () => {
  let seed = 7;
  const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let run = 0; run < 150; run++) {
    const items = [step('a', 30, 0), step('b', 20, 30), brk(50), step('c', 50, 60), step('d', 3, 110), step('e', 40, 115)];
    let s = startRun(items, at(0));
    let now = at(0);
    for (let i = 0; i < 40; i++) {
      now += Math.floor(rand() * 9) * MIN;
      s = advance(s, now);
      if (s.open && rand() < 0.7) {
        const pick = s.open.buttons[Math.floor(rand() * s.open.buttons.length)];
        if (pick) s = tap(s, pick.id, now);
      }
      const perPeriod = {};
      for (const x of s.shown) perPeriod[x.period] = (perPeriod[x.period] ?? 0) + 1;
      for (const [period, n] of Object.entries(perPeriod)) {
        assert.ok(n <= 3, `period ${period} sent ${n} notifications`);
      }
    }
  }
});

test('actual time runs from Start to Done, so delays do not count', () => {
  let s = startRun([step('a', 30, 0)], at(0));
  s = tap(s, 'delay', at(1));
  s = tap(s, 'delay:10', at(1));
  s = advance(s, at(11));
  s = tap(s, 'start', at(11));
  s = tap(s, 'done', at(41));
  assert.equal(s.records.length, 1);
  assert.equal(s.records[0].actualMinutes, 30);
  assert.equal(s.records[0].delaysUsed, 1);
});

test('an early Done offers Start next / 5-minute break', () => {
  const items = [step('a', 30, 0), step('b', 30, 30)];
  let s = startRun(items, at(0));
  s = tap(s, 'start', at(0));
  s = tap(s, 'done', at(20)); // 10 minutes early
  assert.equal(s.open.kind, 'earlyFinish');
  assert.deepEqual(s.open.buttons.map((b) => b.label), ['Start next', '5-minute break']);

  // Start next: the next step's timer begins now
  const next = tap(s, 'next', at(20));
  assert.equal(next.current.item.stepId, 'b');
  assert.equal(next.current.startedAt, at(20));

  // 5-minute break, then the next step's start prompt
  let brk5 = tap(s, 'break5', at(20));
  assert.equal(brk5.open.kind, 'breakTime');
  brk5 = advance(brk5, at(25));
  assert.equal(brk5.open.kind, 'startPrompt');
  assert.equal(brk5.open.title, 'Step b');
});

test('finishing on time shows the next step at its planned time, with no early-finish menu', () => {
  const items = [step('a', 30, 0), step('b', 30, 45)];
  let s = startRun(items, at(0));
  s = tap(s, 'start', at(0));
  s = tap(s, 'done', at(30));
  assert.equal(s.open, null);
  s = advance(s, at(45));
  assert.equal(s.open.kind, 'startPrompt');
});

test('a break can be shortened to 5 minutes but not skipped', () => {
  const items = [step('a', 30, 0), step('b', 30, 30), brk(60), step('c', 30, 70)];
  let s = startRun(items, at(0));
  s = tap(s, 'start', at(0));
  s = tap(s, 'done', at(30));
  s = advance(s, at(30));
  s = tap(s, 'start', at(30));
  s = tap(s, 'done', at(60));
  assert.equal(s.open.kind, 'breakTime');
  assert.deepEqual(ids(s.open), ['shorten']); // there is no skip button

  const pressed = tap(s, 'skip', at(61)); // a made-up button does nothing
  assert.deepEqual(pressed.open, s.open);

  // full break: the next prompt comes after 10 minutes
  const full = advance(s, at(69));
  assert.equal(full.open.kind, 'breakTime');
  assert.equal(advance(s, at(70)).open.kind, 'startPrompt');

  // shortened break: after 5 minutes
  const short = tap(s, 'shorten', at(61));
  assert.equal(advance(short, at(64)).open, null);
  assert.equal(advance(short, at(65)).open.kind, 'startPrompt');
});

test('after 2 shortened breaks in a row, the next break reminds the user to take it in full', () => {
  const items = [step('a', 30, 0), brk(30), step('b', 30, 40), brk(70), step('c', 30, 80), brk(110), step('d', 30, 120)];
  let s = startRun(items, at(0));
  let now = 0;
  const work = () => {
    s = advance(s, at(now));
    s = tap(s, 'start', at(now));
    now += 30;
    s = tap(s, 'done', at(now));
  };
  work(); // a
  s = tap(s, 'shorten', at(now)); // break 1 shortened
  now += 5;
  s = advance(s, at(now));
  work(); // b
  assert.ok(!s.open.body.includes('in full'), 'only one shortened so far');
  s = tap(s, 'shorten', at(now)); // break 2 shortened
  now += 5;
  s = advance(s, at(now));
  work(); // c
  assert.equal(s.open.kind, 'breakTime');
  assert.match(s.open.body, /in full/);
});

test('"Smaller first step" runs a 3-minute starter, then the rest of the step follows', () => {
  let s = startRun([step('a', 40, 0)], at(0));
  s = tap(s, 'smaller', at(0));
  assert.equal(s.current.starterFor.stepId, 'a');
  s = tap(s, 'done', at(3));
  assert.equal(s.records[0].isStarter, true);
  assert.equal(s.open.kind, 'startPrompt'); // the original step again
  assert.deepEqual(ids(s.open), ['start', 'delay']); // no second "Smaller first step"
  s = tap(s, 'start', at(4));
  assert.equal(s.current.item.estimateMinutes, 40);
});

test('deleting a task takes its steps out of a run that is going', () => {
  const other = (id, est, startMin) => ({ ...step(id, est, startMin), taskId: 't2' });
  const items = [step('a', 30, 0), other('x', 20, 30), step('b', 30, 50)];
  let s = startRun(items, at(0));
  s = tap(s, 'start', at(0));

  // removing a later task's step: the current step carries on, the queue loses that step
  let removed = dropTask(s, 't2', at(5));
  assert.equal(removed.current.item.stepId, 'a');
  assert.deepEqual(removed.queue.map((i) => i.stepId), ['b']);

  // removing the task of the current step: the run moves on to the next one
  removed = dropTask(s, 't1', at(5));
  assert.equal(removed.current.item.stepId, 'x');
  assert.equal(advance(removed, at(30)).open.kind, 'startPrompt'); // at that step's planned time
  assert.equal(runIsEmpty(dropTask(removed, 't2', at(6))), true);
});

test('"Stop for now" sends the step back to the queue', () => {
  let s = startRun([step('a', 30, 0), step('b', 30, 30)], at(0));
  s = tap(s, 'start', at(0));
  s = advance(s, at(27));
  s = tap(s, 'stop', at(28));
  assert.deepEqual(s.requeued, ['a']);
  assert.equal(s.current.item.stepId, 'b');
});

test('prompts that need an answer stay until answered, and every button can be pressed from the notification', () => {
  const items = [step('a', 30, 0), step('b', 20, 30), brk(50), step('c', 25, 60)];
  let s = startRun(items, at(0));
  const all = [];
  let now = 0;
  for (let i = 0; i < 12; i++) {
    s = advance(s, at(now));
    all.push(...s.shown.map((x) => x.prompt));
    if (!s.open) {
      now += 5;
      continue;
    }
    const id = ids(s.open).includes('start') ? 'start' : ids(s.open).includes('done') ? 'done' : ids(s.open)[0];
    if (id) s = tap(s, id, at(now));
    now += 10;
  }
  for (const p of all) {
    if (p.kind === 'startPrompt' || p.kind === 'checkIn') assert.equal(p.sticky, true);
    assert.ok(p.buttons.length <= 4);
  }
  assert.ok(all.some((p) => p.kind === 'checkIn'));
});

test('a normal step sends about 2 notifications when answered right away (start prompt and one check-in)', () => {
  let s = startRun([step('a', 30, 0)], at(0));
  s = tap(s, 'start', at(0));
  s = advance(s, at(27));
  s = tap(s, 'done', at(27));
  assert.equal(s.shown.length, 2);
});
