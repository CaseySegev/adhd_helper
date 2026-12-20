import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { automaticDeadline, toDateKey } from './scheduling';
import TimeSlider from './TimeSlider';
import {
  CATEGORIES,
  ESTIMATE_NUDGE_MINUTES,
  MAX_ESTIMATE_MINUTES,
  MIN_ESTIMATE_MINUTES,
  canAddStep,
  addStep,
  clampEstimate,
  formatMinutes,
  makeId,
  removeStep,
  setEstimate,
  standInBreakdown,
  stepProblem,
  suggestCategory,
  totalEstimateMinutes,
  updateStep,
  type Category,
  type Step,
  type Task,
} from './breakdown';
import { Button, Screen, colors, textStyles } from './ui';

// The one place the app asks for a breakdown. Swap this for the real AI later.
const breakDown = standInBreakdown;

type Phase = 'describe' | 'category' | 'details' | 'review';

export default function TaskFlow({
  onSave,
  onCancel,
}: {
  onSave: (task: Task) => void;
  onCancel: () => void;
}) {
  const [phase, setPhase] = useState<Phase>('describe');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<Category>('Other');
  const [steps, setSteps] = useState<Step[]>([]);
  const [busy, setBusy] = useState(false);
  const [deadline, setDeadline] = useState<Date | null>(null); // null = none given
  const [important, setImportant] = useState(false);

  async function chooseCategory(c: Category) {
    setCategory(c);
    setPhase('details');
  }

  async function finishDetails() {
    setBusy(true);
    setSteps(await breakDown(description, category));
    setBusy(false);
    setPhase('review');
  }

  if (phase === 'describe') {
    return (
      <Screen title="What do you need to do?">
        <Text style={textStyles.muted}>
          Say it however you like. Messy or partial is fine, and you can include a due date.
        </Text>
        <TextInput
          style={styles.input}
          value={description}
          onChangeText={setDescription}
          placeholder="For example: write a history essay, due Friday"
          placeholderTextColor={colors.muted}
          multiline
          autoFocus
        />
        <View style={{ flex: 1 }} />
        <Button
          label="Next"
          disabled={description.trim() === ''}
          onPress={() => {
            setCategory(suggestCategory(description));
            setPhase('category');
          }}
        />
        <Button label="Cancel" kind="secondary" onPress={onCancel} />
      </Screen>
    );
  }

  if (phase === 'category') {
    const suggested = suggestCategory(description);
    return (
      <Screen title="What kind of task is this?">
        <Text style={textStyles.muted}>
          I think this is <Text style={{ fontWeight: '700' }}>{suggested}</Text>. Tap to confirm, or
          pick another.
        </Text>
        <Button
          label={`${suggested} (suggested)`}
          disabled={busy}
          onPress={() => chooseCategory(suggested)}
        />
        <View style={styles.chips}>
          {CATEGORIES.filter((c) => c !== suggested).map((c) => (
            <Pressable
              key={c}
              accessibilityRole="button"
              disabled={busy}
              onPress={() => chooseCategory(c)}
              style={styles.chip}
            >
              <Text style={styles.chipText}>{c}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ flex: 1 }} />
        <Button label="Back" kind="secondary" onPress={() => setPhase('describe')} />
      </Screen>
    );
  }

  if (phase === 'details') {
    return (
      <DetailsStep
        deadline={deadline}
        important={important}
        busy={busy}
        onDeadline={setDeadline}
        onImportant={setImportant}
        onNext={finishDetails}
        onBack={() => setPhase('category')}
      />
    );
  }

  return (
    <ReviewStep
      description={description}
      category={category}
      steps={steps}
      onChange={setSteps}
      onBack={() => setPhase('details')}
      onSave={() => {
        const now = new Date();
        onSave({
          id: makeId('task'),
          description: description.trim(),
          category,
          steps,
          createdAt: now.toISOString(),
          deadline: deadline ? toDateKey(deadline) : automaticDeadline(now),
          deadlineIsAutomatic: deadline === null,
          important,
        });
      }}
    />
  );
}

// ---------- Optional details: deadline and importance ----------

function DetailsStep({
  deadline,
  important,
  busy,
  onDeadline,
  onImportant,
  onNext,
  onBack,
}: {
  deadline: Date | null;
  important: boolean;
  busy: boolean;
  onDeadline: (d: Date | null) => void;
  onImportant: (v: boolean) => void;
  onNext: () => void;
  onBack: () => void;
}) {
  const [picking, setPicking] = useState(false);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return (
    <Screen title="Anything else?">
      <Text style={textStyles.muted}>Both of these are optional. You can just tap Next.</Text>

      <Text style={styles.cardTitle}>Deadline</Text>
      <Text style={textStyles.muted}>
        {deadline
          ? `Due ${deadline.toDateString()}`
          : 'No deadline: the plan will aim to finish within a week.'}
      </Text>
      <View style={styles.row}>
        <Pressable accessibilityRole="button" onPress={() => setPicking(true)}>
          <Text style={styles.link}>{deadline ? 'Change date' : 'Pick a date'}</Text>
        </Pressable>
        {deadline && (
          <Pressable accessibilityRole="button" onPress={() => onDeadline(null)}>
            <Text style={styles.link}>No deadline</Text>
          </Pressable>
        )}
      </View>
      {picking && (
        <DateTimePicker
          value={deadline ?? today}
          mode="date"
          minimumDate={today}
          onChange={(_, picked) => {
            setPicking(Platform.OS === 'ios'); // iPhone keeps it open; Android closes it
            if (picked) onDeadline(picked);
          }}
        />
      )}

      <Text style={[styles.cardTitle, { marginTop: 20 }]}>Importance</Text>
      <Text style={textStyles.muted}>
        Important tasks go first when there's room. Deadlines still come before importance.
      </Text>
      <View style={styles.chips}>
        <Pressable
          accessibilityRole="button"
          onPress={() => onImportant(false)}
          style={[styles.chip, !important && styles.chipSelected]}
        >
          <Text style={styles.chipText}>Normal</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => onImportant(true)}
          style={[styles.chip, important && styles.chipSelected]}
        >
          <Text style={styles.chipText}>Important</Text>
        </Pressable>
      </View>

      <View style={{ flex: 1 }} />
      <Button label="Next" disabled={busy} onPress={onNext} />
      <Button label="Back" kind="secondary" onPress={onBack} />
    </Screen>
  );
}

