import {db, nowIso, todayDateString, type Sinif360Database} from './database';
import type {
  AttendanceRecord,
  LessonSession,
  ParticipationRecord,
  Reminder,
  SchoolClass,
  SeatingPlan,
  SeatAssignment,
  Student,
  TeacherNote,
  TimetableSlot,
} from '../types/models';

const SAMPLE_STUDENTS_7A: Array<[string, string, string]> = [
  ['101', 'Ahmet', 'Yılmaz'],
  ['102', 'Ayşe', 'Kaya'],
  ['103', 'Mehmet', 'Demir'],
  ['104', 'Zeynep', 'Çelik'],
  ['105', 'Yusuf', 'Şahin'],
  ['106', 'Elif', 'Yıldız'],
  ['107', 'Mustafa', 'Öztürk'],
  ['108', 'Defne', 'Aydın'],
  ['109', 'Kerem', 'Özdemir'],
  ['110', 'Ecrin', 'Arslan'],
  ['111', 'Emir', 'Doğan'],
  ['112', 'Nehir', 'Kılıç'],
  ['113', 'Ömer', 'Aslan'],
  ['114', 'Azra', 'Çetin'],
  ['115', 'Berat', 'Kara'],
  ['116', 'İpek', 'Koç'],
  ['117', 'Ege', 'Kurt'],
  ['118', 'Miray', 'Özkan'],
  ['119', 'Çınar', 'Şimşek'],
  ['120', 'Beren', 'Polat'],
];

const SAMPLE_STUDENTS_8B: Array<[string, string, string]> = [
  ['201', 'Deniz', 'Acar'],
  ['202', 'Eylül', 'Aksoy'],
  ['203', 'Arda', 'Güneş'],
  ['204', 'Yağmur', 'Yalçın'],
  ['205', 'Kaan', 'Erdoğan'],
  ['206', 'Selin', 'Bozkurt'],
  ['207', 'Bora', 'Bulut'],
  ['208', 'Ceren', 'Keskin'],
  ['209', 'Mert', 'Ünal'],
  ['210', 'Duru', 'Turan'],
  ['211', 'Umut', 'Avcı'],
  ['212', 'Sude', 'Işık'],
];

/**
 * Loads clearly isolated sample data (isDemo: true) ONLY when explicitly requested by the teacher.
 * Never overwrites or mixes silently with real teacher records.
 */
