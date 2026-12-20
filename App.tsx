import { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Text } from 'react-native';
import SetupFlow from './src/SetupFlow';
import TaskFlow from './src/TaskFlow';
import { loadSettings, saveSettings, saveTask } from './src/storage';
import type { Settings } from './src/settings';
import type { Task } from './src/breakdown';
import { Button, Screen, textStyles } from './src/ui';

export default function App() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [adding, setAdding] = useState(false);
  const [lastSaved, setLastSaved] = useState<Task | null>(null);

  useEffect(() => {
    loadSettings().then(setSettings);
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
          setLastSaved(task);
          setAdding(false);
        }}
      />
    );
  } else {
    content = (
      <Screen title={lastSaved ? 'Task saved' : "You're all set"}>
        <Text style={textStyles.body}>
          {lastSaved
            ? `"${lastSaved.description}" is saved with ${lastSaved.steps.length} steps. Placing steps in your day comes in the next piece.`
            : 'Setup is done. Add your first task whenever you are ready.'}
        </Text>
        <Button label="Add a task" onPress={() => setAdding(true)} />
      </Screen>
    );
  }

  return (
    <>
      <StatusBar style="dark" />
      {content}
    </>
  );
}
