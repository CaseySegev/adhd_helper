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

// A day planned past the daily maximum because a deadline (or re-planning) left no other room.
export type Overload = {
  dateKey: string;
  plannedMinutes: number;
  taskIds: string[];
  options: ClashOption[];
};

export type Plan = {
  items: PlanItem[];
  clashes: Clash[];
  overloads: Overload[];
  startOfTask: Record<string, Date | null>; // when each task's first step starts
};

// ---------- Laying out the steps ----------

type DayState = { day: number; work: number; since: number };

// Extra starting conditions, used when re-planning in the middle of a day (piece 5).
export type PlanExtras = {
  cursorAbs?: number; // minutes since midnight today where planning starts (default: now)
  workToday?: number; // minutes of work already done or committed today (counts toward the daily maximum)
  sinceBreak?: number; // minutes of work since the last break
  excludeStepIds?: string[]; // steps that are done or in progress: leave them out
  notBeforeDay?: Record<string, number>; // stepId -> earliest day to place it (0 = today)
  estimateOverride?: Record<string, number>; // stepId -> minutes left (a step that was put on hold)
};

type Layout = {
  items: PlanItem[];
  startAbs: Record<string, number | null>;
  endAbs: Record<string, number | null>;
  clashes: Omit<Clash, 'options'>[];
  overloadedTasks: string[]; // tasks that only fit before their deadline by going over the daily maximum
};

