// Runs when a notification button is pressed while the app is in the background or closed (Android).
// This file must be loaded as early as possible (index.ts does that).

import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { initNotifications, handleResponse } from './phone';

export const NOTIFICATION_TASK = 'adhd-helper-notification-buttons';

initNotifications();

TaskManager.defineTask<Notifications.NotificationTaskPayload>(NOTIFICATION_TASK, async ({ data, error }) => {
  if (error || !data) return;
  if ('actionIdentifier' in data) {
    await handleResponse(data as Notifications.NotificationResponse);
  }
});

// Called once when the app starts.
export async function registerBackgroundButtons() {
  try {
    await Notifications.registerTaskAsync(NOTIFICATION_TASK);
  } catch (e) {
    console.warn('Could not register the background task for notification buttons:', e);
  }
}
