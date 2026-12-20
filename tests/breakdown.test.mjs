// Piece 2 checks. Run with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_ESTIMATE_MINUTES,
  MAX_STEPS,
  MIN_ESTIMATE_MINUTES,
  SOFT_STEP_CAP_MINUTES,
  STEP_TYPES,
  addStep,
  estimateFromRatio,
  nudgeEstimate,
  ratioFromEstimate,
  removeStep,
  setEstimate,
  standInBreakdown,
  stepProblem,
  subjectOf,
  suggestCategory,
  updateStep,
} from '../src/breakdown.ts';

const SAMPLES = [
  'Write a history essay, due Friday',
  'clean my room',
  'study for my biology exam',
  'renew my passport',
  'plan my sister\'s birthday party',
];

async function stepsFor(description) {
  return standInBreakdown(description, suggestCategory(description));
}

test('"Write a history essay, due Friday" gives 10 steps or fewer', async () => {
  const steps = await stepsFor('Write a history essay, due Friday');
  assert.ok(steps.length > 0 && steps.length <= MAX_STEPS);
});

test('every step has a clear finish line, a step type and an estimate', async () => {
  for (const text of SAMPLES) {
    for (const step of await stepsFor(text)) {
      assert.equal(stepProblem(step), null, `${text}: ${step.title}`);
      assert.ok(step.finishLine.length >= 20, `finish line too vague: ${step.finishLine}`);
      assert.ok(STEP_TYPES.includes(step.stepType));
      assert.ok(step.estimateMinutes > 0);
    }
  }
});

test('with no history, the estimate is the base time plus a 25% buffer', async () => {
  for (const text of SAMPLES) {
    for (const step of await stepsFor(text)) {
      assert.equal(step.estimateMinutes, Math.round(step.baseMinutes * 1.25));
    }
  }
});

test('before the buffer, no step is planned at more than about 1 hour', async () => {
  for (const text of SAMPLES) {
    for (const step of await stepsFor(text)) {
      assert.ok(step.baseMinutes <= SOFT_STEP_CAP_MINUTES, `${step.title}: ${step.baseMinutes}`);
    }
  }
});

test('the tool suggests a sensible category', () => {
  assert.equal(suggestCategory('Write a history essay, due Friday'), 'School');
  assert.equal(suggestCategory('clean my room'), 'Cleaning');
  assert.equal(suggestCategory('renew my passport'), 'Errands');
  assert.equal(suggestCategory('plan a surprise'), 'Other');
});

test('the due date part is left out of step text', () => {
  assert.equal(subjectOf('Write a history essay, due Friday'), 'Write a history essay');
});

test('steps can be edited, added and removed', async () => {
  let steps = await stepsFor('Write a history essay, due Friday');
  const first = steps[0];

  steps = updateStep(steps, first.id, { title: 'My own first step' });
  assert.equal(steps[0].title, 'My own first step');

  // an edit that would leave the step without a finish line is not accepted
  steps = updateStep(steps, first.id, { finishLine: '   ' });
  assert.notEqual(steps[0].finishLine.trim(), '');

  const before = steps.length;
  steps = addStep(steps, 'Ask teacher about length', 'You have the page limit written down');
  assert.equal(steps.length, before + 1);

  steps = removeStep(steps, first.id);
  assert.equal(steps.length, before);
  assert.ok(!steps.some((s) => s.id === first.id));
});

test('a step\'s time can be nudged a little, and stays between 5 and 120 minutes', async () => {
  let steps = await stepsFor('Write a history essay, due Friday');
  const id = steps[0].id;
  const before = steps[0].estimateMinutes;

  steps = nudgeEstimate(steps, id, 5);
  assert.equal(steps[0].estimateMinutes, before + 5);
  assert.equal(steps[0].estimateEdited, true);

  steps = nudgeEstimate(steps, id, -10);
  assert.equal(steps[0].estimateMinutes, before - 5);

  assert.equal(setEstimate(steps, id, 1)[0].estimateMinutes, MIN_ESTIMATE_MINUTES);
  assert.equal(setEstimate(steps, id, 999)[0].estimateMinutes, MAX_ESTIMATE_MINUTES);
  // other steps are untouched
  assert.equal(steps[1].estimateEdited, undefined);
});

test('the time slider snaps to 5-minute intervals between 5 and 120 minutes', () => {
  assert.equal(estimateFromRatio(0), MIN_ESTIMATE_MINUTES);
  assert.equal(estimateFromRatio(1), MAX_ESTIMATE_MINUTES);
  assert.equal(estimateFromRatio(-3), MIN_ESTIMATE_MINUTES); // dragging past the ends is fine
  assert.equal(estimateFromRatio(7), MAX_ESTIMATE_MINUTES);
  for (let i = 0; i <= 100; i++) {
    const m = estimateFromRatio(i / 100);
    assert.equal(m % 5, 0);
    assert.ok(m >= MIN_ESTIMATE_MINUTES && m <= MAX_ESTIMATE_MINUTES);
  }
  // the handle sits where the time is, and going there and back gives the same time
  for (let m = 5; m <= 120; m += 5) assert.equal(estimateFromRatio(ratioFromEstimate(m)), m);
});

test('a step the user adds can have its own time', async () => {
  let steps = await stepsFor('clean my room');
  steps = addStep(steps, 'Water the plants', 'All plants are watered', 15);
  const added = steps[steps.length - 1];
  assert.equal(added.estimateMinutes, 15);
  assert.equal(added.estimateEdited, true);
});

test('a task can never go past 10 steps', async () => {
  let steps = await stepsFor('Write a history essay, due Friday');
  for (let i = 0; i < 5; i++) steps = addStep(steps, `Extra ${i}`, `Extra ${i} is finished`);
  assert.equal(steps.length, MAX_STEPS);
});
