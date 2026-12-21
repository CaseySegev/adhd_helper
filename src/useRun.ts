import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import { dropTaskFromRun, handleResponse, handleTap, refreshRun, replanRun, startStepEarly, endRun, startPlan } from './phone';
import { registerBackgroundButtons } from './backgroundTask';
import { ensureExactTiming } from './phone';
import type { RunState } from './runner';
import type { Task } from './breakdown';
import type { WorkingHours } from './settings';

// Keeps the app's view of today's run in step with what the phone has saved.
export function useRun() {
  const [run, setRun] = useState<RunState | null>(null);

  const reload = useCallback(async () => {
    setRun(await refreshRun());
  }, []);

  useEffect(() => {
    reload();
    registerBackgroundButtons();
    // A notification button pressed while the app is open.
    const sub = Notifications.addNotificationResponseReceivedListener(async (response) => {
      await handleResponse(response);
      reload();
    });
    const appSub = AppState.addEventListener('change', (s) => {
      if (s === 'active') reload();
    });
    const timer = setInterval(reload, 10000);
    return () => {
      sub.remove();
      appSub.remove();
      clearInterval(timer);
    };
  }, [reload]);

  return {
    run,
    async start(tasks: Task[], hours: WorkingHours, tryNow: boolean) {
      await ensureExactTiming();
      const started = await startPlan(tasks, hours, tryNow);
      setRun(started);
      if (!started) {
        Alert.alert(
          'Nothing to start yet',
          "No step fits in your working hours before the deadline. Try a later deadline or different working hours, or use 'Try it now' to test.",
        );
      }
    },
    async press(buttonId: string) {
      setRun(await handleTap(buttonId));
    },
    async startEarly(stepId: string) {
      setRun(await startStepEarly(stepId));
    },
    // A task was added or the hours changed: a run that is going fits it in.
    async replan(tasks: Task[], hours: WorkingHours) {
      setRun(await replanRun(tasks, hours));
    },
    async dropTask(taskId: string) {
      setRun(await dropTaskFromRun(taskId));
    },
    async end() {
      await endRun();
      setRun(null);
    },
  };
}
