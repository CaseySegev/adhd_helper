import AsyncStorage from '@react-native-async-storage/async-storage';
import { defaultSettings, type Settings } from './settings';
import type { Task } from './breakdown';
import { normalizeTask } from './scheduling';
import type { DelayReason, TimeRecord } from './runner';

const KEY = 'settings.v1';

// Reads saved settings from the phone. Falls back to the defaults if nothing is saved yet.
export async function loadSettings(): Promise<Settings> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return defaultSettings();
  try {
    return { ...defaultSettings(), ...JSON.parse(raw) };
  } catch {
    return defaultSettings();
  }
}

export async function saveSettings(settings: Settings): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(settings));
}

// "Memory": actual times and the answers to "What's in the way?". Learning (piece 7) reads these.
const RECORDS_KEY = 'records.v1';
const REASONS_KEY = 'reasons.v1';

export async function loadRecords(): Promise<TimeRecord[]> {
  const raw = await AsyncStorage.getItem(RECORDS_KEY);
  return raw ? (JSON.parse(raw) as TimeRecord[]) : [];
}

export async function appendRecords(records: TimeRecord[]): Promise<void> {
  if (records.length === 0) return;
  const all = await loadRecords();
  await AsyncStorage.setItem(RECORDS_KEY, JSON.stringify([...all, ...records]));
}

export async function loadReasons(): Promise<DelayReason[]> {
  const raw = await AsyncStorage.getItem(REASONS_KEY);
  return raw ? (JSON.parse(raw) as DelayReason[]) : [];
}

export async function appendReasons(reasons: DelayReason[]): Promise<void> {
  if (reasons.length === 0) return;
  const all = await loadReasons();
  await AsyncStorage.setItem(REASONS_KEY, JSON.stringify([...all, ...reasons]));
}

const TASKS_KEY = 'tasks.v1';

export async function loadTasks(): Promise<Task[]> {
  const raw = await AsyncStorage.getItem(TASKS_KEY);
  if (!raw) return [];
  try {
    return (JSON.parse(raw) as Task[]).map(normalizeTask);
  } catch {
    return [];
  }
}

export async function saveAllTasks(tasks: Task[]): Promise<void> {
  await AsyncStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
}

export async function saveTask(task: Task): Promise<void> {
  const tasks = await loadTasks();
  await AsyncStorage.setItem(TASKS_KEY, JSON.stringify([...tasks, task]));
}
