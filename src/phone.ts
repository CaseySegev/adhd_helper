// The phone side of piece 4: turns the rules engine (runner.ts) into real notifications.
//
// What lives here:
// - saving the engine's state on the phone, so a button tap works even when the app is closed
// - channels (how loud / how long the vibration, from the user's notification levels)
// - buttons on the notifications, and what happens when one is pressed
// - handing the phone the reminders that are coming up, so they still fire with the app closed

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  MIN,
  advance,
  dropTask,
  itemsFromPlan,
  makeReplanner,
  replanNow,
  runIsEmpty,
  startEarly,
  startRun,
  tap,
  upcoming,
  type Button,
  type Prompt,
  type RunState,
} from './runner';
import { appendReasons, appendRecords, loadRecords, loadSettings, loadTasks } from './storage';
import { buildPlan, toDateKey } from './scheduling';
import type { Task } from './breakdown';
import type { Level, NotificationType, WorkingHours } from './settings';

const RUN_KEY = 'run.v1';
const HANDLED_KEY = 'run.lastHandled';
const isAndroid = Platform.OS === 'android';

// ---------- Saved state ----------

export async function loadRun(): Promise<RunState | null> {
  const raw = await AsyncStorage.getItem(RUN_KEY);
  if (!raw) return null;
  const run = JSON.parse(raw) as RunState;
  // A run saved before re-planning existed lacks these two fields.
  run.deferred ??= {};
  run.warnings ??= { clashes: [], overloads: [] };
  return run;
}

async function saveRun(state: RunState | null): Promise<void> {
  if (state) await AsyncStorage.setItem(RUN_KEY, JSON.stringify(state));
  else await AsyncStorage.removeItem(RUN_KEY);
}

// ---------- Setup that has to happen once per app start (also in the background) ----------

export function initNotifications() {
  // Show notifications even while the app is open.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

// ---------- How noticeable each notification is (from the user's levels) ----------

const LEVEL_LOOK: Record<Level, { importance: Notifications.AndroidImportance; vibration: number[] }> = {
  gentle: { importance: Notifications.AndroidImportance.DEFAULT, vibration: [0, 120] },
  standard: { importance: Notifications.AndroidImportance.HIGH, vibration: [0, 250, 250, 250] },
  strong: { importance: Notifications.AndroidImportance.MAX, vibration: [0, 600, 300, 600, 300, 600] },
};

function typeOf(prompt: Prompt): NotificationType {
  switch (prompt.kind) {
    case 'checkIn':
    case 'keepGoingChoice':
      return 'checkIn';
    case 'breakTime':
    case 'earlyFinish':
      return 'breakTime';
    default:
      return 'startPrompt'; // start prompts, "What's in the way?", delay and distracted choices
  }
}

const channelsMade = new Set<string>();

async function channelFor(prompt: Prompt): Promise<string | undefined> {
  if (!isAndroid) return undefined;
  const settings = await loadSettings();
  // The second reminder is always louder, with a longer vibration, whatever the level.
  const level: Level = prompt.strong ? 'strong' : settings.notificationLevels[typeOf(prompt)];
  const id = `${typeOf(prompt)}-${level}`;
  if (!channelsMade.has(id)) {
    const look = LEVEL_LOOK[level];
    try {
      await Notifications.setNotificationChannelAsync(id, {
        name: `${typeOf(prompt)} (${level})`,
        importance: look.importance,
        vibrationPattern: look.vibration,
      });
      channelsMade.add(id);
    } catch (e) {
      console.warn('Could not create the notification channel:', e);
      return undefined;
    }
  }
  return id;
}

// ---------- Buttons ----------

const categoriesMade = new Set<string>();

// Android shows at most 3 buttons. With more, the first 2 plus "More..." appear, and "More..." shows the rest.
function buttonsOnPage(buttons: Button[], page: number): Button[] {
  if (buttons.length <= 3) return buttons;
  return page === 0 ? [...buttons.slice(0, 2), { id: 'more', label: 'More…' }] : buttons.slice(2);
}

async function categoryFor(buttons: Button[]): Promise<string | undefined> {
  if (buttons.length === 0) return undefined;
  const id = `c:${buttons.map((b) => b.id).join('|')}`;
  if (!categoriesMade.has(id)) {
    await Notifications.setNotificationCategoryAsync(
      id,
      buttons.map((b) => ({
        identifier: b.id,
        buttonTitle: b.label,
        // On Android the buttons work with the app closed. iPhone can't run our code without opening the app.
        options: { opensAppToForeground: !isAndroid },
      })),
    );
    categoriesMade.add(id);
  }
  return id;
}

async function contentFor(prompt: Prompt, page = 0) {
  return {
    title: prompt.title, // the step name shows on the lock screen
    body: prompt.body,
    sticky: prompt.sticky, // can't be swiped away until answered (Android)
    autoDismiss: !prompt.sticky,
    categoryIdentifier: await categoryFor(buttonsOnPage(prompt.buttons, page)),
    priority: Notifications.AndroidNotificationPriority.MAX,
    data: { kind: prompt.kind },
  };
}

async function presentNow(prompt: Prompt, page = 0) {
  const channelId = await channelFor(prompt);
  await Notifications.scheduleNotificationAsync({
    content: await contentFor(prompt, page),
    trigger: channelId ? { channelId } : null,
  });
}

async function scheduleAt(prompt: Prompt, at: number) {
  const channelId = await channelFor(prompt);
  await Notifications.scheduleNotificationAsync({
    content: await contentFor(prompt),
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at), channelId },
  });
}

