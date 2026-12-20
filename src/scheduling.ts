// Scheduling (piece 3). Pure logic, no phone features.
//
// How it works, in plain words:
// - All tasks are put in one order (nearest deadline first; "important" tasks go
//   first only if that doesn't make any deadline slip).
// - Their steps are then laid out one after another into the earliest free time
//   inside each day's working window, so steps from different tasks can share a day.
// - A 10-minute break comes at the first point between steps once 45 minutes of
//   work have passed. Breaks never cut a step in half.
// - A day never gets more than the daily maximum of planned work.
// - A task's steps must end by its deadline and within 1 week of its first step.
//   Steps that can't fit are left out and reported as a warning with options.

import type { Task } from './breakdown';
import type { WorkingHours } from './settings';

// "16:30" -> 990. (Kept here so this file needs no value imports and is easy to test.)
function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export const BREAK_AFTER_MINUTES = 45;
export const BREAK_MINUTES = 10;
export const DEFAULT_MAX_DAY_MINUTES = 180; // starting daily maximum: 3 hours
export const AUTO_DEADLINE_DAYS = 7;
const WEEK_MINUTES = 7 * 1440;
const HORIZON_DAYS = 60;

// ---------- Dates ----------

export function toDateKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function addDays(d: Date, days: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
}

// A task with no deadline gets one a week after it was added.
export function automaticDeadline(createdAt: Date): string {
  return toDateKey(addDays(createdAt, AUTO_DEADLINE_DAYS));
}

// Whole days from today's date to a "YYYY-MM-DD" date.
function dayIndexOf(dateKey: string, today: Date): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  const a = Date.UTC(y, m - 1, d);
  const b = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((a - b) / 86400000);
}

// Tasks saved by earlier versions of the app may miss the newer fields.
export function normalizeTask(raw: Partial<Task> & Pick<Task, 'id'>): Task {
  const created = raw.createdAt ? new Date(raw.createdAt) : new Date();
  return {
    id: raw.id,
    description: raw.description ?? '',
    category: raw.category ?? 'Other',
    steps: raw.steps ?? [],
    createdAt: raw.createdAt ?? created.toISOString(),
    deadline: raw.deadline ?? automaticDeadline(created),
    deadlineIsAutomatic: raw.deadline ? (raw.deadlineIsAutomatic ?? false) : true,
    important: raw.important ?? false,
  };
}

// ---------- Plan shapes ----------

export type StepItem = {
  kind: 'step';
  taskId: string;
  stepId: string;
  title: string;
  start: Date;
  end: Date;
};
export type BreakItem = { kind: 'break'; start: Date; end: Date };
export type PlanItem = StepItem | BreakItem;

export type ClashOption = 'shorten' | 'drop' | 'move-other' | 'extend-week';

export const CLASH_OPTION_TEXT: Record<ClashOption, string> = {
  shorten: 'Shorten the remaining steps',
  drop: "Drop a step that isn't essential",
  'move-other': 'Move another task that has more room',
  'extend-week': 'Give this task one more week',
};

export type Clash = {
  taskId: string;
  reason: 'deadline' | 'week'; // ran out of time before the deadline, or past 1 week
  unscheduledStepIds: string[];
  options: ClashOption[]; // 2 to 3 choices
};

export type Plan = {
  items: PlanItem[];
  clashes: Clash[];
  startOfTask: Record<string, Date | null>; // when each task's first step starts
};

// ---------- Laying out the steps ----------

type DayState = { day: number; work: number; since: number };

type Layout = {
  items: PlanItem[];
  startAbs: Record<string, number | null>;
  endAbs: Record<string, number | null>;
  clashes: Omit<Clash, 'options'>[];
};

