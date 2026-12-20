import AsyncStorage from '@react-native-async-storage/async-storage';
import { defaultSettings, type Settings } from './settings';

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