function layout(
  ordered: Task[],
  hours: WorkingHours,
  now: Date,
  maxDay: number,
  extra: PlanExtras = {},
): Layout {
  // Times inside the layout are "minutes since midnight today": day * 1440 + minute of day.
  const dateAt = (abs: number): Date => {
    const day = Math.floor(abs / 1440);
    const min = abs - day * 1440;
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + day, Math.floor(min / 60), min % 60);
  };
  const windowOf = (day: number) => hours[dateAt(day * 1440).getDay()];

  const nowAbs = Math.ceil((now.getHours() * 60 + now.getMinutes()) / 5) * 5;
  let cursor = extra.cursorAbs ?? nowAbs;
  let state: DayState = { day: 0, work: extra.workToday ?? 0, since: extra.sinceBreak ?? 0 };
  const exclude = new Set(extra.excludeStepIds ?? []);
  const notBefore = extra.notBeforeDay ?? {};

  type Placement = { breakAt: number | null; start: number; end: number; state: DayState };

  function place(
    est: number,
    limit: number,
    dayMax: number,
    minDay: number,
    cur: number,
    st: DayState,
  ): Placement | null {
    for (let day = Math.max(Math.floor(cur / 1440), minDay); day * 1440 < limit && day < HORIZON_DAYS; day++) {
      const w = windowOf(day);
      if (!w) continue;
      const wStart = day * 1440 + toMinutes(w.start);
      const wEnd = day * 1440 + toMinutes(w.end);
      const s = st.day === day ? st : { day, work: 0, since: 0 };
      const t = Math.max(cur, wStart);
      if (t >= wEnd) continue;
      const needBreak = s.work > 0 && s.since >= BREAK_AFTER_MINUTES;
      const start = t + (needBreak ? BREAK_MINUTES : 0);
      if (s.work + est > dayMax) continue;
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

  // Tries to lay out one task's steps from the current position, without committing anything.
  function attempt(task: Task, steps: Task['steps'], allowOverMax: boolean) {
    const deadlineEnd = (dayIndexOf(task.deadline, now) + 1) * 1440;
    let weekEnd = Infinity;
    let cur = cursor;
    let st = state;
    const out: PlanItem[] = [];
    let start: number | null = null;
    let end: number | null = null;
    const unscheduled: string[] = [];
    let reason: 'deadline' | 'week' | null = null;

    for (const step of steps) {
      if (reason) {
        unscheduled.push(step.id);
        continue;
      }
      const limit = Math.min(deadlineEnd, weekEnd);
      const p = place(extra.estimateOverride?.[step.id] ?? step.estimateMinutes, limit, allowOverMax ? Infinity : maxDay, notBefore[step.id] ?? 0, cur, st);
      if (!p || p.end > limit) {
        reason = !p || p.end > deadlineEnd ? 'deadline' : 'week';
        unscheduled.push(step.id);
        continue;
      }
      if (p.breakAt !== null) {
        out.push({ kind: 'break', start: dateAt(p.breakAt), end: dateAt(p.breakAt + BREAK_MINUTES) });
      }
      out.push({
        kind: 'step',
        taskId: task.id,
        stepId: step.id,
        title: step.title,
        start: dateAt(p.start),
        end: dateAt(p.end),
      });
      if (start === null) {
        start = p.start;
        weekEnd = p.start + WEEK_MINUTES; // the 1-week cap counts from the task's start
      }
      end = p.end;
      cur = p.end;
      st = p.state;
    }
    return { out, start, end, unscheduled, reason, cur, st };
  }

  const items: PlanItem[] = [];
  const startAbs: Record<string, number | null> = {};
  const endAbs: Record<string, number | null> = {};
  const clashes: Omit<Clash, 'options'>[] = [];
  const overloadedTasks: string[] = [];

  // Tasks holding a step that was postponed to a later day are laid out last,
  // so they don't push the other tasks' steps off today.
  const isPostponed = (t: Task) => t.steps.some((s) => !exclude.has(s.id) && (notBefore[s.id] ?? 0) > 0);
  const layoutOrder = [...ordered.filter((t) => !isPostponed(t)), ...ordered.filter(isPostponed)];

  for (const task of layoutOrder) {
    const steps = task.steps.filter((s) => !exclude.has(s.id));
    if (steps.length === 0) continue;

    let res = attempt(task, steps, false);
    if (res.reason) {
      // Doesn't fit within the daily maximum. If the whole task fits by going over it, do that
      // (and warn); otherwise keep the normal result, which leaves the extra steps out.
      const over = attempt(task, steps, true);
      if (!over.reason) {
        res = over;
        overloadedTasks.push(task.id);
      }
    }
    items.push(...res.out);
    startAbs[task.id] = res.start;
    endAbs[task.id] = res.end;
    cursor = res.cur;
    state = res.st;
    if (res.reason) {
      clashes.push({ taskId: task.id, reason: res.reason, unscheduledStepIds: res.unscheduled });
    }
  }
  return { items, startAbs, endAbs, clashes, overloadedTasks };
}

// ---------- Ordering ----------

function byDeadline(a: Task, b: Task): number {
  return a.deadline.localeCompare(b.deadline) || a.createdAt.localeCompare(b.createdAt);
}

// Nearest deadline first. Important tasks may go first only when that doesn't make
// any other task miss a deadline it would otherwise have met ("deadlines win").
function chooseOrder(
  tasks: Task[],
  hours: WorkingHours,
  now: Date,
  maxDay: number,
  extra: PlanExtras,
): Task[] {
  const plain = [...tasks].sort(byDeadline);
  if (!tasks.some((t) => t.important)) return plain;

  const withImportance = [...tasks].sort(
    (a, b) => Number(b.important) - Number(a.important) || byDeadline(a, b),
  );
  const missedBy = (order: Task[]) =>
    new Set(
      layout(order, hours, now, maxDay, extra)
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
  extra: PlanExtras = {},
): Plan {
  const ordered = chooseOrder(tasks, hours, now, maxDayMinutes, extra);
  const result = layout(ordered, hours, now, maxDayMinutes, extra);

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

  // Days that only work by going over the daily maximum: the tool warns, with the same options as a clash.
  const overloads: Overload[] = [];
  if (result.overloadedTasks.length > 0) {
    const perDay: Record<string, { minutes: number; taskIds: Set<string> }> = {};
    for (const item of result.items) {
      if (item.kind !== 'step') continue;
      const key = toDateKey(item.start);
      const entry = (perDay[key] ??= {
        minutes: key === toDateKey(now) ? (extra.workToday ?? 0) : 0,
        taskIds: new Set(),
      });
      entry.minutes += Math.round((item.end.getTime() - item.start.getTime()) / 60000);
      entry.taskIds.add(item.taskId);
    }
    for (const [dateKey, entry] of Object.entries(perDay)) {
      const culprits = [...entry.taskIds].filter((id) => result.overloadedTasks.includes(id));
      if (entry.minutes <= maxDayMinutes || culprits.length === 0) continue;
      const task = tasks.find((t) => t.id === culprits[0])!;
      const options: ClashOption[] = ['shorten', 'drop'];
      if (task.deadlineIsAutomatic) options.push('extend-week');
      else if (hasRoomElsewhere(task.id)) options.push('move-other');
      overloads.push({ dateKey, plannedMinutes: entry.minutes, taskIds: culprits, options });
    }
    overloads.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  }

  return { items: result.items, clashes, overloads, startOfTask };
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
