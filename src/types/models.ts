export type AttendanceStatus =
  | 'present'
  | 'absent'
  | 'late'
  | 'excused'
  | 'unmarked';

export type AssignmentStatus =
  | 'unchecked'
  | 'completed'
  | 'partial'
  | 'incomplete'
  | 'late';

export type LearningStatus =
  | 'not_assessed'
  | 'needs_support'
  | 'developing'
  | 'achieved';

export type ParticipationType =
  | 'turn'
  | 'active'
  | 'homework_check'
  | 'support_needed';

export type SoundMode =
  | 'silent'
  | 'whisper'
  | 'group'
  | 'normal'
  | 'free';

export type PickerMethod =
  | 'pure_random'
  | 'no_repeat'
  | 'never_called'
  | 'least_recent'
  | 'custom_pool';

export type GroupMethod =
  | 'random'
  | 'seating'
  | 'not_worked_together'
  | 'manual';

export type WidgetType =
  | 'clock'
  | 'timer'
  | 'lesson_flow'
  | 'goals'
  | 'text'
  | 'picker'
  | 'wheel'
  | 'scoreboard'
  | 'dice'
  | 'traffic_light'
  | 'sound_meter'
  | 'work_symbols'
  | 'qr_code'
  | 'calculator'
  | 'tasks'
  | 'whiteboard';

export interface BaseEntity {
  id: string;
  createdAt: string;
  updatedAt: string;
  isDemo?: boolean;
}

// 1. TeacherSettings
export interface TeacherSettings extends BaseEntity {
  teacherName: string;
  branch: string;
  schoolName: string;
  defaultLessonMinutes: number;
  theme: 'light' | 'dark';
  highContrast: boolean;
  fontScale: 'normal' | 'large' | 'board';
  pinHash?: string;
  favoriteTools: string[];
  autoHidePrivateInSingleScreen: boolean;
  soundAlertEnabled: boolean;
  reviewIntervalsDays: number[];
}

// 2. AcademicYears
export interface AcademicYear extends BaseEntity {
  name: string; // e.g., "2026-2027"
  startDate: string;
  endDate: string;
  isActive: boolean;
  isArchived: boolean;
}

// 3. Classes
export interface SchoolClass extends BaseEntity {
  academicYearId: string;
  name: string; // e.g., "7-A"
  gradeLevel: number;
  section: string;
  subject: string;
  room?: string;
  color: string;
  isArchived: boolean;
}

// 4. Students
export interface Student extends BaseEntity {
  classId: string;
  firstName: string;
  lastName: string;
  fullName: string;
  schoolNumber: string;
  photoDataUrl?: string;
  answerCardNumber: number;
  supportNeedNote?: string;
  isArchived?: boolean;
}

// 5. Enrollments
export interface Enrollment extends BaseEntity {
  studentId: string;
  classId: string;
  academicYearId: string;
  enrolledAt: string;
  leftAt?: string;
  status: 'active' | 'transferred' | 'archived';
}

// 6. SeatingPlans
export interface SeatAssignment {
  row: number;
  col: number;
  studentId: string | null;
  locked: boolean;
}

export interface SeatingPlan extends BaseEntity {
  classId: string;
  name: string;
  rows: number;
  cols: number;
  deskGrouping: 'pairs' | 'singles' | 'u_shape';
  boardPosition: 'top' | 'bottom';
  teacherDeskPosition: 'left' | 'center' | 'right';
  seats: SeatAssignment[];
  isActive: boolean;
}

// 7. AttendanceRecords
export interface AttendanceRecord extends BaseEntity {
  classId: string;
  studentId: string;
  date: string; // YYYY-MM-DD
  lessonOrder: number; // 1..8
  status: AttendanceStatus;
  note?: string;
}

// 8. LessonSessions ("Nerede Kalmıştık?" & Ders Günlüğü)
export interface LessonSession extends BaseEntity {
  classId: string;
  date: string;
  lessonOrder: number;
  durationMinutes: number;
  topic: string;
  pageOrActivity: string;
  completedOutcomes: string[];
  materialsUsed: string[];
  assessmentsDone: string;
  homeworkGiven: string;
  nextLessonReview: string;
  teacherNotes: string;
  whiteboardSnapshot?: string;
  status: 'active' | 'completed';
}

// 9. LessonPlans
export interface LessonStage {
  id: string;
  title: string;
  minutes: number;
  note?: string;
}

export interface LessonPlan extends BaseEntity {
  classId?: string;
  title: string;
  subject: string;
  gradeLevel: number;
  totalMinutes: number;
  stages: LessonStage[];
  objectives: string[];
}

// 10. Timetable
export interface TimetableSlot extends BaseEntity {
  dayOfWeek: 1 | 2 | 3 | 4 | 5; // 1=Pazartesi ... 5=Cuma
  lessonOrder: number; // 1..8
  startTime: string; // "08:30"
  endTime: string; // "09:10"
  classId: string;
  subject: string;
  room?: string;
}

// 11. ParticipationRecords
export interface ParticipationRecord extends BaseEntity {
  classId: string;
  studentId: string;
  date: string;
  type: ParticipationType;
  value: number; // +1, etc.
  note?: string;
}

// 12. Assignments
export interface Assignment extends BaseEntity {
  classId: string;
  title: string;
  description: string;
  dueDate: string;
  criteria?: string;
  assignedStudentIds?: string[]; // empty = whole class
}

