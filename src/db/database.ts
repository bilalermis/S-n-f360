import Dexie, {type Table} from 'dexie';
import type {
  AcademicYear,
  AnswerCard,
  AssessmentResponse,
  AssessmentSession,
  Assignment,
  AssignmentSubmission,
  AttendanceRecord,
  BoardLayout,
  Enrollment,
  LearningEvidence,
  LearningOutcome,
  LessonPlan,
  LessonSession,
  ParticipationRecord,
  QuestionBankItem,
  Reminder,
  ResourceItem,
  ReviewSchedule,
  SchoolClass,
  SeatingPlan,
  Student,
  TeacherNote,
  TeacherSettings,
  TimetableSlot,
} from '../types/models';

export class Sinif360Database extends Dexie {
  teacherSettings!: Table<TeacherSettings, string>;
  academicYears!: Table<AcademicYear, string>;
  classes!: Table<SchoolClass, string>;
  students!: Table<Student, string>;
  enrollments!: Table<Enrollment, string>;
  seatingPlans!: Table<SeatingPlan, string>;
  attendanceRecords!: Table<AttendanceRecord, string>;
  lessonSessions!: Table<LessonSession, string>;
  lessonPlans!: Table<LessonPlan, string>;
  timetable!: Table<TimetableSlot, string>;
  participationRecords!: Table<ParticipationRecord, string>;
  assignments!: Table<Assignment, string>;
  assignmentSubmissions!: Table<AssignmentSubmission, string>;
  questionBank!: Table<QuestionBankItem, string>;
  assessmentSessions!: Table<AssessmentSession, string>;
  assessmentResponses!: Table<AssessmentResponse, string>;
  answerCards!: Table<AnswerCard, string>;
  learningOutcomes!: Table<LearningOutcome, string>;
  learningEvidence!: Table<LearningEvidence, string>;
  teacherNotes!: Table<TeacherNote, string>;
  reviewSchedules!: Table<ReviewSchedule, string>;
  resources!: Table<ResourceItem, string>;
  boardLayouts!: Table<BoardLayout, string>;
  reminders!: Table<Reminder, string>;

  constructor(name = 'Sinif360DB') {
    super(name);
    this.version(1).stores({
      teacherSettings: 'id, updatedAt',
      academicYears: 'id, name, isActive, isArchived',
      classes: 'id, academicYearId, name, gradeLevel, isArchived, isDemo',
      students: 'id, classId, schoolNumber, fullName, answerCardNumber, isDemo, [classId+schoolNumber]',
      enrollments: 'id, studentId, classId, academicYearId, status',
      seatingPlans: 'id, classId, isActive, updatedAt',
      attendanceRecords: 'id, classId, studentId, date, lessonOrder, status, [classId+date+lessonOrder], [classId+studentId+date+lessonOrder]',
      lessonSessions: 'id, classId, date, status, updatedAt',
      lessonPlans: 'id, classId, subject, gradeLevel',
      timetable: 'id, dayOfWeek, lessonOrder, classId, [dayOfWeek+lessonOrder]',
      participationRecords: 'id, classId, studentId, date, type',
      assignments: 'id, classId, dueDate',
      assignmentSubmissions: 'id, assignmentId, studentId, status, [assignmentId+studentId]',
      questionBank: 'id, branch, gradeLevel, unit, topic, difficulty, questionType',
      assessmentSessions: 'id, classId, date, type',
      assessmentResponses: 'id, sessionId, studentId, cardNumber',
      answerCards: 'id, studentId, classId, cardNumber',
      learningOutcomes: 'id, branch, gradeLevel, code',
      learningEvidence: 'id, studentId, classId, outcomeId, status, date',
      teacherNotes: 'id, classId, studentId, date, category',
      reviewSchedules: 'id, classId, nextReviewDate, completed',
      resources: 'id, classId, unit, fileType, isFavorite',
      boardLayouts: 'id, name, templateKey, isTemplate, updatedAt',
      reminders: 'id, classId, dueDate, type, completed',
    });
  }
}

