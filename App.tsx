import { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import SetupFlow from './src/SetupFlow';
import TaskFlow from './src/TaskFlow';
import PlanView from './src/PlanView';
import { useRun } from './src/useRun';
import { loadSettings, loadTasks, saveSettings, saveTask } from './src/storage';
import type { Settings } from './src/settings';
import type { Task } from './src/breakdown';

export default function App() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [adding, setAdding] = useState(false);
  const runner = useRun();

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
  } else if (adding) {
    content = (
      <TaskFlow
        onCancel={() => setAdding(false)}
        onSave={async (task) => {
          await saveTask(task);
          setTasks((t) => [...t, task]);
          setAdding(false);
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
        onEndRun={runner.end}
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
