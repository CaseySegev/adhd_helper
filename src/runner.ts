// Notifications rules engine (piece 4). Pure logic, no phone features.
//
// This file decides WHAT notification goes out WHEN, and what every button does.
// It never talks to the phone. A separate piece of code (the adapter) will turn
// `upcoming(state)` into real phone notifications and feed button taps back into `tap`.
//
// How to read it:
// - `state` is plain data. Every function returns a NEW state (the old one is untouched).
// - `timers` is "what happens next, and when": a notification to show, or the plan pausing.
// - `advance(state, now)` lets time pass: every timer that is due goes off.
// - `tap(state, buttonId, now)` is the user pressing a button on a notification.

import type { Clash, Overload, Plan, PlanExtras, buildPlan as BuildPlanFn } from './scheduling';
import type { Task } from './breakdown';
import type { WorkingHours } from './settings';

export const MIN = 60000;
export const DELAY_CHOICES = [5, 10, 15];
export const KEEP_GOING_CHOICES = [5, 10, 15];
export const MAX_DELAYS = 2;
export const REMINDER_GAP_MIN = 5;
export const STARTER_MINUTES = 3; // the "Smaller first step" is 2-5 minutes
export const SHORT_BREAK_MINUTES = 5;

// ---------- Shapes ----------

export type EngineStep = {
  kind: 'step';
  stepId: string;
  taskId: string;
  title: string;
  finishLine: string;
  stepType: string;
  category: string;
  estimateMinutes: number;
  plannedStart: number; // ms
};
export type EngineBreak = { kind: 'break'; minutes: number; plannedStart: number };
export type EngineItem = EngineStep | EngineBreak;

export type Button = { id: string; label: string };

export type PromptKind =
  | 'startPrompt'
  | 'whatsInTheWay'
  | 'distractedChoice'
  | 'checkIn'
  | 'breakTime'
  | 'delayChoice'
  | 'keepGoingChoice'
  | 'earlyFinish';

export type Prompt = {
  kind: PromptKind;
  stepId: string | null;
  title: string; // shown on the lock screen
  body: string;
  buttons: Button[];
  sticky: boolean; // stays until answered
  reminder: 0 | 1 | 2; // 0 = the first notification, 1 and 2 = reminders
  strong: boolean; // the second reminder is louder with a longer vibration
};

type Timer =
  | { at: number; group: 'step' | 'break'; action: 'notify'; period: number; prompt: Prompt }
  | { at: number; group: 'step'; action: 'pause'; where: 'start' | 'end' }
  | { at: number; group: 'break'; action: 'breakEnds' };

export type Shown = { at: number; period: number; prompt: Prompt };

export type TimeRecord = {
  stepId: string;
  taskId: string;
  title: string;
  stepType: string;
  category: string;
  startedAt: number;
  doneAt: number;
  actualMinutes: number | null; // null = the user still needs to say roughly how long it took
  estimateMinutes: number;
  delaysUsed: number;
  isStarter: boolean;
};

export type DelayReason = {
  stepId: string;
  taskId: string;
  stepType: string;
  reason: 'too-big' | 'low-energy' | 'distracted' | 'not-the-right-time';
  at: number;
};

type Current = {
  item: EngineStep;
  starterFor: EngineStep | null; // set while the 2-5 minute starter is running
  stage: 'prompt' | 'running';
  delaysUsed: number;
  starterDone: boolean;
  startedAt: number | null;
  endsAt: number | null;
};

export type RunState = {
  queue: EngineItem[]; // what comes after the current item
  current: Current | null;
  timers: Timer[];
  shown: Shown[]; // every notification that has gone out
  open: Prompt | null; // the prompt waiting for an answer right now
  paused: { where: 'start' | 'end'; stepId: string } | null;
  breakInfo: { startedAt: number; minutes: number; planned: boolean; shortened: boolean } | null;
  shortenedInRow: number;
  workSinceBreak: number; // minutes
  requeued: string[]; // step ids that went back to the queue ("Stop for now")
  deferred: Record<string, number>; // stepId -> the earliest moment it may be planned again (the next day)
  warnings: { clashes: Clash[]; overloads: Overload[] }; // from the latest re-plan
  records: TimeRecord[];
  reasons: DelayReason[];
  periodCounter: number;
  held?: Record<string, { remaining: number; spent: number }>; // steps put on hold when another was started early
  testMode?: boolean; //"Try it now" runs ignore working hours and deadlines, also when re-planning
};