export const db = new Sinif360Database();

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function todayDateString(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function ensureBaseSettings(targetDb: Sinif360Database = db): Promise<TeacherSettings> {
  const existing = await targetDb.teacherSettings.get('default_settings');
  if (existing) return existing;

  const ts = nowIso();
  const initial: TeacherSettings = {
    id: 'default_settings',
    teacherName: 'Öğretmen',
    branch: 'Genel',
    schoolName: '',
    defaultLessonMinutes: 40,
    theme: 'light',
    highContrast: false,
    fontScale: 'normal',
    favoriteTools: ['live', 'attendance', 'seating', 'picker', 'sound'],
    autoHidePrivateInSingleScreen: true,
    soundAlertEnabled: true,
    reviewIntervalsDays: [1, 3, 7, 14, 30],
    createdAt: ts,
    updatedAt: ts,
  };
  await targetDb.teacherSettings.put(initial);

  const yearCount = await targetDb.academicYears.count();
  if (yearCount === 0) {
    const year = new Date().getFullYear();
    const startYear = new Date().getMonth() >= 7 ? year : year - 1;
    await targetDb.academicYears.put({
      id: 'ay_active',
      name: `${startYear}-${startYear + 1}`,
      startDate: `${startYear}-09-01`,
      endDate: `${startYear + 1}-06-20`,
      isActive: true,
      isArchived: false,
      createdAt: ts,
      updatedAt: ts,
    });
  }

  return initial;
}

/**
 * Relational cascade delete for a class and all dependent records
 */
export async function deleteClassCascade(classId: string, targetDb: Sinif360Database = db): Promise<void> {
  await targetDb.transaction(
    'rw',
    [
      targetDb.classes,
      targetDb.students,
      targetDb.enrollments,
      targetDb.seatingPlans,
      targetDb.attendanceRecords,
      targetDb.lessonSessions,
      targetDb.timetable,
      targetDb.participationRecords,
      targetDb.assignments,
      targetDb.teacherNotes,
      targetDb.reminders,
      targetDb.answerCards,
    ],
    async () => {
      await targetDb.students.where('classId').equals(classId).delete();
      await targetDb.enrollments.where('classId').equals(classId).delete();
      await targetDb.seatingPlans.where('classId').equals(classId).delete();
      await targetDb.attendanceRecords.where('classId').equals(classId).delete();
      await targetDb.lessonSessions.where('classId').equals(classId).delete();
      await targetDb.timetable.where('classId').equals(classId).delete();
      await targetDb.participationRecords.where('classId').equals(classId).delete();
      await targetDb.assignments.where('classId').equals(classId).delete();
      await targetDb.teacherNotes.where('classId').equals(classId).delete();
      await targetDb.reminders.where('classId').equals(classId).delete();
      await targetDb.answerCards.where('classId').equals(classId).delete();
      await targetDb.classes.delete(classId);
    }
  );
}

/**
 * Relational cascade delete for a single student
 */
export async function deleteStudentCascade(studentId: string, targetDb: Sinif360Database = db): Promise<void> {
  await targetDb.transaction(
    'rw',
    [
      targetDb.students,
      targetDb.enrollments,
      targetDb.attendanceRecords,
      targetDb.participationRecords,
      targetDb.teacherNotes,
      targetDb.seatingPlans,
      targetDb.answerCards,
    ],
    async () => {
      const student = await targetDb.students.get(studentId);
      if (student) {
        const plans = await targetDb.seatingPlans.where('classId').equals(student.classId).toArray();
        for (const plan of plans) {
          const updatedSeats = plan.seats.map((s) =>
            s.studentId === studentId ? {...s, studentId: null, locked: false} : s
          );
          await targetDb.seatingPlans.update(plan.id, {seats: updatedSeats, updatedAt: nowIso()});
        }
      }
      await targetDb.enrollments.where('studentId').equals(studentId).delete();
      await targetDb.attendanceRecords.where('studentId').equals(studentId).delete();
      await targetDb.participationRecords.where('studentId').equals(studentId).delete();
      await targetDb.teacherNotes.where('studentId').equals(studentId).delete();
      await targetDb.answerCards.where('studentId').equals(studentId).delete();
      await targetDb.students.delete(studentId);
    }
  );
}

/**
 * Transfer student between classes cleanly while recording enrollment history
 */
export async function transferStudentToClass(
  studentId: string,
  targetClassId: string,
  targetDb: Sinif360Database = db
): Promise<void> {
  const ts = nowIso();
  await targetDb.transaction(
    'rw',
    [targetDb.students, targetDb.enrollments, targetDb.seatingPlans],
    async () => {
      const student = await targetDb.students.get(studentId);
      if (!student || student.classId === targetClassId) return;

      // Remove from old seating plans
      const oldPlans = await targetDb.seatingPlans.where('classId').equals(student.classId).toArray();
      for (const plan of oldPlans) {
        const cleaned = plan.seats.map((s) =>
          s.studentId === studentId ? {...s, studentId: null, locked: false} : s
        );
        await targetDb.seatingPlans.update(plan.id, {seats: cleaned, updatedAt: ts});
      }

      // Update old active enrollment
      const oldEnrollments = await targetDb.enrollments
        .where('studentId')
        .equals(studentId)
        .filter((e) => e.status === 'active')
        .toArray();
      for (const enr of oldEnrollments) {
        await targetDb.enrollments.update(enr.id, {
          status: 'transferred',
          leftAt: ts,
          updatedAt: ts,
        });
      }

      // Compute next available card number in target class
      const targetStudents = await targetDb.students.where('classId').equals(targetClassId).toArray();
      const maxCard = targetStudents.reduce((acc, s) => Math.max(acc, s.answerCardNumber || 0), 0);

      await targetDb.students.update(studentId, {
        classId: targetClassId,
        answerCardNumber: maxCard + 1,
        updatedAt: ts,
      });

      await targetDb.enrollments.add({
        id: createId('enr'),
        studentId,
        classId: targetClassId,
        academicYearId: 'ay_active',
        enrolledAt: ts,
        status: 'active',
        createdAt: ts,
        updatedAt: ts,
      });
    }
  );
}

/**
 * Clear ONLY demo-flagged data, preserving real teacher records
 */
export async function clearDemoData(targetDb: Sinif360Database = db): Promise<void> {
  for (const table of targetDb.tables) {
    const demoIds = (await table.toArray())
      .filter((row: {isDemo?: boolean; id: string}) => row.isDemo === true)
      .map((row: {id: string}) => row.id);
    if (demoIds.length > 0) {
      await table.bulkDelete(demoIds);
    }
  }
}

/**
 * Clear ALL local data (KVKK full data deletion)
 */
export async function wipeAllData(targetDb: Sinif360Database = db): Promise<void> {
  for (const table of targetDb.tables) {
    await table.clear();
  }
  await ensureBaseSettings(targetDb);
}