export async function loadDemoData(targetDb: Sinif360Database = db): Promise<void> {
  const existingDemo = await targetDb.classes.filter((c) => c.isDemo === true).count();
  if (existingDemo > 0) return;

  const ts = nowIso();
  const today = todayDateString();
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = yesterdayDate.toISOString().slice(0, 10);

  const classes: SchoolClass[] = [
    {
      id: 'demo_cls_7a',
      academicYearId: 'ay_active',
      name: '7-A',
      gradeLevel: 7,
      section: 'A',
      subject: 'Fen Bilimleri',
      room: 'Kat 2 · Derslik 204',
      color: '#0F5C6E',
      isArchived: false,
      isDemo: true,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'demo_cls_8b',
      academicYearId: 'ay_active',
      name: '8-B',
      gradeLevel: 8,
      section: 'B',
      subject: 'Fen Bilimleri',
      room: 'Kat 2 · Fen Laboratuvarı',
      color: '#2563EB',
      isArchived: false,
      isDemo: true,
      createdAt: ts,
      updatedAt: ts,
    },
  ];

  const students: Student[] = [
    ...SAMPLE_STUDENTS_7A.map(([num, first, last], idx) => ({
      id: `demo_st_7a_${num}`,
      classId: 'demo_cls_7a',
      firstName: first,
      lastName: last,
      fullName: `${first} ${last}`,
      schoolNumber: num,
      answerCardNumber: idx + 1,
      supportNeedNote: idx === 2 ? 'Ön sırada oturması görme açısından tercih edilir.' : undefined,
      isDemo: true,
      createdAt: ts,
      updatedAt: ts,
    })),
    ...SAMPLE_STUDENTS_8B.map(([num, first, last], idx) => ({
      id: `demo_st_8b_${num}`,
      classId: 'demo_cls_8b',
      firstName: first,
      lastName: last,
      fullName: `${first} ${last}`,
      schoolNumber: num,
      answerCardNumber: idx + 1,
      isDemo: true,
      createdAt: ts,
      updatedAt: ts,
    })),
  ];

  // Build 4x6 seating plan for 7-A with locked seat for student 103
  const seats7A: SeatAssignment[] = [];
  let sIdx = 0;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 6; c++) {
      const student = students[sIdx] && students[sIdx].classId === 'demo_cls_7a' ? students[sIdx] : null;
      seats7A.push({
        row: r,
        col: c,
        studentId: student ? student.id : null,
        locked: student?.schoolNumber === '103',
      });
      sIdx++;
    }
  }

  const seatingPlan: SeatingPlan = {
    id: 'demo_seat_7a',
    classId: 'demo_cls_7a',
    name: 'Güz Dönemi Standart Düzen',
    rows: 4,
    cols: 6,
    deskGrouping: 'pairs',
    boardPosition: 'top',
    teacherDeskPosition: 'right',
    seats: seats7A,
    isActive: true,
    isDemo: true,
    createdAt: ts,
    updatedAt: ts,
  };

  // Timetable covering current weekday so Dashboard shows live schedule immediately
  const rawDay = new Date().getDay();
  const activeWeekday = (rawDay >= 1 && rawDay <= 5 ? rawDay : 1) as 1 | 2 | 3 | 4 | 5;
  const nextDay = ((activeWeekday % 5) + 1) as 1 | 2 | 3 | 4 | 5;

  const timetable: TimetableSlot[] = [
    {
      id: 'demo_tt_1',
      dayOfWeek: activeWeekday,
      lessonOrder: 1,
      startTime: '08:30',
      endTime: '09:10',
      classId: 'demo_cls_7a',
      subject: 'Fen Bilimleri',
      room: 'Derslik 204',
      isDemo: true,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'demo_tt_2',
      dayOfWeek: activeWeekday,
      lessonOrder: 2,
      startTime: '09:20',
      endTime: '10:00',
      classId: 'demo_cls_7a',
      subject: 'Fen Bilimleri',
      room: 'Derslik 204',
      isDemo: true,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'demo_tt_3',
      dayOfWeek: activeWeekday,
      lessonOrder: 4,
      startTime: '11:00',
      endTime: '11:40',
      classId: 'demo_cls_8b',
      subject: 'Fen Bilimleri',
      room: 'Fen Laboratuvarı',
      isDemo: true,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'demo_tt_4',
      dayOfWeek: nextDay,
      lessonOrder: 3,
      startTime: '10:10',
      endTime: '10:50',
      classId: 'demo_cls_8b',
      subject: 'Fen Bilimleri',
      room: 'Fen Laboratuvarı',
      isDemo: true,
      createdAt: ts,
      updatedAt: ts,
    },
  ];

  // Yesterday's "Nerede Kalmıştık?" lesson session
  const sessions: LessonSession[] = [
    {
      id: 'demo_sess_1',
      classId: 'demo_cls_7a',
      date: yesterday,
      lessonOrder: 2,
      durationMinutes: 40,
      topic: 'Kuvvet ve Enerji — Kütle ve Ağırlık İlişkisi',
      pageOrActivity: 'Ders Kitabı s. 74 · Dinamometre Deneyi Etkinliği 3',
      completedOutcomes: ['F.7.3.1.1 Kütle ve ağırlık kavramlarını karşılaştırır'],
      materialsUsed: ['Dinamometre seti', 'Kütle ağırlık karşılaştırma çalışma kağıdı'],
      assessmentsDone: '5 soruluk sözlü kavram kontrolü yapıldı',
      homeworkGiven: 'Çalışma kitabı s. 42-43 çözülecek',
      nextLessonReview: 'Ay ve Dünya yüzeyindeki ağırlık farkı tekrar vurgulanacak',
      teacherNotes: 'Grup etkinliğinde 3. masa deney verilerini tahtada başarıyla sundu.',
      status: 'completed',
      isDemo: true,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'demo_sess_2',
      classId: 'demo_cls_8b',
      date: yesterday,
      lessonOrder: 4,
      durationMinutes: 40,
      topic: 'DNA ve Genetik Kod — Kalıtım Çaprazlamaları',
      pageOrActivity: 'Ders Kitabı s. 58 · Fenotip ve Genotip Uygulaması',
      completedOutcomes: ['F.8.2.2.1 Kalıtım ile ilgili temel kavramları tanımlar'],
      materialsUsed: ['Çaprazlama şeması'],
      assessmentsDone: 'Tahtada 4 örnek çaprazlama',
      homeworkGiven: '6 adet çaprazlama problemi',
      nextLessonReview: 'Melez döl ve saf döl ayrımı kısaca hatırlatılacak',
      teacherNotes: 'Laboratuvar düzeninde ikili çalışma verimli geçti.',
      status: 'completed',
      isDemo: true,
      createdAt: ts,
      updatedAt: ts,
    },
  ];

  // Sample attendance for today (7-A: 18 present, 1 absent, 1 late)
  const attendance: AttendanceRecord[] = SAMPLE_STUDENTS_7A.map(([num], idx) => ({
    id: `demo_att_7a_${num}`,
    classId: 'demo_cls_7a',
    studentId: `demo_st_7a_${num}`,
    date: today,
    lessonOrder: 1,
    status: idx === 5 ? 'absent' : idx === 11 ? 'late' : 'present',
    isDemo: true,
    createdAt: ts,
    updatedAt: ts,
  }));

  // Sample participation records
  const participations: ParticipationRecord[] = [0, 1, 3, 4, 6, 8].map((idx) => ({
    id: `demo_part_${idx}`,
    classId: 'demo_cls_7a',
    studentId: `demo_st_7a_${SAMPLE_STUDENTS_7A[idx][0]}`,
    date: yesterday,
    type: 'turn',
    value: 1,
    isDemo: true,
    createdAt: ts,
    updatedAt: ts,
  }));

  // Sample reminders
  const nextWeek = new Date();
  nextWeek.setDate(nextWeek.getDate() + 4);
  const reminders: Reminder[] = [
    {
      id: 'demo_rem_1',
      classId: 'demo_cls_7a',
      title: '7-A Çalışma kitabı s. 42-43 ödev kontrolü',
      dueDate: today,
      type: 'homework_check',
      completed: false,
      isDemo: true,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'demo_rem_2',
      classId: 'demo_cls_8b',
      title: '8-B 1. Dönem 2. Ortak Yazılı Sınavı',
      dueDate: nextWeek.toISOString().slice(0, 10),
      type: 'exam',
      completed: false,
      isDemo: true,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'demo_rem_3',
      classId: 'demo_cls_7a',
      title: 'Dinamometrelerin laboratuvardan teslim alınması',
      dueDate: today,
      type: 'reminder',
      completed: false,
      isDemo: true,
      createdAt: ts,
      updatedAt: ts,
    },
  ];

  const teacherNotes: TeacherNote[] = [
    {
      id: 'demo_note_1',
      classId: 'demo_cls_7a',
      studentId: 'demo_st_7a_103',
      date: yesterday,
      category: 'support',
      content: 'Tahtadaki küçük yazıları okumakta zorlandığı için ön sırada sabit oturması uygun.',
      isDemo: true,
      createdAt: ts,
      updatedAt: ts,
    },
  ];

  await targetDb.transaction(
    'rw',
    [
      targetDb.classes,
      targetDb.students,
      targetDb.seatingPlans,
      targetDb.timetable,
      targetDb.lessonSessions,
      targetDb.attendanceRecords,
      targetDb.participationRecords,
      targetDb.reminders,
      targetDb.teacherNotes,
    ],
    async () => {
      await targetDb.classes.bulkPut(classes);
      await targetDb.students.bulkPut(students);
      await targetDb.seatingPlans.put(seatingPlan);
      await targetDb.timetable.bulkPut(timetable);
      await targetDb.lessonSessions.bulkPut(sessions);
      await targetDb.attendanceRecords.bulkPut(attendance);
      await targetDb.participationRecords.bulkPut(participations);
      await targetDb.reminders.bulkPut(reminders);
      await targetDb.teacherNotes.bulkPut(teacherNotes);
    }
  );
}
