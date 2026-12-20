import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Task } from './breakdown';
import { Button, Screen, colors, textStyles } from './ui';

// A list of saved tasks, opened on demand, with a way to remove them (handy for testing).
export default function TasksScreen({
  tasks,
  onDelete,
  onClose,
}: {
  tasks: Task[];
  onDelete: (ids: string[]) => void;
  onClose: () => void;
}) {
  function confirmDelete(task: Task) {
    Alert.alert(
      'Remove this task?',
      `"${task.description}" and its ${task.steps.length} steps will be taken out of your plan. Time already recorded stays saved.`,
      [
        { text: 'Keep it', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => onDelete([task.id]) },
      ],
    );
  }

  function confirmDeleteAll() {
    Alert.alert(
      'Remove all tasks?',
      `All ${tasks.length} tasks will be taken out of your plan. Time already recorded stays saved.`,
      [
        { text: 'Keep them', style: 'cancel' },
        { text: 'Remove all', style: 'destructive', onPress: () => onDelete(tasks.map((t) => t.id)) },
      ],
    );
  }

  return (
    <Screen title="Your tasks">
      <ScrollView style={{ flex: 1 }}>
        {tasks.length === 0 && <Text style={textStyles.body}>No tasks right now.</Text>}
        {tasks.map((task) => (
          <View key={task.id} style={styles.card}>
            <Text style={styles.title}>{task.description}</Text>
            <Text style={textStyles.muted}>
              {task.category} · {task.steps.length} steps · due {task.deadline}
              {task.important ? ' · important' : ''}
            </Text>
            <Button label="Remove" kind="secondary" onPress={() => confirmDelete(task)} />
          </View>
        ))}
        {tasks.length > 1 && (
          <Button label="Remove all tasks" kind="secondary" onPress={confirmDeleteAll} />
        )}
      </ScrollView>
      <Button label="Back" kind="secondary" onPress={onClose} />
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
  title: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 6 },
});