// Called after a button changes the timing of the day. It returns the new plan for everything
// not yet done, and the engine adopts it (this is what "Postponement" means).
export type ReplanResult = { items: EngineItem[]; clashes: Clash[]; overloads: Overload[] };
export type Replanner = (state: RunState, now: number) => ReplanResult;

// ---------- Building the starting state ----------

// Turns the scheduler's plan into the list the engine walks through.
export function itemsFromPlan(plan: Plan, tasks: Task[]): EngineItem[] {
  const items: EngineItem[] = [];
  for (const p of plan.items) {
    if (p.kind === 'break') {
      items.push({
        kind: 'break',
        minutes: Math.round((p.end.getTime() - p.start.getTime()) / MIN),
        plannedStart: p.start.getTime(),
      });
      continue;
    }
    const task = tasks.find((t) => t.id === p.taskId);
    const step = task?.steps.find((s) => s.id === p.stepId);
    if (!task || !step) continue;
    items.push({
      kind: 'step',
      stepId: step.id,
      taskId: task.id,
      title: step.title,
      finishLine: step.finishLine,
      stepType: step.stepType,
      category: task.category,
      estimateMinutes: Math.round((p.end.getTime() - p.start.getTime()) / MIN),
      plannedStart: p.start.getTime(),
    });
  }
  return items;
}

export function startRun(items: EngineItem[], now: number): RunState {
  const s: RunState = {
    queue: [...items],
    current: null,
    timers: [],
    shown: [],
    open: null,
    paused: null,
    breakInfo: null,
    shortenedInRow: 0,
    workSinceBreak: 0,
    requeued: [],
    deferred: {},
    warnings: { clashes: [], overloads: [] },
    records: [],
    reasons: [],
    periodCounter: 0,
  };
  goToNext(s, now);
  return advance(s, now);
}

// ---------- Re-planning (Postponement) ----------

// When everything currently in progress will be over (a step running, a prompt waiting, or a break).
export function committedUntil(s: RunState, now: number): number {
  const c = s.current;
  if (c) {
    if (c.stage === 'running' && c.endsAt !== null) {
      const end = Math.max(c.endsAt, now);
      return c.starterFor ? end + c.starterFor.estimateMinutes * MIN : end;
    }
    // Waiting to start: assume it starts when the prompt is answered (a delay pushes that later).
    const promptTimes = s.timers
      .filter((t) => t.group === 'step' && t.action === 'notify')
      .map((t) => t.at)
      .sort((a, b) => a - b);
    const start = s.open ? now : Math.max(now, promptTimes[0] ?? now);
    return start + c.item.estimateMinutes * MIN;
  }
  if (s.breakInfo) {
    const length = s.breakInfo.shortened ? SHORT_BREAK_MINUTES : s.breakInfo.minutes;
    return Math.max(now, s.breakInfo.startedAt + length * MIN);
  }
  return now;
}

// Builds the function the engine calls after timing changes: re-run the scheduler from
// "where the day is now", leaving out what is done or in progress.
export function makeReplanner(
  tasks: Task[],
  hours: WorkingHours,
  buildPlan: typeof BuildPlanFn,
  alreadyDoneStepIds: string[] = [],
  maxDayMinutes = 180,
): Replanner {
  return (s, nowMs) => {
    const now = new Date(nowMs);
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const abs = (ms: number) => Math.ceil((ms - midnight) / MIN);
    const sameDayAsNow = (ms: number) => ms >= midnight && ms < midnight + 86400000;

    const c = s.current;
    const inProgress = c ? [(c.starterFor ?? c.item).stepId] : [];
    const done = [...alreadyDoneStepIds, ...s.records.filter((r) => !r.isStarter).map((r) => r.stepId)];
    const committedMinutes = c
      ? c.starterFor
        ? c.item.estimateMinutes + c.starterFor.estimateMinutes
        : c.item.estimateMinutes
      : 0;
    const workedToday = s.records
      .filter((r) => sameDayAsNow(r.doneAt))
      .reduce((sum, r) => sum + (r.actualMinutes ?? r.estimateMinutes), 0);

    const notBeforeDay: Record<string, number> = {};
    for (const [stepId, ms] of Object.entries(s.deferred ?? {})) {
      notBeforeDay[stepId] = Math.max(0, Math.round((ms - midnight) / 86400000));
    }

    const extra: PlanExtras = {
      cursorAbs: Math.max(abs(nowMs), abs(committedUntil(s, nowMs))),
      workToday: workedToday + committedMinutes,
      sinceBreak: s.workSinceBreak + committedMinutes,
      excludeStepIds: [...done, ...inProgress],
      notBeforeDay,
      estimateOverride: Object.fromEntries(Object.entries(s.held ?? {}).map(([id, h]) => [id, h.remaining])),
    };
    const plan = buildPlan(tasks, hours, now, maxDayMinutes, extra);
    return { items: itemsFromPlan(plan, tasks), clashes: plan.clashes, overloads: plan.overloads };
  };
}

