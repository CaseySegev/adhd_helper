import { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { DayRow, LevelRows } from './SetupFlow';
import { DAYS, setDayWindow, workingHoursProblem, type Settings } from './settings';
import { Button, Screen, textStyles } from './ui';

type Section = 'menu' | 'hours' | 'levels';

// Settings is a menu: one button per setting, each opening its own screen.
// More settings get added here as the app grows.
export default function SettingsScreen({
  settings,
  hasActiveRun,
  onSave,
  onClose,
}: {
  settings: Settings;
  hasActiveRun: boolean;
  onSave: (s: Settings) => void; // saves, and stays in the menu
  onClose: () => void;
}) {
  const [section, setSection] = useState<Section>('menu');

  if (section === 'hours') {
    return (
      <HoursSettings
        settings={settings}
        hasActiveRun={hasActiveRun}
        onSave={(s) => {
          onSave(s);
          setSection('menu');
        }}
        onBack={() => setSection('menu')}
      />
    );
  }
  if (section === 'levels') {
    return (
      <LevelsSettings
        settings={settings}
        onSave={(s) => {
          onSave(s);
          setSection('menu');
        }}
        onBack={() => setSection('menu')}
      />
    );
  }

  return (
    <Screen title="Settings">
      <Button label="Working hours" kind="secondary" onPress={() => setSection('hours')} />
      <Button label="Notification levels" kind="secondary" onPress={() => setSection('levels')} />
      <Button label="Back" kind="secondary" onPress={onClose} />
    </Screen>
  );
}

function HoursSettings({
  settings,
  hasActiveRun,
  onSave,
  onBack,
}: {
  settings: Settings;
  hasActiveRun: boolean;
  onSave: (s: Settings) => void;
  onBack: () => void;
}) {
  const [hours, setHours] = useState(settings.workingHours);
  const problem = workingHoursProblem(hours);
  return (
    <Screen title="Working hours">
      <Text style={textStyles.muted}>
        When can you work on tasks each day? Leave a day empty for no tasks that day.
      </Text>
      <ScrollView style={{ flex: 1 }}>
        {DAYS.map((name, day) => (
          <DayRow
            key={name}
            name={name}
            window={hours[day]}
            onChange={(w) => setHours(setDayWindow(hours, day, w))}
          />
        ))}
        {problem && <Text style={textStyles.warning}>{problem}</Text>}
        {hasActiveRun && (
          <Text style={textStyles.muted}>
            Heads up: a plan is running with the old hours. New hours apply to plans you start after
            this. Re-planning a running day comes in a later piece.
          </Text>
        )}
      </ScrollView>
      <Button
        label="Save"
        disabled={problem !== null}
        onPress={() => onSave({ ...settings, workingHours: hours })}
      />
      <Button label="Back" kind="secondary" onPress={onBack} />
    </Screen>
  );
}

function LevelsSettings({
  settings,
  onSave,
  onBack,
}: {
  settings: Settings;
  onSave: (s: Settings) => void;
  onBack: () => void;
}) {
  const [levels, setLevels] = useState(settings.notificationLevels);
  return (
    <Screen title="Notification levels">
      <Text style={textStyles.muted}>How noticeable should each reminder be?</Text>
      <ScrollView style={{ flex: 1 }}>
        <LevelRows levels={levels} editing onChange={setLevels} />
      </ScrollView>
      <Button label="Save" onPress={() => onSave({ ...settings, notificationLevels: levels })} />
      <Button label="Back" kind="secondary" onPress={onBack} />
    </Screen>
  );
}
