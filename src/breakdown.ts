// Task Breakdown (piece 2). Pure logic, no phone features.
//
// The breakdown is produced by `standInBreakdown`, a simple rule-based stand-in.
// When a real AI is added later, only that one function gets replaced: the rest of
// the app only sees the `Breaker` shape below.

export const CATEGORIES = ['School', 'Cleaning', 'Work', 'Errands', 'Other'] as const;
export type Category = (typeof CATEGORIES)[number];

export const STEP_TYPES = [
  'planning',
  'reading',
  'writing',
  'studying',
  'cleaning',
  'organizing',
  'admin',
  'reviewing',
  'other',
] as const;
export type StepType = (typeof STEP_TYPES)[number];

export type Step = {
  id: string;
  title: string; // what to do
  finishLine: string; // how you know it's done
  stepType: StepType;
  baseMinutes: number; // the estimate before any buffer
  estimateMinutes: number; // baseMinutes plus the buffer (or the user's own number, if edited)
  estimateEdited?: boolean; // true when the user changed the time themselves
};

export type Task = {
  id: string;
  description: string;
  category: Category;
  steps: Step[];
  createdAt: string; // ISO date text
  deadline: string; // "YYYY-MM-DD", the last day the task can be worked on
  deadlineIsAutomatic: boolean; // true when the user gave none (one week after adding)
  important: boolean; // marked important by the user
};

// Shape a real AI breakdown will also have to match.
export type Breaker = (description: string, category: Category) => Promise<Step[]>;

export const MAX_STEPS = 10;
export const SOFT_STEP_CAP_MINUTES = 60; // soft cap, before the buffer
export const FIRST_TIME_BUFFER = 0.25; // 25% when there is no history yet

export function estimateWithBuffer(baseMinutes: number, buffer: number = FIRST_TIME_BUFFER): number {
  return Math.round(baseMinutes * (1 + buffer));
}