// ---------- Review: shows the first step, with the full list one tap away ----------

function ReviewStep({
  description,
  category,
  steps,
  onChange,
  onBack,
  onSave,
}: {
  description: string;
  category: Category;
  steps: Step[];
  onChange: (s: Step[]) => void;
  onBack: () => void;
  onSave: () => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const [adding, setAdding] = useState(false);
  const first = steps[0];

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen title="Here's the plan">
        <Text style={textStyles.muted}>
          {category} · {steps.length} {steps.length === 1 ? 'step' : 'steps'} · about{' '}
          {formatMinutes(totalEstimateMinutes(steps))} in total
        </Text>
        <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled">
          {!showAll && first && (
            <View style={styles.card}>
              <Text style={styles.cardLabel}>First step</Text>
              <Text style={styles.cardTitle}>{first.title}</Text>
              <Text style={textStyles.body}>Done when: {first.finishLine}</Text>
              <Text style={textStyles.muted}>About {formatMinutes(first.estimateMinutes)}</Text>
            </View>
          )}
          {showAll &&
            steps.map((step, i) => (
              <StepEditor
                key={step.id}
                index={i}
                step={step}
                onUpdate={(changes) => onChange(updateStep(steps, step.id, changes))}
                onTime={(minutes) => onChange(setEstimate(steps, step.id, minutes))}
                onRemove={() => onChange(removeStep(steps, step.id))}
              />
            ))}
          {showAll && adding && (
            <NewStepForm
              onAdd={(title, finishLine, minutes) => {
                onChange(addStep(steps, title, finishLine, minutes));
                setAdding(false);
              }}
              onCancel={() => setAdding(false)}
            />
          )}
          {showAll && !adding && canAddStep(steps) && (
            <Button label="Add a step" kind="secondary" onPress={() => setAdding(true)} />
          )}
          {showAll && !canAddStep(steps) && (
            <Text style={textStyles.muted}>That's the most a task can have (10 steps).</Text>
          )}
        </ScrollView>
        <Button
          label={showAll ? 'Hide the steps' : `See all ${steps.length} steps and edit`}
          kind="secondary"
          onPress={() => setShowAll((v) => !v)}
        />
        <Button label="Save this task" disabled={steps.length === 0} onPress={onSave} />
        <Button label="Back" kind="secondary" onPress={onBack} />
        <Text style={styles.footnote} numberOfLines={1}>
          {description}
        </Text>
      </Screen>
    </KeyboardAvoidingView>
  );
}

