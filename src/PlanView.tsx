import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Task } from './breakdown';
import {
  CLASH_OPTION_TEXT,
  buildPlan,
  dayLabel,
  describeStart,
  formatTime,
  groupByDay,
} from './scheduling';
import type { WorkingHours } from './settings';
import type { RunState } from './runner';
import RunCard from './RunCard';
import { Button, Screen, colors, textStyles } from './ui';

// Home screen once setup is done: when the newest task starts, warnings, and the full plan on one tap.
export default function PlanView({
  tasks,
  hours,
  onAddTask,
  run,
  onStartRun,
  onPress,
  onEndRun,
  onOpenSettings,
  onOpenTasks,
}: {
  onOpenSettings: () => void;
  onOpenTasks: () => void;
  tasks: Task[];
  hours: WorkingHours;
  onAddTask: () => void;
  run: RunState | null;
  onStartRun: (tryNow: boolean) => void;
  onPress: (buttonId: string) => void;
  onEndRun: () => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const now = new Date();
  const plan = useMemo(() => buildPlan(tasks, hours, new Date()), [tasks, hours]);
  const newest = tasks[tasks.length - 1];
  const titles = Object.fromEntries(tasks.map((t) => [t.id, t.description]));

  const nextStep = plan.items.find((i) => i.kind === 'step');
  const days = groupByDay(plan.items);

  return (
    <Screen title={tasks.length === 0 ? "You're all set" : 'Your plan'}>
      <ScrollView style={{ flex: 1 }}>
        {tasks.length === 0 && (
          <Text style={textStyles.body}>
            Setup is done. Add your first task whenever you are ready.
          </Text>
        )}

        {newest && plan.startOfTask[newest.id] && (
          <Text style={textStyles.body}>
            "{newest.description}" starts {describeStart(plan.startOfTask[newest.id]!, now)}.
          </Text>
        )}

        {plan.clashes.map((c) => (
          <View key={c.taskId} style={styles.warning}>
            <Text style={styles.warningTitle}>
              {c.reason === 'deadline'
                ? `"${titles[c.taskId]}" doesn't fit before its deadline`
                : `"${titles[c.taskId]}" is more than one week of work`}
            </Text>
            <Text style={textStyles.muted}>
              {c.unscheduledStepIds.length} {c.unscheduledStepIds.length === 1 ? 'step is' : 'steps are'} not
              in the plan yet. Some ways to fix the plan:
            </Text>
            {c.options.map((o) => (
              <Text key={o} style={styles.option}>
                • {CLASH_OPTION_TEXT[o]}
              </Text>
            ))}
          </View>
        ))}

        {run && <RunCard run={run} onTap={onPress} onEnd={onEndRun} />}

        {!run && tasks.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Ready when you are</Text>
            <Text style={textStyles.muted}>
              {nextStep
                ? "Start the plan and the phone will prompt you at each step's time."
                : 'No step fits in your working hours before the deadline yet, so there is nothing to start on the normal plan.'}
            </Text>
            {nextStep && <Button label="Start the plan" onPress={() => onStartRun(false)} />}
            <Button label="Try it now (first step in 30 seconds)" kind="secondary" onPress={() => onStartRun(true)} />
          </View>
        )}

        {!run && nextStep && nextStep.kind === 'step' && !showAll && (
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Next step</Text>
            <Text style={styles.cardTitle}>{nextStep.title}</Text>
            <Text style={textStyles.muted}>
              {describeStart(nextStep.start, now)} · {titles[nextStep.taskId]}
            </Text>
          </View>
        )}

        {showAll &&
          days.map((day) => (
            <View key={day.key} style={styles.card}>
              <Text style={styles.cardTitle}>{dayLabel(day.date, now)}</Text>
              {day.items.map((item, i) => (
                <Text key={i} style={item.kind === 'break' ? styles.breakLine : styles.stepLine}>
                  {formatTime(item.start)}–{formatTime(item.end)}{'  '}
                  {item.kind === 'break' ? 'Break' : item.title}
                </Text>
              ))}
            </View>
          ))}
      </ScrollView>

      {plan.items.length > 0 && (
        <Button
          label={showAll ? 'Hide the full plan' : 'See the full plan'}
          kind="secondary"
          onPress={() => setShowAll((v) => !v)}
        />
      )}
      <Button label="Add a task" onPress={onAddTask} />
      {tasks.length > 0 && <Button label="Your tasks" kind="secondary" onPress={onOpenTasks} />}
      <Button label="Settings" kind="secondary" onPress={onOpenSettings} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginBottom: 12,
  },
  cardLabel: { fontSize: 13, color: colors.muted, marginBottom: 4, textTransform: 'uppercase' },
  cardTitle: { fontSize: 19, fontWeight: '700', color: colors.text, marginBottom: 8 },
  stepLine: { fontSize: 15, color: colors.text, marginBottom: 6 },
  breakLine: { fontSize: 15, color: colors.muted, marginBottom: 6 },
  warning: {
    backgroundColor: '#FFF4E5',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#F0C98A',
    padding: 16,
    marginBottom: 12,
  },
  warningTitle: { fontSize: 17, fontWeight: '700', color: '#6B3A06', marginBottom: 6 },
  option: { fontSize: 15, color: colors.text, marginBottom: 4 },
});
