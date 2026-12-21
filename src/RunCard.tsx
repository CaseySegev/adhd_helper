import { StyleSheet, Text, View } from 'react-native';
import type { RunState } from './runner';
import { formatTime } from './scheduling';
import { Button, colors, textStyles } from './ui';

// Shows what's happening right now, with the same buttons as the notification.
// (The phone's notifications are the main way to answer; this is the same thing inside the app.)
export default function RunCard({
  run,
  onTap,
  onEnd,
}: {
  run: RunState;
  onTap: (buttonId: string) => void;
  onEnd: () => void;
}) {
  const c = run.current;
  const open = run.open;

  let label = 'Right now';
  let title = 'Nothing more is planned in this run.';
  let lines: string[] = [];
  let buttons = open?.buttons ?? [];

  if (run.breakInfo) {
    const end = new Date(run.breakInfo.startedAt + run.breakInfo.minutes * 60000);
    label = 'Break';
    title = 'Break time';
    lines = [`Until about ${formatTime(end)}. The next step's prompt comes then.`];
  } else if (open) {
    label = open.kind === 'startPrompt' || open.kind === 'whatsInTheWay' ? 'Waiting to start' : 'Right now';
    title = open.title;
    lines = [open.body];
    if (run.paused) lines.push("The plan is waiting for you. Pick up whenever you're ready.");
  } else if (c && c.stage === 'running' && c.endsAt) {
    label = 'In progress';
    title = c.item.title;
    lines = [`Done when: ${c.item.finishLine}`, `Planned to end about ${formatTime(new Date(c.endsAt))}`];
    // "Keep going" appears with the check-in near the end, not while the step has plenty of time left.
    buttons = [
      { id: 'done', label: 'Done' },
      { id: 'stop', label: 'Stop for now' },
    ];
  } else if (c) {
    label = 'Up next';
    title = c.item.title;
    lines = [`Starts about ${formatTime(new Date(c.item.plannedStart))}`];
  }

  return (
    <View style={styles.card}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.title}>{title}</Text>
      {lines.map((l, i) => (
        <Text key={i} style={textStyles.muted}>
          {l}
        </Text>
      ))}
      {buttons.map((b, i) => (
        <Button key={b.id} label={b.label} kind={i === 0 ? 'primary' : 'secondary'} onPress={() => onTap(b.id)} />
      ))}
      <Button label="End this run" kind="secondary" onPress={onEnd} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.primary,
    padding: 16,
    marginBottom: 12,
  },
  label: { fontSize: 13, color: colors.muted, marginBottom: 4, textTransform: 'uppercase' },
  title: { fontSize: 20, fontWeight: '700', color: colors.text, marginBottom: 8 },
});