// Lets the user nudge a time up or down a little, 5 minutes at a time.
function TimeStepper({ minutes, onChange }: { minutes: number; onChange: (m: number) => void }) {
  return (
    <View>
      <TimeSlider minutes={minutes} onChange={onChange} />
      <View style={styles.stepper}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="5 minutes less"
        disabled={minutes <= MIN_ESTIMATE_MINUTES}
        onPress={() => onChange(minutes - ESTIMATE_NUDGE_MINUTES)}
        style={[styles.nudge, minutes <= MIN_ESTIMATE_MINUTES && styles.nudgeOff]}
      >
        <Text style={styles.nudgeText}>−5</Text>
      </Pressable>
      <Text style={styles.stepperValue}>about {formatMinutes(minutes)}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="5 minutes more"
        disabled={minutes >= MAX_ESTIMATE_MINUTES}
        onPress={() => onChange(minutes + ESTIMATE_NUDGE_MINUTES)}
        style={[styles.nudge, minutes >= MAX_ESTIMATE_MINUTES && styles.nudgeOff]}
      >
        <Text style={styles.nudgeText}>+5</Text>
      </Pressable>
      </View>
    </View>
  );
}

function StepEditor({
  index,
  step,
  onUpdate,
  onTime,
  onRemove,
}: {
  index: number;
  step: Step;
  onUpdate: (c: { title?: string; finishLine?: string }) => void;
  onTime: (minutes: number) => void;
  onRemove: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(step.title);
  const [finishLine, setFinishLine] = useState(step.finishLine);
  const problem = stepProblem({ title, finishLine });

  if (!editing) {
    return (
      <View style={styles.card}>
        <Text style={styles.cardLabel}>
          Step {index + 1} · {step.stepType}
        </Text>
        <Text style={styles.cardTitle}>{step.title}</Text>
        <Text style={textStyles.body}>Done when: {step.finishLine}</Text>
        <TimeStepper minutes={step.estimateMinutes} onChange={onTime} />
        <View style={styles.row}>
          <Pressable accessibilityRole="button" onPress={() => setEditing(true)}>
            <Text style={styles.link}>Edit</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onRemove}>
            <Text style={styles.link}>Remove</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>Step {index + 1}</Text>
      <TextInput style={styles.input} value={title} onChangeText={setTitle} placeholder="Step name" />
      <TextInput
        style={styles.input}
        value={finishLine}
        onChangeText={setFinishLine}
        placeholder="How will you know it's done?"
        multiline
      />
      {problem && <Text style={textStyles.warning}>{problem}</Text>}
      <Button
        label="Save step"
        disabled={problem !== null}
        onPress={() => {
          onUpdate({ title: title.trim(), finishLine: finishLine.trim() });
          setEditing(false);
        }}
      />
    </View>
  );
}

function NewStepForm({
  onAdd,
  onCancel,
}: {
  onAdd: (title: string, finishLine: string, minutes: number) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState('');
  const [finishLine, setFinishLine] = useState('');
  const [minutes, setMinutes] = useState(30);
  const problem = stepProblem({ title, finishLine });
  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>New step</Text>
      <TextInput style={styles.input} value={title} onChangeText={setTitle} placeholder="Step name" />
      <TextInput
        style={styles.input}
        value={finishLine}
        onChangeText={setFinishLine}
        placeholder="How will you know it's done?"
        multiline
      />
      <TimeStepper minutes={minutes} onChange={(m) => setMinutes(clampEstimate(m))} />
      <Button label="Add step" disabled={problem !== null} onPress={() => onAdd(title, finishLine, minutes)} />
      <Button label="Cancel" kind="secondary" onPress={onCancel} />
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    borderRadius: 10,
    padding: 12,
    fontSize: 17,
    color: colors.text,
    minHeight: 48,
    marginBottom: 12,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 18,
    backgroundColor: colors.card,
  },
  chipText: { fontSize: 16, color: colors.text },
  chipSelected: { backgroundColor: colors.selected, borderColor: colors.primary },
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
  row: { flexDirection: 'row', gap: 24 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  stepperValue: { fontSize: 16, color: colors.text, minWidth: 110, textAlign: 'center' },
  nudge: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: colors.card,
  },
  nudgeOff: { opacity: 0.35 },
  nudgeText: { fontSize: 17, fontWeight: '600', color: colors.text },
  link: { fontSize: 16, color: colors.primary, fontWeight: '600', paddingVertical: 6 },
  footnote: { fontSize: 13, color: colors.muted, textAlign: 'center', marginBottom: 16 },
});