// Replaces everything on the phone with the notification that is open now, plus the reminders coming up.
async function syncNotifications(state: RunState, now: number) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  await Notifications.dismissAllNotificationsAsync();
  if (state.open) await presentNow(state.open);
  for (const x of upcoming(state, now)) {
    if (x.at > now + 1000) await scheduleAt(x.prompt, x.at);
  }
}

// ---------- Re-planning ----------

// The function the rules engine calls when timing changes. It reads tasks and hours from the phone's
// storage, so it also works when a button is pressed with the app closed.
async function replannerFor(
  run: RunState,
  overrides: { tasks?: Task[]; hours?: WorkingHours } = {},
) {
  let tasks = overrides.tasks ?? (await loadTasks());
  let hours = overrides.hours ?? (await loadSettings()).workingHours;
  let maxDay = 180;
  if (run.testMode) {
    // "Try it now": every day is open and no deadline is near, as when the run was started.
    const farAway = toDateKey(new Date(Date.now() + 60 * 86400000));
    tasks = tasks.map((t) => ({ ...t, deadline: farAway }));
    hours = hours.map(() => ({ start: '00:00', end: '23:59' }));
    maxDay = 24 * 60;
  }
  // Test runs reuse the same stand-in steps again and again, so earlier records don't count there.
  const doneBefore = run.testMode
    ? []
    : (await loadRecords()).filter((r) => !r.isStarter).map((r) => r.stepId);
  return makeReplanner(tasks, hours, buildPlan, doneBefore, maxDay);
}

// A task was added or the working hours changed while a run is going: fit it all together again.
export async function replanRun(
  tasks: Task[],
  hours: WorkingHours,
  now = Date.now(),
): Promise<RunState | null> {
  const run = await loadRun();
  if (!run) return null;
  const next = replanNow(run, now, await replannerFor(run, { tasks, hours }));
  await saveRun(next);
  await syncNotifications(next, now);
  return next;
}

// ---------- Actions the app can take ----------

