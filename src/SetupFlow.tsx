import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import {
  DAYS,
  LEVELS,
  LEVEL_HELP,
  LEVEL_LABELS,
  NOTIFICATION_LABELS,
  NOTIFICATION_TYPES,
  canFinishSetup,
  defaultNotificationLevels,
  defaultWorkingHours,
  fromMinutes,
  nextPermissionStep,
  setDayWindow,
  setNotificationLevel,
  toMinutes,
  workingHoursProblem,
  type NotificationLevels,
  type PermissionStatus,
  type Settings,
  type WorkingHours,
} from './settings';
import { askPermission, checkPermission, openPhoneSettings } from './permission';
import { Button, Screen, colors, textStyles } from './ui';

type Step = 'notifications' | 'hours' | 'levels';

export default function SetupFlow({ onDone }: { onDone: (s: Settings) => void }) {
  const [step, setStep] = useState<Step>('notifications');
  const [permission, setPermission] = useState<PermissionStatus>('undetermined');
  const [hours, setHours] = useState<WorkingHours>(defaultWorkingHours());
  const [levels, setLevels] = useState<NotificationLevels>(defaultNotificationLevels());

  if (step === 'notifications') {
    return (
      <NotificationStep
        onGranted={() => {
          setPermission('granted');
          setStep('hours');
        }}
      />
    );
  }
  if (step === 'hours') {
    return <HoursStep hours={hours} onChange={setHours} onNext={() => setStep('levels')} />;
  }
  return (
    <LevelsStep
      levels={levels}
      onChange={setLevels}
      onFinish={() => {
        // Setup can't finish without notifications or valid hours.
        if (!canFinishSetup(permission, hours)) return;
        onDone({ setupComplete: true, workingHours: hours, notificationLevels: levels });
      }}
    />
  );
}

// ---------- Step 1: notifications (required) ----------

function NotificationStep({ onGranted }: { onGranted: () => void }) {
  const [status, setStatus] = useState<PermissionStatus>('undetermined');
  const [canAskAgain, setCanAskAgain] = useState(true);
  const [timesAsked, setTimesAsked] = useState(0);

  const refresh = useCallback(async () => {
    const p = await checkPermission();
    setStatus(p.status);
    setCanAskAgain(p.canAskAgain);
    if (p.status === 'granted') onGranted();
  }, [onGranted]);

  // Check on open, and again when the user comes back from the phone's settings.
  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  async function ask() {
    const p = await askPermission();
    setTimesAsked((n) => n + 1);
    setStatus(p.status);
    setCanAskAgain(p.canAskAgain);
    if (p.status === 'granted') onGranted();
  }

  const step = nextPermissionStep(status, canAskAgain, timesAsked);

  return (
    <Screen title="Allow notifications">
      {step === 'open-settings' ? (
        <>
          <Text style={textStyles.body}>
            Your phone won't show the question again, so it needs to be switched on in your phone's
            settings. Open Settings, tap Notifications, and turn them on for this app.
          </Text>
          <Text style={textStyles.muted}>
            The app can't move forward without notifications. You'll come straight back here.
          </Text>
          <Button label="Open phone settings" onPress={openPhoneSettings} />
        </>
      ) : step === 'ask-again' ? (
        <>
          <Text style={textStyles.body}>
            Notifications are how this app gets you started on each step and checks in when it's
            time. Without them it can't do its job, so they're required.
          </Text>
          <Button label="Allow notifications" onPress={ask} />
        </>
      ) : (
        <>
          <Text style={textStyles.body}>
            Start prompts and check-ins are how this app makes sure your tasks actually happen.
            Please allow notifications to continue.
          </Text>
          <Button label="Allow notifications" onPress={ask} />
        </>
      )}
    </Screen>
  );
}

// ---------- Step 2: working hours (required) ----------

function HoursStep({
  hours,
  onChange,
  onNext,
}: {
  hours: WorkingHours;
  onChange: (h: WorkingHours) => void;
  onNext: () => void;
}) {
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
            onChange={(w) => onChange(setDayWindow(hours, day, w))}
          />
        ))}
        {problem && <Text style={textStyles.warning}>{problem}</Text>}
      </ScrollView>
      <Button label="Next" onPress={onNext} disabled={problem !== null} />
    </Screen>
  );
}

