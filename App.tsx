import { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import SetupFlow from './src/SetupFlow';
import TaskFlow from './src/TaskFlow';
import PlanView from './src/PlanView';
import SettingsScreen from './src/SettingsScreen';
import { useRun } from './src/useRun';
import { useHiddenNavigationBar } from './src/immersive';
import TasksScreen from './src/TasksScreen';
import { loadSettings, loadTasks, saveAllTasks, saveSettings, saveTask } from './src/storage';
import type { Settings } from './src/settings';
import type { Task } from './src/breakdown';

export default function App() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [adding, setAdding] = useState(false);
  const [inSettings, setInSettings] = useState(false);
  const [inTasks, setInTasks] = useState(false);
  const runner = useRun();
  useHiddenNavigationBar();

  useEffect(() => {
    loadSettings().then(setSettings);
    loadTasks().then(setTasks);
  }, []);

  if (!settings) return null; // still reading saved settings

  let content;
  if (!settings.setupComplete) {
    content = (
      <SetupFlow
        onDone={async (s) => {
          await saveSettings(s);
          setSettings(s);
          setAdding(true); // setup moves straight to adding the first task
        }}
      />
    );
  } else if (inSettings) {
    content = (
      <SettingsScreen
        settings={settings}
        hasActiveRun={runner.run !== null}
        onClose={() => setInSettings(false)}
        onSave={async (s) => {
          await saveSettings(s);
          setSettings(s);
          // New hours apply to the running plan too.
          if (runner.run) await runner.replan(tasks, s.workingHours);
        }}
      />
    );
  } else if (inTasks) {
    content = (
      <TasksScreen
        tasks={tasks}
        onClose={() => setInTasks(false)}
        onDelete={async (ids) => {
          const remaining = tasks.filter((t) => !ids.includes(t.id));
          await saveAllTasks(remaining);
          setTasks(remaining);
          for (const id of ids) await runner.dropTask(id);
        }}
      />
    );
  } else if (adding) {
    content = (
      <TaskFlow
        onCancel={() => setAdding(false)}
        onSave={async (task) => {
          await saveTask(task);
          const all = [...tasks, task];
          setTasks(all);
          setAdding(false);
          // The phone should start prompting on its own at the planned times. If a run is
          // already going, the new task joins it.
          if (!runner.run) runner.start(all, settings.workingHours, false);
          else runner.replan(all, settings.workingHours);
        }}
      />
    );
  } else {
    content = (
      <PlanView
        tasks={tasks}
        hours={settings.workingHours}
        onAddTask={() => setAdding(true)}
        run={runner.run}
        onStartRun={(tryNow) => runner.start(tasks, settings.workingHours, tryNow)}
        onPress={runner.press}
        onStartEarly={runner.startEarly}
        onEndRun={runner.end}
        onOpenSettings={() => setInSettings(true)}
        onOpenTasks={() => setInTasks(true)}
      />
    );
  }

  return (
    <>
      <StatusBar style="dark" />
      {content}
    </>
  );
}
