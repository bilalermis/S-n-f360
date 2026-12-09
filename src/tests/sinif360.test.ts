import 'fake-indexeddb/auto';
import {describe, expect, it} from 'vitest';
import * as XLSX from 'xlsx';
import {
  clearDemoData,
  createId,
  nowIso,
  Sinif360Database,
  todayDateString,
} from '../db/database';
import {loadDemoData} from '../db/demoSeed';
import {
  buildAttendanceExcelBuffer,
  guessColumnMapping,
  parseWorkbookBuffer,
  validateStudentImportRows,
} from '../services/excelService';
import {pickFairStudent} from '../services/pickerEngine';
import {generateStudentGroups} from '../services/groupEngine';
import {
  decryptBackupEnvelope,
  exportEncryptedBackup,
  restoreDatabasePayload,
} from '../services/backupService';
import {evaluateSoundLevel} from '../modules/sound/soundEngine';
import {computeCurrentRemainingMs, useAppStore} from '../store/useAppStore';
import type {AttendanceRecord, SchoolClass, Student} from '../types/models';

function createTestStudent(index: number, classId = 'cls_test'): Student {
  const ts = nowIso();
  return {
    id: `st_${index}`,
    classId,
    schoolNumber: String(100 + index),
    firstName: `Öğrenci${index}`,
    lastName: `Şahin${index}`,
    fullName: `Öğrenci${index} Şahin${index}`,
    answerCardNumber: index,
    createdAt: ts,
    updatedAt: ts,
  };
}