function reflow(s: RunState, now: number, replan?: Replanner) {
  if (!replan) return;
  const r = replan(s, now);
  s.queue = r.items;
  s.warnings = { clashes: r.clashes, overloads: r.overloads };
}

// Re-plans without any button press, for example when a task was added or the working hours changed,
// or when the day's window has closed and steps were not reached (they move to the next days).
export function replanNow(state: RunState, now: number, replan: Replanner): RunState {
  const s = advance(state, now);
  reflow(s, now, replan);
  // If nothing is going on, pick up the first step of the new plan.
  if (!s.current && !s.open && !s.breakInfo && s.queue.length > 0) goToNext(s, now);
  return advance(s, now);
}

// ---------- Small helpers ----------

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

function sameDay(a: number, b: number): boolean {
  const x = new Date(a);
  const y = new Date(b);
  return (
    x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate()
  );
}

function prompt(p: Partial<Prompt> & Pick<Prompt, 'kind' | 'title' | 'body' | 'buttons'>): Prompt {
  return { stepId: null, sticky: true, reminder: 0, strong: false, ...p };
}

function clearStepTimers(s: RunState) {
  s.timers = s.timers.filter((t) => t.group !== 'step');
}

// ---------- The prompts ----------

function startPromptFor(c: Current, reminder: 0 | 1 | 2): Prompt {
  const item = c.item;
  const prefix = reminder > 0 ? 'Reminder: ' : '';
  if (c.delaysUsed >= MAX_DELAYS) {
    // No more "Delay": ask what's in the way instead. The question is about the plan, not the user.
    return prompt({
      kind: 'whatsInTheWay',
      stepId: item.stepId,
      title: item.title,
      body: `${prefix}What's in the way?`,
      buttons: [
        { id: 'reason:big', label: 'Too big' },
        { id: 'reason:low', label: 'Low energy' },
        { id: 'reason:distracted', label: 'Distracted' },
        { id: 'reason:time', label: 'Not the right time' },
      ],
      reminder,
      strong: reminder === 2,
    });
  }
  const buttons: Button[] = [
    { id: 'start', label: 'Start' },
    { id: 'delay', label: 'Delay' },
  ];
  if (!c.starterDone) buttons.push({ id: 'smaller', label: 'Smaller first step' });
  return prompt({
    kind: 'startPrompt',
    stepId: item.stepId,
    title: item.title,
    body: `${prefix}Start now? About ${item.estimateMinutes} min`,
    buttons,
    reminder,
    strong: reminder === 2,
  });
}

function checkInFor(c: Current, reminder: 1 | 2): Prompt {
  return prompt({
    kind: 'checkIn',
    stepId: c.item.stepId,
    title: c.item.title,
    body: `Done when: ${c.item.finishLine}`,
    buttons: [
      { id: 'done', label: 'Done' },
      { id: 'keep', label: 'Keep going' },
      { id: 'stop', label: 'Stop for now' },
    ],
    reminder,
    strong: reminder === 2,
  });
}

// ---------- Issuing notifications ----------

// A "waiting period": a prompt, then up to 2 reminders 5 minutes apart, then the plan pauses.
function issueStartPrompt(s: RunState, at: number) {
  const c = s.current!;
  const period = ++s.periodCounter;
  const timers: Timer[] = [];
  ([0, 1, 2] as const).forEach((n) => {
    timers.push({
      at: at + n * REMINDER_GAP_MIN * MIN,
      group: 'step',
      action: 'notify',
      period,
      prompt: startPromptFor(c, n),
    });
  });
  timers.push({ at: at + 3 * REMINDER_GAP_MIN * MIN, group: 'step', action: 'pause', where: 'start' });
  s.timers.push(...timers);
}