function layout(
  ordered: Task[],
  hours: WorkingHours,
  now: Date,
  maxDay: number,
): Layout {
  // Times inside the layout are "minutes since midnight today": day * 1440 + minute of day.
  const dateAt = (abs: number): Date => {
    const day = Math.floor(abs / 1440);
    const min = abs - day * 1440;
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + day, Math.floor(min / 60), min % 60);
  };
  const windowOf = (day: number) => hours[dateAt(day * 1440).getDay()];

  const nowAbs = Math.ceil((now.getHours() * 60 + now.getMinutes()) / 5) * 5;
  let cursor = nowAbs;
  let state: DayState = { day: -1, work: 0, since: 0 };

  type Placement = { breakAt: number | null; start: number; end: number; state: DayState };

  function place(est: number, limit: number): Placement | null {
    for (let day = Math.floor(cursor / 1440); day * 1440 < limit && day < HORIZON_DAYS; day++) {
      const w = windowOf(day);
      if (!w) continue;
      const wStart = day * 1440 + toMinutes(w.start);
      const wEnd = day * 1440 + toMinutes(w.end);
      const s = state.day === day ? state : { day, work: 0, since: 0 };
      const t = Math.max(cursor, wStart);
      if (t >= wEnd) continue;
      const needBreak = s.work > 0 && s.since >= BREAK_AFTER_MINUTES;
      const start = t + (needBreak ? BREAK_MINUTES : 0);
      if (s.work + est > maxDay) continue;
      if (start + est > wEnd) continue;
      return {
        breakAt: needBreak ? t : null,
        start,
        end: start + est,
        state: { day, work: s.work + est, since: (needBreak ? 0 : s.since) + est },
      };
    }
    return null;
  }

  const items: PlanItem[] = [];
  const startAbs: Record<string, number | null> = {};
  const endAbs: Record<string, number | null> = {};
  const clashes: Omit<Clash, 'options'>[] = [];

  for (const task of ordered) {
    if (task.steps.length === 0) continue;
    const deadlineEnd = (dayIndexOf(task.deadline, now) + 1) * 1440;
    let weekEnd = Infinity;
    startAbs[task.id] = null;
    endAbs[task.id] = null;
    const unscheduled: string[] = [];
    let reason: 'deadline' | 'week' | null = null;

    for (const step of task.steps) {
      if (reason) {
        unscheduled.push(step.id);
        continue;
      }
      const p = place(step.estimateMinutes, Math.min(deadlineEnd, weekEnd));
      if (!p || p.end > Math.min(deadlineEnd, weekEnd)) {
        reason = !p || p.end > deadlineEnd ? 'deadline' : 'week';
        unscheduled.push(step.id);
        continue;
      }
      if (p.breakAt !== null) {
        items.push({ kind: 'break', start: dateAt(p.breakAt), end: dateAt(p.breakAt + BREAK_MINUTES) });
      }
      items.push({
        kind: 'step',
        taskId: task.id,
        stepId: step.id,
        title: step.title,
        start: dateAt(p.start),
        end: dateAt(p.end),
      });
      if (startAbs[task.id] === null) {
        startAbs[task.id] = p.start;
        weekEnd = p.start + WEEK_MINUTES; // the 1-week cap counts from the task's start
      }
      endAbs[task.id] = p.end;
      cursor = p.end;
      state = p.state;
    }
    if (reason) {
      clashes.push({ taskId: task.id, reason, unscheduledStepIds: unscheduled });
    }
  }
  return { items, startAbs, endAbs, clashes };
}

// ---------- Ordering ----------

function byDeadline(a: Task, b: Task): number {
  return a.deadline.localeCompare(b.deadline) || a.createdAt.localeCompare(b.createdAt);
}

// Nearest deadline first. Important tasks may go first only when that doesn't make
// any other task miss a deadline it would otherwise have met ("deadlines win").
function chooseOrder(tasks: Task[], hours: WorkingHours, now: Date, maxDay: number): Task[] {
  const plain = [...tasks].sort(byDeadline);
  if (!tasks.some((t) => t.important)) return plain;

  const withImportance = [...tasks].sort(
    (a, b) => Number(b.important) - Number(a.important) || byDeadline(a, b),
  );
  const missedBy = (order: Task[]) =>
    new Set(
      layout(order, hours, now, maxDay)
        .clashes.filter((c) => c.reason === 'deadline')
        .map((c) => c.taskId),
    );
  const missedPlain = missedBy(plain);
  const missedImportant = missedBy(withImportance);
  for (const id of missedImportant) {
    if (!missedPlain.has(id)) return plain; // importance would cost someone a deadline
  }
  return withImportance;
}

// ---------- The plan ----------

export function buildPlan(
  tasks: Task[],
  hours: WorkingHours,
  now: Date,
  maxDayMinutes: number = DEFAULT_MAX_DAY_MINUTES,
): Plan {
  const ordered = chooseOrder(tasks, hours, now, maxDayMinutes);
  const result = layout(ordered, hours, now, maxDayMinutes);

  const dateAt = (abs: number) => {
    const day = Math.floor(abs / 1440);
    const min = abs - day * 1440;
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + day, Math.floor(min / 60), min % 60);
  };

  const startOfTask: Record<string, Date | null> = {};
  for (const task of tasks) {
    const s = result.startAbs[task.id];
    startOfTask[task.id] = s == null ? null : dateAt(s);
  }

  // Does any other task still have at least a day to spare before its deadline?
  const hasRoomElsewhere = (exceptId: string) =>
    tasks.some((t) => {
      const end = result.endAbs[t.id];
      if (t.id === exceptId || end == null) return false;
      if (result.clashes.some((c) => c.taskId === t.id)) return false;
      return (dayIndexOf(t.deadline, now) + 1) * 1440 - end >= 1440;
    });

  const clashes: Clash[] = result.clashes.map((c) => {
    const task = tasks.find((t) => t.id === c.taskId)!;
    const options: ClashOption[] = ['shorten', 'drop'];
    if (c.reason === 'deadline' && task.deadlineIsAutomatic) options.push('extend-week');
    else if (hasRoomElsewhere(c.taskId)) options.push('move-other');
    return { ...c, options };
  });

  return { items: result.items, clashes, startOfTask };
}

// ---------- Showing the plan ----------

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function formatTime(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// "today at 16:00", "tomorrow at 16:00", "Friday at 16:00"
export function describeStart(d: Date, now: Date): string {
  const diff = dayIndexOf(toDateKey(d), now);
  const day = diff === 0 ? 'today' : diff === 1 ? 'tomorrow' : WEEKDAYS[d.getDay()];
  return `${day} at ${formatTime(d)}`;
}

export function dayLabel(d: Date, now: Date): string {
  const diff = dayIndexOf(toDateKey(d), now);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`;
}

export function groupByDay(items: PlanItem[]): { key: string; date: Date; items: PlanItem[] }[] {
  const groups: { key: string; date: Date; items: PlanItem[] }[] = [];
  for (const item of items) {
    const key = toDateKey(item.start);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(item);
    else groups.push({ key, date: item.start, items: [item] });
  }
  return groups;
}
