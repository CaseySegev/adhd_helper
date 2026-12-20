import AsyncStorage from '@react-native-async-storage/async-storage';
import { defaultSettings, type Settings } from './settings';
import type { Task } from './breakdown';
import { normalizeTask } from './scheduling';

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

export async function saveTask(task: Task): Promise<void> {
  const tasks = await loadTasks();
  await AsyncStorage.setItem(TASKS_KEY, JSON.stringify([...tasks, task]));
}