export function DayRow({
  name,
  window,
  onChange,
}: {
  name: string;
  window: { start: string; end: string } | null;
  onChange: (w: { start: string; end: string } | null) => void;
}) {
  return (
    <View style={styles.dayRow}>
      <Text style={styles.dayName}>{name}</Text>
      {window ? (
        <View style={styles.timeRow}>
          <TimeField value={window.start} onChange={(start) => onChange({ ...window, start })} />
          <Text style={styles.dash}>–</Text>
          <TimeField value={window.end} onChange={(end) => onChange({ ...window, end })} />
          <Pressable accessibilityRole="button" onPress={() => onChange(null)}>
            <Text style={styles.link}>Clear</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => onChange({ start: '16:00', end: '21:00' })}
        >
          <Text style={styles.link}>Add hours</Text>
        </Pressable>
      )}
    </View>
  );
}

function TimeField({ value, onChange }: { value: string; onChange: (t: string) => void }) {
  const [open, setOpen] = useState(false);
  const date = new Date();
  date.setHours(Math.floor(toMinutes(value) / 60), toMinutes(value) % 60, 0, 0);

  const picker = (
    <DateTimePicker
      value={date}
      mode="time"
      is24Hour
      onChange={(_, picked) => {
        setOpen(false);
        if (picked) onChange(fromMinutes(picked.getHours() * 60 + picked.getMinutes()));
      }}
    />
  );

  // iPhone shows a small built-in time control; Android opens a dialog from a button.
  if (Platform.OS === 'ios') return picker;
  return (
    <>
      <Pressable accessibilityRole="button" style={styles.timeButton} onPress={() => setOpen(true)}>
        <Text style={styles.timeText}>{value}</Text>
      </Pressable>
      {open && picker}
    </>
  );
}

// ---------- Step 3: notification levels (required, one tap to accept defaults) ----------

function LevelsStep({
  levels,
  onChange,
  onFinish,
}: {
  levels: NotificationLevels;
  onChange: (l: NotificationLevels) => void;
  onFinish: () => void;
}) {
  const [editing, setEditing] = useState(false);
  return (
    <Screen title="Notification levels">
      <Text style={textStyles.muted}>
        How noticeable should each reminder be? These suggestions work for most people.
      </Text>
      <ScrollView style={{ flex: 1 }}>
        <LevelRows levels={levels} editing={editing} onChange={onChange} />
      </ScrollView>
      <Button label="Looks good" onPress={onFinish} />
      {!editing && <Button label="Change levels" kind="secondary" onPress={() => setEditing(true)} />}
    </Screen>
  );
}

// One row per notification type: shows the level, or lets the user pick one.
export function LevelRows({
  levels,
  editing,
  onChange,
}: {
  levels: NotificationLevels;
  editing: boolean;
  onChange: (l: NotificationLevels) => void;
}) {
  return (
    <>
      {NOTIFICATION_TYPES.map((type) => (
        <View key={type} style={styles.levelBlock}>
          <Text style={styles.dayName}>{NOTIFICATION_LABELS[type]}</Text>
          {editing ? (
            <View style={styles.levelChoices}>
              {LEVELS.map((lvl) => (
                <Pressable
                  key={lvl}
                  accessibilityRole="button"
                  onPress={() => onChange(setNotificationLevel(levels, type, lvl))}
                  style={[styles.chip, levels[type] === lvl && styles.chipSelected]}
                >
                  <Text style={styles.chipText}>{LEVEL_LABELS[lvl]}</Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <Text style={textStyles.muted}>
              {LEVEL_LABELS[levels[type]]}: {LEVEL_HELP[levels[type]]}
            </Text>
          )}
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  dayRow: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  dayName: { fontSize: 17, fontWeight: '600', color: colors.text, marginBottom: 6 },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dash: { fontSize: 17, color: colors.muted },
  link: { fontSize: 16, color: colors.primary, fontWeight: '600', paddingVertical: 6 },
  timeButton: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  timeText: { fontSize: 17, color: colors.text },
  levelBlock: { marginBottom: 12 },
  levelChoices: { flexDirection: 'row', gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 16,
    backgroundColor: colors.card,
  },
  chipSelected: { backgroundColor: colors.selected, borderColor: colors.primary },
  chipText: { fontSize: 16, color: colors.text },
});
