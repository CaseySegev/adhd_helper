import { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Text } from 'react-native';
import SetupFlow from './src/SetupFlow';
import { loadSettings, saveSettings } from './src/storage';
import type { Settings } from './src/settings';
import { Screen, textStyles } from './src/ui';

export default function App() {
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    loadSettings().then(setSettings);
  }, []);

  if (!settings) return null; // still reading saved settings

  return (
    <>
      <StatusBar style="dark" />
      {settings.setupComplete ? (
        <Screen title="You're all set">
          <Text style={textStyles.body}>
            Setup is done. Adding your first task comes in the next piece.
          </Text>
        </Screen>
      ) : (
        <SetupFlow
          onDone={async (s) => {
            await saveSettings(s);
            setSettings(s);
          }}
        />
      )}
    </>
  );
}