// Check-in reminders for a stretch of working time that ends at `end`.
// `durationMin` is the length of that stretch (the whole step, or just the added time after "Keep going").
function scheduleCheckIns(s: RunState, end: number, durationMin: number) {
  const c = s.current!;
  const period = ++s.periodCounter;
  if (durationMin < 5) {
    // Short steps: no early reminder, just one check-in when the step ends.
    s.timers.push({ at: end, group: 'step', action: 'notify', period, prompt: checkInFor(c, 1) });
  } else {
    const leadMin = Math.min(durationMin * 0.1, 10); // 10% left, but never more than 10 minutes before the end
    const first = end - leadMin * MIN;
    const second = (first + end) / 2; // halfway between the first reminder and the end
    s.timers.push({ at: first, group: 'step', action: 'notify', period, prompt: checkInFor(c, 1) });
    s.timers.push({ at: second, group: 'step', action: 'notify', period, prompt: checkInFor(c, 2) });
  }
  s.timers.push({ at: end, group: 'step', action: 'pause', where: 'end' });
}

function beginRun(s: RunState, now: number) {
  const c = s.current!;
  c.stage = 'running';
  c.startedAt = now; // actual time runs from "Start" to "Done"
  c.endsAt = now + c.item.estimateMinutes * MIN;
  s.open = null;
  clearStepTimers(s);
  scheduleCheckIns(s, c.endsAt, c.item.estimateMinutes);
}

function startCurrent(s: RunState, item: EngineStep, at: number) {
  s.current = {
    item,
    starterFor: null,
    stage: 'prompt',
    delaysUsed: 0,
    starterDone: false,
    startedAt: null,
    endsAt: null,
  };
  clearStepTimers(s);
  issueStartPrompt(s, at);
}

// ---------- Moving on to whatever comes next ----------

// `early` = the user finished before the step's time was up.
function goToNext(s: RunState, now: number, early = false) {
  s.current = null;
  s.open = null;
  clearStepTimers(s);
  while (s.queue.length > 0) {
    const next = s.queue[0];
    if (next.kind === 'break') {
      s.queue.shift();
      // A break only makes sense if there was work to rest from.
      if (s.workSinceBreak >= 1) {
        startBreak(s, next.minutes, now, true);
        return;
      }
      continue;
    }
    s.queue.shift();
    if (early && sameDay(now, next.plannedStart)) {
      // Keep the user in the zone: offer the next step right away.
      s.queue.unshift(next);
      s.open = prompt({
        kind: 'earlyFinish',
        title: 'Finished early',
        body: `Next: ${next.title}`,
        buttons: [
          { id: 'next', label: 'Start next' },
          { id: 'break5', label: '5-minute break' },
        ],
      });
      return;
    }
    startCurrent(s, next, Math.max(now, next.plannedStart));
    return;
  }
}

function startBreak(s: RunState, minutes: number, now: number, planned: boolean) {
  s.breakInfo = { startedAt: now, minutes, planned, shortened: false };
  s.workSinceBreak = 0;
  const reminder = s.shortenedInRow >= 2 ? ' You shortened the last two, so please take this one in full.' : '';
  const canShorten = planned && minutes > SHORT_BREAK_MINUTES;
  const p = prompt({
    kind: 'breakTime',
    title: 'Break time',
    body: `${minutes} minutes.${reminder}`,
    buttons: canShorten ? [{ id: 'shorten', label: 'Shorten to 5 min' }] : [],
    sticky: false,
  });
  s.timers.push({ at: now, group: 'break', action: 'notify', period: ++s.periodCounter, prompt: p });
  s.timers.push({ at: now + minutes * MIN, group: 'break', action: 'breakEnds' });
}

// ---------- Time passing ----------

export function advance(state: RunState, now: number): RunState {
  const s = clone(state);
  for (;;) {
    let idx = -1;
    for (let i = 0; i < s.timers.length; i++) {
      const t = s.timers[i];
      // The plan pauses once a step's time has run out, so a button pressed right at that
      // moment still counts as answered.
      const due = t.action === 'pause' ? t.at < now : t.at <= now;
      if (due && (idx < 0 || t.at < s.timers[idx].at)) idx = i;
    }
    if (idx < 0) break;
    const [t] = s.timers.splice(idx, 1);
    fire(s, t);
  }
  return s;
}

