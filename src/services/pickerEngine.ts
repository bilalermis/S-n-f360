import type {AttendanceRecord, ParticipationRecord, PickerMethod, Student} from '../types/models';

export interface PickerInput {
  students: Student[];
  method: PickerMethod;
  excludeAbsent: boolean;
  todayAttendance: AttendanceRecord[];
  participationHistory: ParticipationRecord[];
  alreadyPickedInCycle: string[];
  deferredStudentIds?: string[];
  customPoolIds?: string[];
  rng?: () => number;
}

export interface PickerResult {
  selected: Student | null;
  eligibleCount: number;
  cycleReset: boolean;
  excludedAbsentCount: number;
  nextCyclePickedIds: string[];
}

/**
 * Fair Student Picker Engine:
 * - Automatically excludes absent students when enabled
 * - Supports pure_random, no_repeat, never_called, least_recent, custom_pool
 * - Prevents the same students from being repeatedly picked
 */
export function pickFairStudent(input: PickerInput): PickerResult {
  const rng = input.rng ?? Math.random;
  const absentSet = new Set(
    input.todayAttendance
      .filter((r) => r.status === 'absent' || r.status === 'excused')
      .map((r) => r.studentId)
  );
  const deferredSet = new Set(input.deferredStudentIds ?? []);

  let basePool = input.students.filter((s) => !s.isArchived);

  if (input.method === 'custom_pool' && input.customPoolIds && input.customPoolIds.length > 0) {
    const customSet = new Set(input.customPoolIds);
    basePool = basePool.filter((s) => customSet.has(s.id));
  }

  let excludedAbsentCount = 0;
  if (input.excludeAbsent) {
    const before = basePool.length;
    basePool = basePool.filter((s) => !absentSet.has(s.id));
    excludedAbsentCount = before - basePool.length;
  }

  // Filter out deferred students unless everyone remaining is deferred
  const nonDeferred = basePool.filter((s) => !deferredSet.has(s.id));
  const activePool = nonDeferred.length > 0 ? nonDeferred : basePool;

  if (activePool.length === 0) {
    return {
      selected: null,
      eligibleCount: 0,
      cycleReset: false,
      excludedAbsentCount,
      nextCyclePickedIds: input.alreadyPickedInCycle,
    };
  }

  let candidates = activePool;
  let cycleReset = false;
  let nextCyclePickedIds = [...input.alreadyPickedInCycle];

  if (input.method === 'no_repeat') {
    const pickedSet = new Set(input.alreadyPickedInCycle);
    const remaining = activePool.filter((s) => !pickedSet.has(s.id));
    if (remaining.length > 0) {
      candidates = remaining;
    } else {
      // Complete cycle reset
      cycleReset = true;
      nextCyclePickedIds = [];
      candidates = activePool;
    }
  } else if (input.method === 'never_called') {
    const calledIds = new Set(
      input.participationHistory.filter((p) => p.type === 'turn').map((p) => p.studentId)
    );
    const neverCalled = activePool.filter((s) => !calledIds.has(s.id));
    candidates = neverCalled.length > 0 ? neverCalled : activePool;
  } else if (input.method === 'least_recent') {
    // Rank by last turn timestamp (null/never first, then oldest)
    const lastTurnByStudent = new Map<string, number>();
    for (const rec of input.participationHistory) {
      if (rec.type !== 'turn') continue;
      const t = new Date(rec.createdAt).getTime();
      const prev = lastTurnByStudent.get(rec.studentId) ?? 0;
      if (t > prev) lastTurnByStudent.set(rec.studentId, t);
    }

    const sorted = activePool.slice().sort((a, b) => {
      const ta = lastTurnByStudent.get(a.id) ?? 0;
      const tb = lastTurnByStudent.get(b.id) ?? 0;
      return ta - tb;
    });

    // Pick randomly among the top least-recent bucket (up to 3 students or same timestamp)
    const minTs = lastTurnByStudent.get(sorted[0].id) ?? 0;
    const sameMin = sorted.filter((s) => (lastTurnByStudent.get(s.id) ?? 0) === minTs);
    candidates = sameMin.length >= 2 ? sameMin : sorted.slice(0, Math.min(3, sorted.length));
  }

  const chosenIndex = Math.floor(rng() * candidates.length);
  const selected = candidates[chosenIndex];

  if (input.method === 'no_repeat') {
    nextCyclePickedIds = [...nextCyclePickedIds, selected.id];
  }

  return {
    selected,
    eligibleCount: activePool.length,
    cycleReset,
    excludedAbsentCount,
    nextCyclePickedIds,
  };
}
