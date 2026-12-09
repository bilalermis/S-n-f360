import React, {useMemo, useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {
  CheckCheck,
  Clock,
  Download,
  EyeOff,
  FileText,
  Info,
  RotateCcw,
} from 'lucide-react';
import {createId, db, nowIso, todayDateString} from '../../db/database';
import {
  ATTENDANCE_LABELS,
  type AttendanceRecord,
  type AttendanceStatus,
} from '../../types/models';
import {buildAttendanceExcelBuffer} from '../../services/excelService';
import {generateAttendancePdf} from '../../services/pdfService';
import {triggerDownloadBlob} from '../../services/backupService';
import {useAppStore} from '../../store/useAppStore';

const STATUS_ORDER: AttendanceStatus[] = ['present', 'absent', 'late', 'excused', 'unmarked'];

export const AttendanceView: React.FC = () => {
  const selectedClassId = useAppStore((s) => s.selectedClassId);
  const setSelectedClassId = useAppStore((s) => s.setSelectedClassId);
  const viewMode = useAppStore((s) => s.viewMode);
  const showToast = useAppStore((s) => s.showToast);

  const [date, setDate] = useState(todayDateString());
  const [lessonOrder, setLessonOrder] = useState(1);

  const classes = useLiveQuery(() => db.classes.filter((c) => !c.isArchived).toArray(), []) ?? [];
  const activeClassId =
    selectedClassId && classes.some((c) => c.id === selectedClassId)
      ? selectedClassId
      : classes[0]?.id ?? null;

  const activeClass = useMemo(
    () => classes.find((c) => c.id === activeClassId) ?? null,
    [classes, activeClassId]
  );

  const students = useLiveQuery(
    async () =>
      activeClassId
        ? db.students.where('classId').equals(activeClassId).toArray()
        : [],
    [activeClassId]
  ) ?? [];

  const sortedStudents = useMemo(
    () =>
      students
        .slice()
        .sort(
          (a, b) =>
            Number(a.schoolNumber) - Number(b.schoolNumber) ||
            a.fullName.localeCompare(b.fullName, 'tr-TR')
        ),
    [students]
  );

  const classAllRecords = useLiveQuery(
    async () =>
      activeClassId
        ? db.attendanceRecords.where('classId').equals(activeClassId).toArray()
        : [],
    [activeClassId]
  ) ?? [];

  const currentRecords = useMemo(
    () => classAllRecords.filter((r) => r.date === date && r.lessonOrder === lessonOrder),
    [classAllRecords, date, lessonOrder]
  );

  const recordByStudent = useMemo(
    () => new Map(currentRecords.map((r) => [r.studentId, r])),
    [currentRecords]
  );

  const historySessions = useMemo(() => {
    const map = new Map<string, {date: string; lessonOrder: number; present: number; absent: number; total: number}>();
    classAllRecords.forEach((rec) => {
      const key = `${rec.date}__${rec.lessonOrder}`;
      const cur = map.get(key) ?? {
        date: rec.date,
        lessonOrder: rec.lessonOrder,
        present: 0,
        absent: 0,
        total: 0,
      };
      if (rec.status === 'present') cur.present++;
      if (rec.status === 'absent') cur.absent++;
      if (rec.status !== 'unmarked') cur.total++;
      map.set(key, cur);
    });
    return Array.from(map.values()).sort(
      (a, b) => b.date.localeCompare(a.date) || b.lessonOrder - a.lessonOrder
    );
  }, [classAllRecords]);

  const counts = useMemo(() => {
    const c = {present: 0, absent: 0, late: 0, excused: 0, unmarked: 0};
    sortedStudents.forEach((st) => {
      const status = recordByStudent.get(st.id)?.status ?? 'unmarked';
      c[status]++;
    });
    return c;
  }, [sortedStudents, recordByStudent]);

  const setStudentStatus = async (studentId: string, status: AttendanceStatus) => {
    if (!activeClassId) return;
    const ts = nowIso();
    const existing = recordByStudent.get(studentId);
    if (existing) {
      await db.attendanceRecords.update(existing.id, {status, updatedAt: ts});
    } else {
      await db.attendanceRecords.add({
        id: createId('att'),
        classId: activeClassId,
        studentId,
        date,
        lessonOrder,
        status,
        createdAt: ts,
        updatedAt: ts,
      });
    }
  };

  const handleMarkAll = async (status: AttendanceStatus) => {
    if (!activeClassId || sortedStudents.length === 0) return;
    const ts = nowIso();
    await db.transaction('rw', db.attendanceRecords, async () => {
      for (const st of sortedStudents) {
        const existing = recordByStudent.get(st.id);
        if (existing) {
          await db.attendanceRecords.update(existing.id, {status, updatedAt: ts});
        } else {
          const rec: AttendanceRecord = {
            id: createId('att'),
            classId: activeClassId,
            studentId: st.id,
            date,
            lessonOrder,
            status,
            createdAt: ts,
            updatedAt: ts,
          };
          await db.attendanceRecords.add(rec);
        }
      }
    });
    showToast(
      status === 'present'
        ? 'Tüm öğrenciler Geldi olarak işaretlendi.'
        : 'Yoklama işaretleri sıfırlandı.',
      'success'
    );
  };

  const handleExportExcel = () => {
    if (!activeClass) return;
    const buf = buildAttendanceExcelBuffer(activeClass, sortedStudents, currentRecords, date, lessonOrder);
    triggerDownloadBlob(
      new Blob([buf.buffer as ArrayBuffer], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),
      `Sinif360_Yoklama_${activeClass.name}_${date}_D${lessonOrder}.xlsx`
    );
    showToast('Yoklama Excel raporu indirildi.', 'success');
  };

  const handleExportPdf = async () => {
    if (!activeClass) return;
    const doc = await generateAttendancePdf(activeClass, sortedStudents, currentRecords, date, lessonOrder);
    doc.save(`Sinif360_Yoklama_${activeClass.name}_${date}_D${lessonOrder}.pdf`);
    showToast('Türkçe karakter destekli PDF yoklama raporu indirildi.', 'success');
  };

  if (viewMode === 'classroom') {
    return (
      <div className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-12 text-center space-y-3">
        <EyeOff className="w-8 h-8 mx-auto text-slate-400" />
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
          Yoklama Kayıtları Sınıf Modunda Gizlidir
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Bireysel devamsızlık bilgileri etkileşimli tahtada görünmemesi için yalnızca Öğretmen Modunda açılır.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Akıllı Yoklama</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Birkaç dokunuşla yoklama alın, geçmiş kayıtları düzeltin ve Excel/PDF raporu oluşturun.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!activeClass || sortedStudents.length === 0}
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 min-h-[40px]"
          >
            <Download className="w-4 h-4" />
            <span>Excel Raporu</span>
          </button>
          <button
            type="button"
            disabled={!activeClass || sortedStudents.length === 0}
            onClick={() => void handleExportPdf()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5C6E] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0B4654] disabled:opacity-40 min-h-[40px]"
          >
            <FileText className="w-4 h-4" />
            <span>PDF Raporu</span>
          </button>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={activeClassId ?? ''}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2 text-sm font-medium min-h-[40px]"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{c.name} — {c.subject}</option>
            ))}
          </select>

          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2 text-sm font-mono min-h-[40px]"
          />

          <select
            value={lessonOrder}
            onChange={(e) => setLessonOrder(Number(e.target.value))}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2 text-sm min-h-[40px]"
          >
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <option key={n} value={n}>{n}. Ders</option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleMarkAll('present')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800 min-h-[40px]"
          >
            <CheckCheck className="w-4 h-4" />
            <span>Herkesi Geldi İşaretle</span>
          </button>
          <button
            type="button"
            onClick={() => void handleMarkAll('unmarked')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Temizle</span>
          </button>
        </div>
      </div>

      {/* Live Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          {label: 'Geldi', val: counts.present, cls: 'text-emerald-700 dark:text-emerald-400'},
          {label: 'Gelmedi', val: counts.absent, cls: 'text-red-700 dark:text-red-400'},
          {label: 'Geç geldi', val: counts.late, cls: 'text-amber-700 dark:text-amber-400'},
          {label: 'İzinli', val: counts.excused, cls: 'text-blue-700 dark:text-blue-400'},
          {label: 'İşaretlenmedi', val: counts.unmarked, cls: 'text-slate-600 dark:text-slate-400'},
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 px-4 py-3"
          >
            <div className={`text-2xl font-bold font-mono tabular-nums ${item.cls}`}>{item.val}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{item.label}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Student Attendance List */}
        <div className="xl:col-span-9 rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 overflow-hidden">
          {sortedStudents.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              Seçili sınıfta öğrenci bulunmuyor.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {sortedStudents.map((st) => {
                const status = recordByStudent.get(st.id)?.status ?? 'unmarked';
                return (
                  <div
                    key={st.id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-12 font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 shrink-0">
                        {st.schoolNumber}
                      </span>
                      <span className="font-medium text-sm text-slate-900 dark:text-slate-100 truncate">
                        {st.fullName}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {STATUS_ORDER.map((option) => {
                        const active = status === option;
                        const activeStyle =
                          option === 'present'
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : option === 'absent'
                            ? 'bg-red-700 text-white border-red-700'
                            : option === 'late'
                            ? 'bg-amber-600 text-white border-amber-600'
                            : option === 'excused'
                            ? 'bg-blue-700 text-white border-blue-700'
                            : 'bg-slate-700 text-white border-slate-700';
                        return (
                          <button
                            key={option}
                            type="button"
                            onClick={() => void setStudentStatus(st.id, option)}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors min-h-[38px] whitespace-nowrap ${
                              active
                                ? activeStyle
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            {ATTENDANCE_LABELS[option]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* History Sidebar */}
        <div className="xl:col-span-3 rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Clock className="w-4 h-4 text-[#0F5C6E] dark:text-[#22A6B8]" />
            <span>Geçmiş Yoklamalar</span>
          </div>
          {historySessions.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Henüz kayıtlı yoklama geçmişi bulunmuyor.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800 max-h-96 overflow-y-auto">
              {historySessions.map((h) => {
                const isSelected = h.date === date && h.lessonOrder === lessonOrder;
                return (
                  <li key={`${h.date}-${h.lessonOrder}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setDate(h.date);
                        setLessonOrder(h.lessonOrder);
                      }}
                      className={`w-full py-2.5 px-2 -mx-2 rounded-lg text-left transition-colors ${
                        isSelected
                          ? 'bg-[#0F5C6E]/10 text-[#0F5C6E] dark:text-[#22A6B8]'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="text-xs font-semibold font-mono tabular-nums">
                        {h.date} · {h.lessonOrder}. Ders
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                        Geldi: {h.present} · Gelmedi: {h.absent}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <p>
              Bu yoklama öğretmenin kişisel çalışma kaydıdır; e-Okul sistemine yetkisiz bağlantı veya veri gönderimi
              yapılmaz.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