// Starts the day's plan. With `tryNow`, the first step is shifted to be due in 30 seconds so it can be tested right away.
export async function startPlan(
  tasks: Task[],
  hours: WorkingHours,
  tryNow = false,
): Promise<RunState | null> {
  const now = Date.now();
  let plan = buildPlan(tasks, hours, new Date(now));
  if (tryNow) {
    // For testing: ignore working hours and deadlines, so the steps can be tried at any time of day.
    const farAway = toDateKey(new Date(now + 60 * 86400000));
    const openAllDay = hours.map(() => ({ start: '00:00', end: '23:59' }));
    plan = buildPlan(
      tasks.map((t) => ({ ...t, deadline: farAway })),
      openAllDay,
      new Date(now),
      24 * 60,
    );
  }
  let items = itemsFromPlan(plan, tasks);
  if (items.length === 0) return null;
  if (tryNow) {
    const shift = now + 30 * 1000 - items[0].plannedStart;
    items = items.map((i) => ({ ...i, plannedStart: i.plannedStart + shift }));
  }
  const state = startRun(items, now);
  if (tryNow) state.testMode = true;
  await saveRun(state);
  await syncNotifications(state, now);
  return state;
}

export async function endRun(): Promise<void> {
  await saveRun(null);
  await Notifications.cancelAllScheduledNotificationsAsync();
  await Notifications.dismissAllNotificationsAsync();
}

// A task was deleted: take its steps out of the run that is going (and the phone's reminders for them).
export async function dropTaskFromRun(taskId: string, now = Date.now()): Promise<RunState | null> {
  const run = await loadRun();
  if (!run) return null;
  const left = (await loadTasks()).filter((t) => t.id !== taskId);
  const next = dropTask(run, taskId, now, await replannerFor(run, { tasks: left }));
  if (runIsEmpty(next)) {
    await endRun();
    return null;
  }
  await saveRun(next);
  await syncNotifications(next, now);
  return next;
}

// The user picked a step from the full plan to start now. The running step goes on hold.
export async function startStepEarly(stepId: string, now = Date.now()): Promise<RunState | null> {
  const run = await loadRun();
  if (!run) return null;
  const current = advance(run, now);
  const next = startEarly(current, stepId, now, await replannerFor(current));
  await saveRun(next);
  await appendRecords(next.records.slice(current.records.length));
  await syncNotifications(next, now);
  return next;
}

// Brings the saved state up to date with the clock (nothing is sent: the phone already showed what was due).
export async function refreshRun(now = Date.now()): Promise<RunState | null> {
  const run = await loadRun();
  if (!run) return null;
  const next = advance(run, now);
  await saveRun(next);
  return next;
}

// A button was pressed, on a notification or in the app.
export async function handleTap(buttonId: string, now = Date.now()): Promise<RunState | null> {
  const run = await loadRun();
  if (!run) return null;
  const current = advance(run, now);

  if (buttonId === 'more' && current.open) {
    await presentNow(current.open, 1); // the rest of the buttons, as a follow-up on the notification
    await saveRun(current);
    return current;
  }

  const next = tap(current, buttonId, now, await replannerFor(current));
  await saveRun(next);
  if (JSON.stringify(next) === JSON.stringify(current)) return next; // nothing changed (not a valid button)

  await appendRecords(next.records.slice(current.records.length));
  await appendReasons(next.reasons.slice(current.reasons.length));
  await syncNotifications(next, now);
  return next;
}

// A response from the phone's notification buttons (foreground listener or background task).
export async function handleResponse(response: Notifications.NotificationResponse): Promise<RunState | null> {
  if (response.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) return null; // tapped the notification itself
  // The same press can arrive twice (listener and background task); only handle it once.
  const key = `${response.notification.request.identifier}|${response.actionIdentifier}|${response.notification.date}`;
  if ((await AsyncStorage.getItem(HANDLED_KEY)) === key) return null;
  await AsyncStorage.setItem(HANDLED_KEY, key);
  return handleTap(response.actionIdentifier);
}

// ---------- Exact timing (Android 12 and up) ----------

// Without this permission Android may deliver reminders a few minutes late.
export async function ensureExactTiming(): Promise<void> {
  if (!isAndroid) return;
  try {
    const current = await Notifications.getExactAlarmPermissionsAsync();
    if (!current.granted) await Notifications.requestExactAlarmPermissionsAsync();
  } catch (e) {
    console.warn('Exact alarm permission unavailable:', e);
  }
}

export { MIN };