// 13. AssignmentSubmissions
export interface AssignmentSubmission extends BaseEntity {
  assignmentId: string;
  studentId: string;
  status: AssignmentStatus;
  feedback?: string;
  checkedAt?: string;
}

// 14. QuestionBank
export interface QuestionBankItem extends BaseEntity {
  branch: string;
  gradeLevel: number;
  unit: string;
  topic: string;
  outcomeCode?: string;
  processComponent?: string;
  difficulty: 'easy' | 'medium' | 'hard';
  questionType: 'mcq' | 'true_false' | 'open' | 'matching' | 'ordering' | 'fill_blank';
  stem: string;
  options?: string[];
  correctAnswer?: string;
}

// 15. AssessmentSessions
export interface AssessmentSession extends BaseEntity {
  classId: string;
  title: string;
  type: 'mcq_4' | 'true_false' | 'yes_no' | 'self_1_4' | 'poll' | 'readiness' | 'quick_check' | 'exit_ticket';
  questionText?: string;
  correctOption?: string;
  date: string;
  isAnonymous: boolean;
}

// 16. AssessmentResponses
export interface AssessmentResponse extends BaseEntity {
  sessionId: string;
  studentId?: string;
  cardNumber?: number;
  answer: string;
  isCorrect?: boolean;
  confidence?: number;
  source: 'camera' | 'manual';
}

// 17. AnswerCards
export interface AnswerCard extends BaseEntity {
  studentId: string;
  classId: string;
  cardNumber: number;
  markerCode: string;
}

// 18. LearningOutcomes
export interface LearningOutcome extends BaseEntity {
  branch: string;
  gradeLevel: number;
  code: string;
  title: string;
  processComponent?: string;
  domainSkill?: string;
  conceptualSkill?: string;
  socialEmotionalSkill?: string;
  literacySkill?: string;
  valueLink?: string;
}

// 19. LearningEvidence
export interface LearningEvidence extends BaseEntity {
  studentId: string;
  classId: string;
  outcomeId: string;
  status: LearningStatus;
  evidenceNote: string;
  date: string;
}

// 20. TeacherNotes (strictly teacher-only!)
export interface TeacherNote extends BaseEntity {
  classId: string;
  studentId?: string;
  date: string;
  category: 'observation' | 'support' | 'parent' | 'general';
  content: string;
}

// 21. ReviewSchedules
export interface ReviewSchedule extends BaseEntity {
  classId: string;
  topic: string;
  coveredDate: string;
  intervalDays: number;
  nextReviewDate: string;
  completed: boolean;
}

// 22. Resources
export interface ResourceItem extends BaseEntity {
  classId?: string;
  unit?: string;
  topic?: string;
  title: string;
  fileType: 'pdf' | 'word' | 'ppt' | 'excel' | 'image' | 'video' | 'audio' | 'link' | 'html';
  urlOrData?: string;
  isFavorite: boolean;
}

// 23. BoardLayouts
export interface BoardWidgetInstance {
  id: string;
  type: WidgetType;
  title: string;
  x: number; // percentage 0..100 or grid col
  y: number;
  w: number; // px or grid units
  h: number;
  zIndex: number;
  config: Record<string, unknown>;
}

export interface BoardLayout extends BaseEntity {
  name: string;
  templateKey?: string;
  isTemplate: boolean;
  widgets: BoardWidgetInstance[];
}

// 24. Reminders
export interface Reminder extends BaseEntity {
  classId?: string;
  title: string;
  dueDate: string;
  type: 'reminder' | 'exam' | 'homework_check';
  completed: boolean;
}

// Team/Group persistence helper (stored inside BoardLayout or LessonSession or local)
export interface StudentGroup {
  id: string;
  name: string;
  color: string;
  task: string;
  points: number;
  durationMinutes: number;
  studentIds: string[];
}

export const ATTENDANCE_LABELS: Record<AttendanceStatus, string> = {
  present: 'Geldi',
  absent: 'Gelmedi',
  late: 'Geç geldi',
  excused: 'İzinli',
  unmarked: 'İşaretlenmedi',
};

export const DAY_NAMES: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: 'Pazartesi',
  2: 'Salı',
  3: 'Çarşamba',
  4: 'Perşembe',
  5: 'Cuma',
};

export const DEFAULT_LESSON_STAGES: LessonStage[] = [
  {id: 'st-1', title: 'Hazırlık', minutes: 3, note: 'Yoklama ve materyal hazırlığı'},
  {id: 'st-2', title: 'Dikkat çekme', minutes: 4, note: 'Giriş sorusu veya görsel uyaran'},
  {id: 'st-3', title: 'Ön bilgileri yoklama', minutes: 5, note: 'Önceki dersten kısa hatırlatma'},
  {id: 'st-4', title: 'Konunun işlenmesi', minutes: 12, note: 'Temel kavramlar ve örnekler'},
  {id: 'st-5', title: 'Öğrenci etkinliği', minutes: 9, note: 'Uygulama veya grup çalışması'},
  {id: 'st-6', title: 'Ölçme ve değerlendirme', minutes: 5, note: 'Hızlı kontrol soruları'},
  {id: 'st-7', title: 'Dersin kapanışı', minutes: 2, note: 'Özet, ödev ve ders günlüğü'},
];