function fire(s: RunState, t: Timer) {
  if (t.action === 'notify') {
    s.shown.push({ at: t.at, period: t.period, prompt: t.prompt });
    s.open = t.prompt;
  } else if (t.action === 'pause') {
    s.paused = { where: t.where, stepId: s.current?.item.stepId ?? '' };
    clearStepTimers(s); // no more reminders: the plan waits for the user
  } else if (t.action === 'breakEnds') {
    // A planned break taken in full ends the "shortened in a row" streak.
    if (s.breakInfo?.planned && !s.breakInfo.shortened) s.shortenedInRow = 0;
    s.breakInfo = null;
    s.open = null;
    // The end of a break is the next step's start prompt.
    while (s.queue.length > 0) {
      const next = s.queue.shift()!;
      if (next.kind === 'step') {
        startCurrent(s, next, t.at);
        return;
      }
    }
  }
}

// ---------- Button taps ----------

function record(s: RunState, now: number, actualMinutes: number | null) {
  const c = s.current!;
  // A step that was put on hold earlier: the time before the hold counts too.
  const before = c.starterFor === null ? s.held?.[c.item.stepId] : undefined;
  if (before && s.held) {
    if (actualMinutes !== null) actualMinutes += before.spent;
    delete s.held[c.item.stepId];
  }
  s.records.push({
    stepId: c.item.stepId,
    taskId: c.item.taskId,
    title: c.item.title,
    stepType: c.item.stepType,
    category: c.item.category,
    startedAt: c.startedAt ?? now,
    doneAt: now,
    actualMinutes,
    estimateMinutes: c.item.estimateMinutes + (before ? Math.round(before.spent) : 0),
    delaysUsed: c.delaysUsed,
    isStarter: c.starterFor !== null,
  });
}

function minutePrompt(kind: 'delayChoice' | 'keepGoingChoice', stepId: string, title: string): Prompt {
  const verb = kind === 'delayChoice' ? 'delay' : 'keep';
  const choices = kind === 'delayChoice' ? DELAY_CHOICES : KEEP_GOING_CHOICES;
  return prompt({
    kind,
    stepId,
    title,
    body: kind === 'delayChoice' ? 'Delay for how long?' : 'How much more time?',
    buttons: choices.map((m) => ({ id: `${verb}:${m}`, label: `${m} minutes` })),
  });
}

// Puts the current step back in the queue ("Stop for now"). Postponement finds it a new slot
// on a later day, and the rest of today moves up.
function stopCurrent(s: RunState, now: number, replan?: Replanner) {
  const c = s.current!;
  const id = (c.starterFor ?? c.item).stepId;
  const d = new Date(now);
  s.requeued.push(id);
  s.deferred = { ...(s.deferred ?? {}), [id]: new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() };
  s.current = null;
  s.open = null;
  clearStepTimers(s);
  reflow(s, now, replan);
  goToNext(s, now);
}

function startStarter(s: RunState, now: number) {
  const c = s.current!;
  const original = c.item;
  const starter: EngineStep = {
    ...original,
    title: `First small bit: ${original.title}`,
    finishLine: 'You have started: something is open and the first small bit is done',
    estimateMinutes: STARTER_MINUTES,
  };
  s.current = { ...c, item: starter, starterFor: original, stage: 'prompt', startedAt: null, endsAt: null };
  beginRun(s, now);
}

