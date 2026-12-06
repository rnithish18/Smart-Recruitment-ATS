export interface PracticeChecklistDimension {
  key: 'structure' | 'specifics' | 'numbers' | 'length';
  label: string;
  met: boolean;
  detail: string;
  tip: string;
}

export interface PracticeChecklistReport {
  disclaimer: string;
  metCount: number;
  totalCount: number;
  dimensions: PracticeChecklistDimension[];
  tips: string[];
}

/**
 * Evaluates browser-only STAR practice notes and self-check marks locally.
 * Pure client-side checklist helper, never an employer assessment.
 */
export function buildPracticeChecklistReport(input: {
  noteText: string;
  checkedIndices: number[];
  durationSeconds: number;
}): PracticeChecklistReport {
  const note = input.noteText.trim();
  const words = note ? note.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const checkedSet = new Set(input.checkedIndices);

  const hasStructureCues =
    /\b(situation|task|action|result|goal|outcome|problem|approach)\b/i.test(note) ||
    note.split(/[.!?\n]+/).filter((s) => s.trim().length > 8).length >= 3;
  const structureMet = checkedSet.has(0) || (hasStructureCues && wordCount >= 25);

  const hasSpecificCues =
    /\b(built|designed|tested|debugged|reduced|fixed|migrated|wrote|implemented|reviewed|deployed|led|analyzed|measured)\b/i.test(
      note,
    ) || wordCount >= 35;
  const specificsMet = checkedSet.has(1) || (hasSpecificCues && wordCount >= 25);

  const hasNumbers = /\b\d+(?:\.\d+)?%?\b/.test(note);
  const numbersMet = checkedSet.has(2) || hasNumbers;

  const lengthInRange =
    (wordCount >= 35 && wordCount <= 260) ||
    (input.durationSeconds >= 30 && input.durationSeconds <= 150);
  const lengthMet = checkedSet.has(3) || lengthInRange;

  const dimensions: PracticeChecklistDimension[] = [
    {
      key: 'structure',
      label: 'Structure (STAR flow)',
      met: structureMet,
      detail: structureMet
        ? 'Covers context, personal ownership, and outcome flow.'
        : 'Add distinct Situation, Task, Action, and Result parts.',
      tip: 'Separate your answer cleanly into context (15s), your concrete action (60s), and result (15s).',
    },
    {
      key: 'specifics',
      label: 'Specific actions',
      met: specificsMet,
      detail: specificsMet
        ? 'Includes concrete personal execution steps.'
        : 'Replace "we worked on" with specific tools and decisions you owned.',
      tip: 'Use action verbs ("I profiled", "I wrote tests for") to clarify your individual contribution.',
    },
    {
      key: 'numbers',
      label: 'Numbers & measurable checks',
      met: numbersMet,
      detail: numbersMet
        ? 'Includes a concrete figure, count, or verification check.'
        : 'No measurable outcome, metric, or timeframe spotted yet.',
      tip: 'Add one real number or verification check (e.g., query latency ms, error drop, or deadline met).',
    },
    {
      key: 'length',
      label: 'Length & timing',
      met: lengthMet,
      detail:
        wordCount > 0 || input.durationSeconds > 0
          ? `${wordCount} words drafted · ${input.durationSeconds}s timer recorded.`
          : 'Record a 60–120s run or draft ~40–220 words.',
      tip: 'Aim for ~90–120 seconds spoken (roughly 120–200 concise words) so every point lands clearly.',
    },
  ];

  const tips = dimensions.filter((d) => !d.met).map((d) => d.tip);
  const metCount = dimensions.filter((d) => d.met).length;

  return {
    disclaimer: 'Practice checklist, not an assessment',
    metCount,
    totalCount: dimensions.length,
    dimensions,
    tips,
  };
}