describe('Sınıf360 Aşama 1 Kabul Testleri', () => {
  it('1. 40 kişilik Türkçe karakterli öğrenci listesini Excel (.xlsx) üzerinden hatasız içe aktarır', () => {
    const header = ['Okul No', 'Adı', 'Soyadı'];
    const turkishRows = Array.from({length: 40}, (_, i) => [
      String(1001 + i),
      `Çağrı${i + 1}`,
      `Şimşeköztürk${i + 1}`,
    ]);
    const ws = XLSX.utils.aoa_to_sheet([header, ...turkishRows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '7-A');
    const out = XLSX.write(wb, {type: 'array', bookType: 'xlsx'}) as ArrayBuffer;

    const parsed = parseWorkbookBuffer(out);
    expect(parsed.headers).toEqual(header);
    expect(parsed.rows).toHaveLength(40);

    const mapping = guessColumnMapping(parsed.headers);
    const validated = validateStudentImportRows(parsed.rows, mapping, []);
    const validCount = validated.filter((r) => r.status === 'valid').length;
    expect(validCount).toBe(40);
    expect(validated[0].fullName).toBe('Çağrı1 Şimşeköztürk1');
  });

  it('2. Aynı öğrencinin hem mevcut sınıfta hem Excel içinde iki kez eklenmesini engeller', () => {
    const existing: Student[] = [
      {
        ...createTestStudent(1),
        schoolNumber: '101',
        firstName: 'İpek',
        lastName: 'Güneş',
        fullName: 'İpek Güneş',
      },
    ];

    const rows = [
      {'Okul No': '101', Adı: 'Farklı', Soyadı: 'Kişi'}, // existing school number duplicate
      {'Okul No': '102', Adı: 'İpek', Soyadı: 'Güneş'}, // existing name duplicate
      {'Okul No': '103', Adı: 'Ömer', Soyadı: 'Çelik'}, // valid
      {'Okul No': '103', Adı: 'Ömer', Soyadı: 'Çelik'}, // duplicate in file
      {'Okul No': '', Adı: 'Numarasız', Soyadı: 'Öğrenci'}, // error
    ];

    const validated = validateStudentImportRows(
      rows,
      {schoolNumber: 'Okul No', firstName: 'Adı', lastName: 'Soyadı'},
      existing
    );

    expect(validated[0].status).toBe('duplicate_existing');
    expect(validated[1].status).toBe('duplicate_existing');
    expect(validated[2].status).toBe('valid');
    expect(validated[3].status).toBe('duplicate_in_file');
    expect(validated[4].status).toBe('error');
  });

  it('3. Yoklama kayıtları veri tabanı kapatılıp yeniden açıldığında korunur', async () => {
    const dbName = `Sinif360_Test_Persist_${Date.now()}`;
    const db1 = new Sinif360Database(dbName);
    const ts = nowIso();
    const record: AttendanceRecord = {
      id: createId('att'),
      classId: 'cls_7a',
      studentId: 'st_1',
      date: todayDateString(),
      lessonOrder: 2,
      status: 'absent',
      note: 'Raporlu',
      createdAt: ts,
      updatedAt: ts,
    };

    await db1.attendanceRecords.add(record);
    db1.close();

    const db2 = new Sinif360Database(dbName);
    const loaded = await db2.attendanceRecords.get(record.id);
    expect(loaded).toBeDefined();
    expect(loaded?.status).toBe('absent');
    expect(loaded?.note).toBe('Raporlu');
    db2.close();
  });

  it('4. Devamsız öğrenciler rastgele seçimde otomatik hariç tutulur', () => {
    const students = [createTestStudent(1), createTestStudent(2), createTestStudent(3)];
    const todayAttendance: AttendanceRecord[] = [
      {
        id: 'a1',
        classId: 'cls_test',
        studentId: 'st_1',
        date: todayDateString(),
        lessonOrder: 1,
        status: 'absent',
        createdAt: nowIso(),
        updatedAt: nowIso(),
      },
      {
        id: 'a2',
        classId: 'cls_test',
        studentId: 'st_2',
        date: todayDateString(),
        lessonOrder: 1,
        status: 'excused',
        createdAt: nowIso(),
        updatedAt: nowIso(),
      },
    ];

    for (let i = 0; i < 20; i++) {
      const res = pickFairStudent({
        students,
        method: 'pure_random',
        excludeAbsent: true,
        todayAttendance,
        participationHistory: [],
        alreadyPickedInCycle: [],
      });
      expect(res.selected?.id).toBe('st_3');
      expect(res.excludedAbsentCount).toBe(2);
    }
  });

  it('5. Tekrarsız öğrenci seçimi tüm sınıf tamamlanana kadar aynı öğrenciyi tekrar seçmez', () => {
    const students = Array.from({length: 6}, (_, i) => createTestStudent(i + 1));
    let pickedIds: string[] = [];
    const seen = new Set<string>();

    for (let turn = 0; turn < 6; turn++) {
      const res = pickFairStudent({
        students,
        method: 'no_repeat',
        excludeAbsent: false,
        todayAttendance: [],
        participationHistory: [],
        alreadyPickedInCycle: pickedIds,
      });
      expect(res.selected).not.toBeNull();
      expect(seen.has(res.selected!.id)).toBe(false);
      seen.add(res.selected!.id);
      pickedIds = res.nextCyclePickedIds;
    }

    expect(seen.size).toBe(6);

    // 7th pick triggers a clean cycle reset
    const nextCycle = pickFairStudent({
      students,
      method: 'no_repeat',
      excludeAbsent: false,
      todayAttendance: [],
      participationHistory: [],
      alreadyPickedInCycle: pickedIds,
    });
    expect(nextCycle.cycleReset).toBe(true);
    expect(nextCycle.nextCyclePickedIds).toHaveLength(1);
  });

  it('6. Ders zamanlayıcısı sayfa/rota değişiminde bozulmaz ve duvar saatine göre doğru ilerler', () => {
    const store = useAppStore.getState();
    store.resetTimer();

    const t0 = 1_700_000_000_000;
    store.startTimer(t0);
    // Navigate across different screens while timer runs
    store.setRoute('attendance');
    store.setRoute('seating');
    store.setRoute('dashboard');

    const currentTimer = useAppStore.getState().timer;
    expect(currentTimer.isRunning).toBe(true);
    // Default stage 0 is 3 minutes (180_000 ms). After 45 seconds:
    const leftAt45s = computeCurrentRemainingMs(currentTimer, t0 + 45_000);
    expect(leftAt45s).toBe(135_000);

    // After 181 seconds, tick advances to stage 1
    const tickRes = useAppStore.getState().tickTimer(t0 + 181_000);
    expect(tickRes.stageCompleted).toBe(true);
    expect(useAppStore.getState().timer.activeStageIndex).toBe(1);
    useAppStore.getState().pauseTimer(t0 + 181_000);
  });

  it('7. AES-GCM şifreli yedekleme ve geri yükleme verileri eksiksiz korur, yanlış parolayı reddeder', async () => {
    const dbSrc = new Sinif360Database(`Sinif360_EncSrc_${Date.now()}`);
    const dbDst = new Sinif360Database(`Sinif360_EncDst_${Date.now()}`);
    const ts = nowIso();

    const realClass: SchoolClass = {
      id: 'cls_real_1',
      academicYearId: 'ay_active',
      name: '6-C',
      gradeLevel: 6,
      section: 'C',
      subject: 'Türkçe',
      color: '#0F5C6E',
      isArchived: false,
      createdAt: ts,
      updatedAt: ts,
    };
    await dbSrc.classes.add(realClass);
    await dbSrc.students.add(createTestStudent(1, realClass.id));

    const envelope = await exportEncryptedBackup('GucluParola123', false, dbSrc);
    expect(envelope.encrypted).toBe(true);
    expect(envelope.algorithm).toBe('AES-GCM');

    // Wrong password must throw
    await expect(decryptBackupEnvelope(envelope, 'YanlisParola')).rejects.toThrow();

    // Right password restores cleanly
    const decrypted = await decryptBackupEnvelope(envelope, 'GucluParola123');
    const summary = await restoreDatabasePayload(decrypted, 'replace', dbDst);
    expect(summary.restoredRecords).toBeGreaterThanOrEqual(2);

    const restoredClass = await dbDst.classes.get('cls_real_1');
    expect(restoredClass?.name).toBe('6-C');
    expect(restoredClass?.subject).toBe('Türkçe');

    dbSrc.close();
    dbDst.close();
  });

  it('8. Örnek veriler gerçek verilerden ayrı tutulur ve yalnızca örnek veriler temizlenebilir', async () => {
    const testDb = new Sinif360Database(`Sinif360_DemoIso_${Date.now()}`);
    await loadDemoData(testDb);
    const ts = nowIso();
    await testDb.classes.add({
      id: 'cls_teacher_own',
      academicYearId: 'ay_active',
      name: '10-A',
      gradeLevel: 10,
      section: 'A',
      subject: 'Fizik',
      color: '#2563EB',
      isArchived: false,
      createdAt: ts,
      updatedAt: ts,
    });

    await clearDemoData(testDb);
    const remaining = await testDb.classes.toArray();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe('cls_teacher_own');
    testDb.close();
  });

  it('9. Ses göstergesi anlık yükselmede değil, yalnızca belirlenen süre boyunca eşik aşılırsa uyarı verir', () => {
    // Brief spike at t=1000ms (sustained threshold = 3000ms) -> no gentleAlert yet
    const s1 = evaluateSoundLevel({
      relativeLevel: 80,
      warningThreshold: 50,
      alertThreshold: 70,
      sustainedDurationMs: 3000,
      previousExceedingSinceMs: null,
      nowMs: 1000,
    });
    expect(s1.zone).toBe('red');
    expect(s1.gentleAlertActive).toBe(false);

    // Still high at t=4200ms -> gentleAlert triggers
    const s2 = evaluateSoundLevel({
      relativeLevel: 78,
      warningThreshold: 50,
      alertThreshold: 70,
      sustainedDurationMs: 3000,
      previousExceedingSinceMs: s1.exceedingSinceMs,
      nowMs: 4200,
    });
    expect(s2.gentleAlertActive).toBe(true);
  });

  it('10. Grup oluşturucu ve Türkçe karakterli Excel yoklama çıktısı doğru çalışır', () => {
    const students = Array.from({length: 12}, (_, i) => createTestStudent(i + 1));
    const groups = generateStudentGroups({
      students,
      method: 'random',
      mode: 'by_group_count',
      countOrSize: 4,
    });
    expect(groups).toHaveLength(4);
    expect(groups.reduce((acc, g) => acc + g.studentIds.length, 0)).toBe(12);

    const cls: SchoolClass = {
      id: 'cls_test',
      academicYearId: 'ay_active',
      name: '7-A',
      gradeLevel: 7,
      section: 'A',
      subject: 'Fen Bilimleri',
      color: '#0F5C6E',
      isArchived: false,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    const excelBuf = buildAttendanceExcelBuffer(cls, students.slice(0, 3), [], '2026-12-08', 1);
    expect(excelBuf.byteLength).toBeGreaterThan(1000);
  });
});
