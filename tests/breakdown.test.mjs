// Piece 2 checks. Run with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_STEPS,
  SOFT_STEP_CAP_MINUTES,
  STEP_TYPES,
  addStep,
  removeStep,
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

test('a task can never go past 10 steps', async () => {
  let steps = await stepsFor('Write a history essay, due Friday');
  for (let i = 0; i < 5; i++) steps = addStep(steps, `Extra ${i}`, `Extra ${i} is finished`);
  assert.equal(steps.length, MAX_STEPS);
});