export function tap(state: RunState, buttonId: string, now: number, replan?: Replanner): RunState {
  const s = advance(state, now);
  const c = s.current;
  const open = s.open;
  const wasPausedAtEnd = s.paused?.where === 'end';

  // Only buttons that are on the notification can be pressed. While a step is running,
  // the app's own Done and Stop for now buttons also work (for example, finishing early).
  // "Keep going" is only on the check-in, near the end, when adding time makes sense.
  const onNotification = !!open && open.buttons.some((b) => b.id === buttonId);
  const inAppRunning =
    !!c && c.stage === 'running' && ['done', 'stop'].includes(buttonId) && open?.kind !== 'earlyFinish';
  if (!onNotification && !inAppRunning) return s;
  s.paused = null;

  switch (buttonId) {
    case 'start': {
      if (!c) return s;
      beginRun(s, now);
      reflow(s, now, replan); // a late start keeps the step's full length and shifts the rest of the day
      return s;
    }
    case 'delay': {
      if (!c) return s;
      s.open = minutePrompt('delayChoice', c.item.stepId, c.item.title);
      return s;
    }
    case 'smaller': {
      if (!c || c.starterDone) return s;
      clearStepTimers(s);
      startStarter(s, now);
      return s;
    }
    case 'done': {
      if (!c) return s;
      const early = c.endsAt !== null && now < c.endsAt;
      // If the plan paused with the step still running, how long it really took is unknown (piece 6 asks).
      const minutes = wasPausedAtEnd || c.startedAt === null ? null : (now - c.startedAt) / MIN;
      record(s, now, minutes);
      if (minutes !== null && c.starterFor === null) s.workSinceBreak += minutes;
      if (c.starterFor) {
        // The starter is finished: now the rest of the original step.
        const original = c.starterFor;
        s.current = {
          item: original,
          starterFor: null,
          stage: 'prompt',
          delaysUsed: c.delaysUsed,
          starterDone: true,
          startedAt: null,
          endsAt: null,
        };
        clearStepTimers(s);
        s.open = null;
        issueStartPrompt(s, now);
        return advance(s, now);
      }
      s.current = null;
      reflow(s, now, replan); // finishing early moves the rest of the day earlier (late: later)
      goToNext(s, now, early);
      return advance(s, now);
    }
    case 'keep': {
      if (!c) return s;
      s.open = minutePrompt('keepGoingChoice', c.item.stepId, c.item.title);
      return s;
    }
    case 'stop': {
      if (!c) return s;
      stopCurrent(s, now, replan);
      return advance(s, now);
    }
    case 'next': {
      // Early finish: the next step's timer begins now, with no start prompt.
      const next = s.queue.shift();
      if (!next || next.kind !== 'step') return s;
      s.current = {
        item: next,
        starterFor: null,
        stage: 'prompt',
        delaysUsed: 0,
        starterDone: false,
        startedAt: null,
        endsAt: null,
      };
      beginRun(s, now);
      reflow(s, now, replan);
      return s;
    }
    case 'break5': {
      s.open = null;
      startBreak(s, SHORT_BREAK_MINUTES, now, false);
      reflow(s, now, replan); // the next steps start after the break
      return advance(s, now);
    }
    case 'shorten': {
      const b = s.breakInfo;
      if (!b || b.shortened) return s;
      b.shortened = true;
      s.shortenedInRow += 1;
      const endsAt = Math.max(now, b.startedAt + SHORT_BREAK_MINUTES * MIN);
      s.timers = s.timers.filter((t) => t.action !== 'breakEnds');
      s.timers.push({ at: endsAt, group: 'break', action: 'breakEnds' });
      s.open = null;
      reflow(s, now, replan);
      return advance(s, now);
    }
    case 'reason:big':
    case 'reason:low':
    case 'reason:distracted':
    case 'reason:time': {
      if (!c) return s;
      const reason = (
        { 'reason:big': 'too-big', 'reason:low': 'low-energy', 'reason:distracted': 'distracted', 'reason:time': 'not-the-right-time' } as const
      )[buttonId];
      s.reasons.push({ stepId: c.item.stepId, taskId: c.item.taskId, stepType: c.item.stepType, reason, at: now });
      clearStepTimers(s);
      if (reason === 'too-big' && !c.starterDone) {
        startStarter(s, now); // Too big -> Smaller first step
      } else if (reason === 'distracted') {
        // Distracted -> Start now, or Smaller first step
        const buttons: Button[] = [{ id: 'start', label: 'Start now' }];
        if (!c.starterDone) buttons.push({ id: 'smaller', label: 'Smaller first step' });
        s.open = prompt({
          kind: 'distractedChoice',
          stepId: c.item.stepId,
          title: c.item.title,
          body: 'What would help?',
          buttons,
        });
      } else {
        stopCurrent(s, now, replan); // Low energy / Not the right time -> Stop for now (also "too big" after a starter)
      }
      return advance(s, now);
    }
    default: {
      // Choices with minutes: "delay:10", "keep:15"
      if (!c) return s;
      const [verb, value] = buttonId.split(':');
      const minutes = Number(value);
      if (verb === 'delay') {
        c.delaysUsed += 1;
        clearStepTimers(s);
        s.open = null;
        issueStartPrompt(s, now + minutes * MIN);
        reflow(s, now, replan); // a delay pushes the rest of the day later
        return s;
      }
      if (verb === 'keep' && c.endsAt !== null) {
        const newEnd = Math.max(c.endsAt, now) + minutes * MIN;
        c.endsAt = newEnd;
        clearStepTimers(s);
        s.open = null;
        scheduleCheckIns(s, newEnd, minutes); // the same reminder rule applies to the added time
        reflow(s, now, replan); // the rest of the day moves later by the added time
        return s;
      }
      return s;
    }
  }
}

