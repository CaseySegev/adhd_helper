import { Linking, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { PermissionStatus } from './settings';

export type PermissionState = { status: PermissionStatus; canAskAgain: boolean };

function toState(p: Notifications.NotificationPermissionsStatus): PermissionState {
  return {
    status: p.granted ? 'granted' : p.status === 'denied' ? 'denied' : 'undetermined',
    canAskAgain: p.canAskAgain,
  };
}

// Looks at the phone's current notification permission without asking.
export async function checkPermission(): Promise<PermissionState> {
  return toState(await Notifications.getPermissionsAsync());
}

// Shows the phone's permission prompt.
export async function askPermission(): Promise<PermissionState> {
  if (Platform.OS === 'android') {
    // Android needs at least one notification channel before it will show the prompt.
    // If creating it fails, we still show the permission prompt rather than getting stuck.
    try {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Reminders',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
        vibrationPattern: [0, 250, 250, 250],
      });
    } catch (e) {
      console.warn('Could not create the notification channel:', e);
    }
  }
  return toState(await Notifications.requestPermissionsAsync());
}

// Takes the user to this app's page in the phone's settings.
export function openPhoneSettings(): Promise<void> {
  return Linking.openSettings();
}