let idCounter = 0;
export function makeId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}-${Math.random().toString(36).slice(2, 6)}`;
}

function makeStep(
  title: string,
  finishLine: string,
  stepType: StepType,
  baseMinutes: number,
): Step {
  return {
    id: makeId('step'),
    title,
    finishLine,
    stepType,
    baseMinutes,
    estimateMinutes: estimateWithBuffer(baseMinutes),
  };
}

// "Write a history essay, due Friday" -> "Write a history essay"
export function subjectOf(description: string): string {
  const text = description.trim();
  const withoutDue = text.replace(/[,;]?\s*\b(due|by|before)\b.*$/i, '').trim();
  const cleaned = (withoutDue || text).replace(/[.!?,;:]+$/, '').trim();
  return cleaned.length > 60 ? `${cleaned.slice(0, 57)}…` : cleaned;
}

// ---------- Category suggestion (the user confirms or changes it with one tap) ----------

const CATEGORY_WORDS: Record<Exclude<Category, 'Other'>, string[]> = {
  School: [
    'essay', 'paper', 'homework', 'assignment', 'exam', 'test', 'quiz', 'study', 'class',
    'lecture', 'thesis', 'report', 'chapter', 'course', 'lab',
  ],
  Cleaning: [
    'clean', 'tidy', 'laundry', 'dishes', 'vacuum', 'declutter', 'mop', 'dust', 'room',
    'kitchen', 'bathroom',
  ],
  Work: ['email', 'presentation', 'slides', 'client', 'meeting', 'proposal', 'invoice', 'boss'],
  Errands: [
    'buy', 'shop', 'groceries', 'appointment', 'renew', 'pay', 'pick up', 'form', 'mail',
    'bank', 'call',
  ],
};

export function suggestCategory(description: string): Category {
  const text = description.toLowerCase();
  let best: Category = 'Other';
  let bestHits = 0;
  for (const category of Object.keys(CATEGORY_WORDS) as Exclude<Category, 'Other'>[]) {
    const hits = CATEGORY_WORDS[category].filter((w) => new RegExp(`\\b${w}`).test(text)).length;
    if (hits > bestHits) {
      best = category;
      bestHits = hits;
    }
  }
  return best;
}

// ---------- The stand-in breakdown ----------

type Kind = 'writing' | 'studying' | 'cleaning' | 'errand' | 'generic';

function kindOf(description: string, category: Category): Kind {
  const text = description.toLowerCase();
  if (/\b(essay|paper|report|thesis|article|proposal|write|draft)/.test(text)) return 'writing';
  if (/\b(exam|test|quiz|study|revise|learn)/.test(text)) return 'studying';
  if (category === 'Cleaning') return 'cleaning';
  if (category === 'Errands') return 'errand';
  if (category === 'School') return 'studying';
  return 'generic';
}

function writingSteps(s: string): Step[] {
  return [
    makeStep(
      'Set up and list what to cover',
      `A blank document is open and has 3 bullet points of what "${s}" needs to cover`,
      'planning', 15),
    makeStep(
      'Find your sources or material',
      'You have 3 sources or notes saved, with one useful fact written next to each',
      'reading', 45),
    makeStep(
      'Write the outline',
      'The outline has a heading for each section and 2 bullet points under each heading',
      'planning', 30),
    makeStep(
      'Write the intro',
      'The intro is written: 4 to 5 sentences that say what the piece is about',
      'writing', 40),
    makeStep(
      'Write the first main section',
      'The first main section is written (about 250 words)',
      'writing', 60),
    makeStep(
      'Write the second main section',
      'The second main section is written (about 250 words)',
      'writing', 60),
    makeStep(
      'Write the conclusion',
      'The conclusion is written: 3 to 4 sentences that sum things up',
      'writing', 40),
    makeStep(
      'Read it through and fix it',
      'You read it aloud once and fixed at least 5 spots that sounded off',
      'reviewing', 30),
    makeStep(
      'Final check and save',
      'Sources and formatting are checked and the final file is saved with a clear name',
      'reviewing', 20),
  ];
}

function studyingSteps(s: string): Step[] {
  return [
    makeStep(
      'List the topics',
      `You have a list of every topic that "${s}" covers, with the hardest one starred`,
      'planning', 15),
    makeStep(
      'Study the first topic',
      'You wrote a 5-line summary of the first topic from memory',
      'studying', 45),
    makeStep(
      'Study the second topic',
      'You wrote a 5-line summary of the second topic from memory',
      'studying', 45),
    makeStep(
      'Study the starred topic',
      'You wrote a 5-line summary of the starred topic and 3 questions about it',
      'studying', 45),
    makeStep(
      'Practice questions',
      'You answered 10 practice questions and marked the ones you got wrong',
      'studying', 45),
    makeStep(
      'Fix the weak spots',
      'You reviewed every marked question and can explain each answer in one sentence',
      'studying', 30),
    makeStep(
      'Quick final review',
      'You read through all your summaries once',
      'reviewing', 20),
  ];
}

function cleaningSteps(s: string): Step[] {
  return [
    makeStep(
      'Trash pass',
      'All trash is in a bag and the bag is by the door',
      'cleaning', 10),
    makeStep(
      'Clear the floor',
      'Nothing is left on the floor: everything is put away or in one pile',
      'organizing', 20),
    makeStep(
      'Clear one surface',
      'One surface (desk, table or counter) is completely empty',
      'organizing', 20),
    makeStep(
      'Wipe and dust',
      'The cleared surface is wiped and visible dust is gone',
      'cleaning', 20),
    makeStep(
      'Deal with the pile',
      'The pile is sorted and every item has a place',
      'organizing', 30),
    makeStep(
      'Floors',
      `The floor is vacuumed or swept, so "${s}" is done`,
      'cleaning', 20),
  ];
}

function errandSteps(s: string): Step[] {
  return [
    makeStep(
      'Write down what you need',
      `A short list says exactly what "${s}" needs: items, papers, names or numbers`,
      'planning', 10),
    makeStep(
      'Gather what you need',
      'Everything on the list is in one place (or in one bag)',
      'admin', 20),
    makeStep(
      'Do the main part',
      'The main action is finished (bought, sent, booked or paid)',
      'admin', 45),
    makeStep(
      'Confirm and file it',
      'You have a confirmation, receipt or note saved where you can find it',
      'admin', 10),
  ];
}

function genericSteps(s: string): Step[] {
  return [
    makeStep(
      'Say what "done" looks like',
      `One sentence is written that says what "${s}" looks like when it is finished`,
      'planning', 15),
    makeStep(
      'Split it into parts',
      'You have a list of 3 to 5 parts that make up the whole task',
      'planning', 20),
    makeStep(
      'Do the first part',
      'The first part on your list is finished and crossed off',
      'other', 45),
    makeStep(
      'Do the second part',
      'The second part on your list is finished and crossed off',
      'other', 45),
    makeStep(
      'Do the remaining parts',
      'Every part on your list is crossed off',
      'other', 45),
    makeStep(
      'Check it against "done"',
      'You compared the result with your "done" sentence and fixed anything that was off',
      'reviewing', 20),
  ];
}

export const standInBreakdown: Breaker = async (description, category) => {
  const s = subjectOf(description);
  const kind = kindOf(description, category);
  const steps =
    kind === 'writing' ? writingSteps(s)
    : kind === 'studying' ? studyingSteps(s)
    : kind === 'cleaning' ? cleaningSteps(s)
    : kind === 'errand' ? errandSteps(s)
    : genericSteps(s);
  return steps.slice(0, MAX_STEPS);
};

// ---------- Editing steps ----------

// Returns a plain-language reason a step can't be saved, or null if it's fine.
export function stepProblem(step: Pick<Step, 'title' | 'finishLine'>): string | null {
  if (step.title.trim() === '') return 'Give the step a name.';
  if (step.finishLine.trim() === '') return 'Say how you will know it is done.';
  return null;
}

export function canAddStep(steps: Step[]): boolean {
  return steps.length < MAX_STEPS;
}

// The user can nudge a step's time a little, in 5-minute steps.
export const MIN_ESTIMATE_MINUTES = 5;
export const MAX_ESTIMATE_MINUTES = 120;
export const ESTIMATE_NUDGE_MINUTES = 5;

export function clampEstimate(minutes: number): number {
  return Math.min(MAX_ESTIMATE_MINUTES, Math.max(MIN_ESTIMATE_MINUTES, Math.round(minutes)));
}

// A slider position (0 = far left, 1 = far right) to a time in 5-minute intervals.
export function estimateFromRatio(ratio: number): number {
  const steps = (MAX_ESTIMATE_MINUTES - MIN_ESTIMATE_MINUTES) / ESTIMATE_NUDGE_MINUTES;
  const index = Math.round(Math.min(1, Math.max(0, ratio)) * steps);
  return MIN_ESTIMATE_MINUTES + index * ESTIMATE_NUDGE_MINUTES;
}

// The other way round: where the slider handle sits for a given time.
export function ratioFromEstimate(minutes: number): number {
  return (clampEstimate(minutes) - MIN_ESTIMATE_MINUTES) / (MAX_ESTIMATE_MINUTES - MIN_ESTIMATE_MINUTES);
}

// Sets a step's time to the user's own number.
export function setEstimate(steps: Step[], id: string, minutes: number): Step[] {
  return steps.map((s) =>
    s.id === id ? { ...s, estimateMinutes: clampEstimate(minutes), estimateEdited: true } : s,
  );
}

export function nudgeEstimate(steps: Step[], id: string, deltaMinutes: number): Step[] {
  const step = steps.find((s) => s.id === id);
  return step ? setEstimate(steps, id, step.estimateMinutes + deltaMinutes) : steps;
}

// New steps from the user get a middle-of-the-road estimate (or the time they pick); learning refines it later.
export function addStep(
  steps: Step[],
  title: string,
  finishLine: string,
  estimateMinutes?: number,
): Step[] {
  if (!canAddStep(steps)) return steps;
  if (stepProblem({ title, finishLine }) !== null) return steps;
  const step = makeStep(title.trim(), finishLine.trim(), 'other', 30);
  if (estimateMinutes !== undefined) {
    step.estimateMinutes = clampEstimate(estimateMinutes);
    step.estimateEdited = true;
  }
  return [...steps, step];
}

export function removeStep(steps: Step[], id: string): Step[] {
  return steps.filter((s) => s.id !== id);
}

export function updateStep(
  steps: Step[],
  id: string,
  changes: Partial<Pick<Step, 'title' | 'finishLine'>>,
): Step[] {
  return steps.map((s) => {
    if (s.id !== id) return s;
    const next = { ...s, ...changes };
    return stepProblem(next) === null ? next : s;
  });
}

export function totalEstimateMinutes(steps: Step[]): number {
  return steps.reduce((sum, s) => sum + s.estimateMinutes, 0);
}

export function formatMinutes(total: number): string {
  if (total < 60) return `${total} min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}