// ---------- Starting a different step early ----------

// The user picks any step from the full plan and starts it now. The step that was running goes on hold
// with its remaining time, and comes back later (the re-plan places it).
export function startEarly(state: RunState, stepId: string, now: number, replan?: Replanner): RunState {
  const s = advance(state, now);
  const idx = s.queue.findIndex((i) => i.kind === 'step' && i.stepId === stepId);
  if (idx < 0) return s;
  const chosen = s.queue[idx] as EngineStep;
  s.queue.splice(idx, 1);

  const c = s.current;
  if (c) {
    const original = c.starterFor ?? c.item;
    const prior = s.held?.[original.stepId]?.spent ?? 0;
    let remaining = original.estimateMinutes;
    let spent = prior;
    if (c.stage === 'running' && c.startedAt !== null && c.endsAt !== null && !c.starterFor) {
      remaining = Math.max(1, Math.ceil((Math.max(c.endsAt, now) - now) / MIN));
      spent = prior + Math.max(0, (now - c.startedAt) / MIN);
      s.workSinceBreak += Math.max(0, (now - c.startedAt) / MIN);
    }
    if (spent > 0) (s.held ??= {})[original.stepId] = { remaining, spent };
    s.queue.unshift({ ...original, estimateMinutes: remaining, plannedStart: now });
  }

  // A break in progress ends: the user chose to work.
  s.breakInfo = null;
  s.timers = s.timers.filter((t) => t.group !== 'break');
  s.paused = null;
  s.open = null;
  if (s.deferred) delete s.deferred[stepId];
  s.current = {
    item: chosen,
    starterFor: null,
    stage: 'prompt',
    delaysUsed: 0,
    starterDone: false,
    startedAt: null,
    endsAt: null,
  };
  beginRun(s, now); // starts right away: the user already decided, so no start prompt
  reflow(s, now, replan);
  return advance(s, now);
}

// ---------- Removing a task from a run that is already going ----------

// Takes a deleted task's steps out of the run. If one of them is the current step, the run moves on to what's next.
export function dropTask(state: RunState, taskId: string, now: number, replan?: Replanner): RunState {
  const s = advance(state, now);
  s.queue = s.queue.filter((i) => i.kind === 'break' || i.taskId !== taskId);
  if (s.current && s.current.item.taskId === taskId) {
    s.paused = null;
    s.current = null;
    clearStepTimers(s);
    s.open = null;
    reflow(s, now, replan); // the replanner is built from the tasks that are left
    goToNext(s, now);
  } else if (s.open?.kind === 'earlyFinish') {
    reflow(s, now, replan);
    s.paused = null;
    goToNext(s, now, true); // the "next step" shown may be the one that was removed
  }
  return advance(s, now);
}

export function runIsEmpty(s: RunState): boolean {
  return !s.current && s.queue.every((i) => i.kind === 'break') && !s.breakInfo && !s.open;
}

// ---------- Looking ahead (for the phone adapter) ----------

// Every notification that will go out if the user doesn't answer anything, up to `horizonMs` from now.
// The adapter hands these to the phone so reminders still fire when the app is closed.
export function upcoming(state: RunState, now: number, horizonMs: number = 24 * 60 * MIN): Shown[] {
  const end = now + horizonMs;
  let s = advance(state, now);
  const already = s.shown.length;
  // Step through the timers one by one, including new ones that appear along the way
  // (for example the start prompt that follows a break).
  for (let i = 0; i < 200; i++) {
    const nextAt = Math.min(...s.timers.map((t) => t.at), Infinity);
    if (nextAt > end) break;
    s = advance(s, nextAt + 1);
  }
  return s.shown.slice(already).filter((x) => x.at > now);
}
