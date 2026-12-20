// Settings rules for piece 1. Pure logic only (no phone features), so it is easy to test.

export const DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

// A working window, in "HH:MM" 24-hour text. null means no working time that day.
export type WorkWindow = { start: string; end: string } | null;
export type WorkingHours = WorkWindow[]; // 7 entries, index 0 = Sunday

export const LEVELS = ['gentle', 'standard', 'strong'] as const;
export type Level = (typeof LEVELS)[number];

export const NOTIFICATION_TYPES = [
  'startPrompt',
  'checkIn',
  'breakTime',
  'startOfDay',
  'endOfDay',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
export type NotificationLevels = Record<NotificationType, Level>;

export type Settings = {
  setupComplete: boolean;
  workingHours: WorkingHours;
  notificationLevels: NotificationLevels;
};

export const NOTIFICATION_LABELS: Record<NotificationType, string> = {
  startPrompt: 'Start prompts',
  checkIn: 'Check-ins',
  breakTime: 'Breaks',
  startOfDay: 'Start-of-day message',
  endOfDay: 'End-of-day message',
};

export const LEVEL_LABELS: Record<Level, string> = {
  gentle: 'Gentle',
  standard: 'Standard',
  strong: 'Strong',
};

export const LEVEL_HELP: Record<Level, string> = {
  gentle: 'Quiet sound, short vibration',
  standard: 'Normal sound and vibration',
  strong: 'Loud sound, long vibration',
};

export function defaultWorkingHours(): WorkingHours {
  return DAYS.map(() => ({ start: '16:00', end: '21:00' }));
}

export function defaultNotificationLevels(): NotificationLevels {
  return {
    startPrompt: 'standard',
    checkIn: 'standard',
    breakTime: 'gentle',
    startOfDay: 'gentle',
    endOfDay: 'gentle',
  };
}

export function defaultSettings(): Settings {
  return {
    setupComplete: false,
    workingHours: defaultWorkingHours(),
    notificationLevels: defaultNotificationLevels(),
  };
}

export function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export function fromMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

// A window is fine when both times are real times and it ends after it starts.
export function isValidWindow(window: WorkWindow): boolean {
  if (window === null) return true; // an empty day is allowed
  if (!TIME_PATTERN.test(window.start) || !TIME_PATTERN.test(window.end)) return false;
  return toMinutes(window.end) > toMinutes(window.start);
}

export function setDayWindow(hours: WorkingHours, day: number, window: WorkWindow): WorkingHours {
  return hours.map((w, i) => (i === day ? window : w));
}

export function setNotificationLevel(
  levels: NotificationLevels,
  type: NotificationType,
  level: Level,
): NotificationLevels {
  return { ...levels, [type]: level };
}

// Returns a plain-language reason the hours can't be saved yet, or null if they're fine.
export function workingHoursProblem(hours: WorkingHours): string | null {
  for (let i = 0; i < hours.length; i++) {
    if (!isValidWindow(hours[i])) {
      return `${DAYS[i]}: the end time needs to be later than the start time.`;
    }
  }
  if (hours.every((w) => w === null)) {
    // The spec doesn't say what happens with no working time at all; planning
    // needs at least one window, so we ask for one.
    return 'Pick at least one day with working hours so the plan has somewhere to go.';
  }
  return null;
}

// What to show on the notification step, based on what the phone said so far.
export type PermissionStatus = 'granted' | 'denied' | 'undetermined';
export type PermissionStep =
  | 'done' // allowed: setup can move on
  | 'ask' // first time: explain why, then ask
  | 'ask-again' // said no once: one short explanation, ask again
  | 'open-settings'; // phone won't show the prompt again: guide to settings

export function nextPermissionStep(
  status: PermissionStatus,
  canAskAgain: boolean,
  timesAsked: number,
): PermissionStep {
  if (status === 'granted') return 'done';
  if (timesAsked === 0 && status === 'undetermined') return 'ask';
  if (!canAskAgain) return 'open-settings';
  return 'ask-again';
}

// Setup is finished only with notifications allowed and valid hours.
export function canFinishSetup(permission: PermissionStatus, hours: WorkingHours): boolean {
  return permission === 'granted' && workingHoursProblem(hours) === null;
}
