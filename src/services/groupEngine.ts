import type {GroupMethod, SeatingPlan, Student, StudentGroup} from '../types/models';
import {createId} from '../db/database';

const GROUP_COLORS = [
  '#0F5C6E',
  '#2563EB',
  '#15803D',
  '#B45309',
  '#7C3AED',
  '#BE123C',
  '#0369A1',
  '#4D7C0F',
];

function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface GroupGenerationOptions {
  students: Student[];
  method: GroupMethod;
  mode: 'by_group_count' | 'by_group_size';
  countOrSize: number;
  seatingPlan?: SeatingPlan | null;
  previousPairHistory?: Array<[string, string]>;
  rng?: () => number;
}

export function generateStudentGroups(options: GroupGenerationOptions): StudentGroup[] {
  const rng = options.rng ?? Math.random;
  const activeStudents = options.students.filter((s) => !s.isArchived);
  if (activeStudents.length === 0) return [];

  const targetGroupCount =
    options.mode === 'by_group_count'
      ? Math.max(1, Math.min(options.countOrSize, activeStudents.length))
      : Math.max(1, Math.ceil(activeStudents.length / Math.max(1, options.countOrSize)));

  const groups: StudentGroup[] = Array.from({length: targetGroupCount}, (_, idx) => ({
    id: createId('grp'),
    name: `${idx + 1}. Grup`,
    color: GROUP_COLORS[idx % GROUP_COLORS.length],
    task: '',
    points: 0,
    durationMinutes: 10,
    studentIds: [],
  }));

  if (options.method === 'seating' && options.seatingPlan) {
    const orderedIds: string[] = [];
    const seatSorted = options.seatingPlan.seats
      .slice()
      .sort((a, b) => a.row - b.row || a.col - b.col);
    const activeIdSet = new Set(activeStudents.map((s) => s.id));
    for (const seat of seatSorted) {
      if (seat.studentId && activeIdSet.has(seat.studentId)) {
        orderedIds.push(seat.studentId);
      }
    }
    // Add any unseated students at the end
    for (const st of activeStudents) {
      if (!orderedIds.includes(st.id)) orderedIds.push(st.id);
    }

    // Chunk contiguously so nearby desk neighbors land in the same group
    const chunkSize = Math.ceil(orderedIds.length / targetGroupCount);
    orderedIds.forEach((id, idx) => {
      const gIdx = Math.min(targetGroupCount - 1, Math.floor(idx / chunkSize));
      groups[gIdx].studentIds.push(id);
    });
    return groups;
  }

  if (options.method === 'not_worked_together' && options.previousPairHistory?.length) {
    const pairPenalty = new Map<string, number>();
    for (const [a, b] of options.previousPairHistory) {
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      pairPenalty.set(key, (pairPenalty.get(key) ?? 0) + 1);
    }

    const pool = shuffle(activeStudents, rng);
    const maxPerGroup = Math.ceil(pool.length / targetGroupCount);

    for (const st of pool) {
      let bestGroup = groups[0];
      let bestScore = Infinity;

      for (const g of groups) {
        if (g.studentIds.length >= maxPerGroup) continue;
        let collisions = 0;
        for (const memberId of g.studentIds) {
          const key = st.id < memberId ? `${st.id}|${memberId}` : `${memberId}|${st.id}`;
          collisions += pairPenalty.get(key) ?? 0;
        }
        // Favor smaller groups slightly to maintain balance
        const score = collisions * 10 + g.studentIds.length;
        if (score < bestScore) {
          bestScore = score;
          bestGroup = g;
        }
      }
      bestGroup.studentIds.push(st.id);
    }
    return groups;
  }

  // Default: random / manual initial balanced distribution
  const ordered = options.method === 'manual' ? activeStudents : shuffle(activeStudents, rng);
  ordered.forEach((st, idx) => {
    groups[idx % targetGroupCount].studentIds.push(st.id);
  });

  return groups;
}
