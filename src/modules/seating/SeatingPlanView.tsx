import React, {useMemo, useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {
  Check,
  EyeOff,
  Hand,
  HeartHandshake,
  Lock,
  MessageSquarePlus,
  Save,
  Shuffle,
  Unlock,
  User,
  X,
} from 'lucide-react';
import {createId, db, nowIso, todayDateString} from '../../db/database';
import {
  ATTENDANCE_LABELS,
  type AttendanceStatus,
  type SeatAssignment,
  type SeatingPlan,
  type Student,
} from '../../types/models';
import {useAppStore} from '../../store/useAppStore';

export const SeatingPlanView: React.FC = () => {
  const selectedClassId = useAppStore((s) => s.selectedClassId);
  const setSelectedClassId = useAppStore((s) => s.setSelectedClassId);
  const viewMode = useAppStore((s) => s.viewMode);
  const showToast = useAppStore((s) => s.showToast);

  const classes = useLiveQuery(() => db.classes.filter((c) => !c.isArchived).toArray(), []) ?? [];
  const activeClassId =
    selectedClassId && classes.some((c) => c.id === selectedClassId)
      ? selectedClassId
      : classes[0]?.id ?? null;

  const students = useLiveQuery(
    async () => (activeClassId ? db.students.where('classId').equals(activeClassId).toArray() : []),
    [activeClassId]
  ) ?? [];

  const plans = useLiveQuery(
    async () => (activeClassId ? db.seatingPlans.where('classId').equals(activeClassId).toArray() : []),
    [activeClassId]
  ) ?? [];

  const today = todayDateString();
  const todayAttendance = useLiveQuery(
    async () =>
      activeClassId
        ? db.attendanceRecords
            .where('classId')
            .equals(activeClassId)
            .filter((r) => r.date === today)
            .toArray()
        : [],
    [activeClassId, today]
  ) ?? [];

  const activePlan = useMemo(
    () => plans.find((p) => p.isActive) ?? plans[0] ?? null,
    [plans]
  );

  const studentMap = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const attendanceByStudent = useMemo(() => {
    const map = new Map<string, AttendanceStatus>();
    todayAttendance.forEach((r) => map.set(r.studentId, r.status));
    return map;
  }, [todayAttendance]);

  // Drag / Touch swap state
  const [dragSource, setDragSource] = useState<{type: 'seat'; row: number; col: number} | {type: 'unseated'; studentId: string} | null>(null);
  const [selectedStudentForMenu, setSelectedStudentForMenu] = useState<Student | null>(null);
  const [quickNoteText, setQuickNoteText] = useState('');
  const [quickSupportText, setQuickSupportText] = useState('');
  const [newPlanName, setNewPlanName] = useState('');
  const [showSaveAs, setShowSaveAs] = useState(false);

  const studentNotes = useLiveQuery(
    async () =>
      selectedStudentForMenu
        ? db.teacherNotes.where('studentId').equals(selectedStudentForMenu.id).reverse().toArray()
        : [],
    [selectedStudentForMenu?.id]
  ) ?? [];

  const studentParticipationCount = useLiveQuery(
    async () =>
      selectedStudentForMenu
        ? db.participationRecords.where('studentId').equals(selectedStudentForMenu.id).count()
        : 0,
    [selectedStudentForMenu?.id]
  ) ?? 0;

  const ensurePlan = async (rows = 4, cols = 6): Promise<SeatingPlan> => {
    if (activePlan) return activePlan;
    const ts = nowIso();
    const seats: SeatAssignment[] = [];
    let i = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        seats.push({
          row: r,
          col: c,
          studentId: students[i]?.id ?? null,
          locked: false,
        });
        i++;
      }
    }
    const plan: SeatingPlan = {
      id: createId('seat'),
      classId: activeClassId!,
      name: 'Standart Düzen',
      rows,
      cols,
      deskGrouping: 'pairs',
      boardPosition: 'top',
      teacherDeskPosition: 'right',
      seats,
      isActive: true,
      createdAt: ts,
      updatedAt: ts,
    };
    await db.seatingPlans.add(plan);
    return plan;
  };

  const updatePlan = async (patch: Partial<SeatingPlan>) => {
    const plan = await ensurePlan();
    await db.seatingPlans.update(plan.id, {...patch, updatedAt: nowIso()});
  };

  const handleResizeGrid = async (newRows: number, newCols: number) => {
    const plan = await ensurePlan();
    const existingMap = new Map(plan.seats.map((s) => [`${s.row}-${s.col}`, s]));
    const seats: SeatAssignment[] = [];
    for (let r = 0; r < newRows; r++) {
      for (let c = 0; c < newCols; c++) {
        const prev = existingMap.get(`${r}-${c}`);
        seats.push(prev ?? {row: r, col: c, studentId: null, locked: false});
      }
    }
    await updatePlan({rows: newRows, cols: newCols, seats});
  };

  const seatedStudentIds = useMemo(() => {
    const set = new Set<string>();
    activePlan?.seats.forEach((s) => {
      if (s.studentId) set.add(s.studentId);
    });
    return set;
  }, [activePlan]);

  const unseatedStudents = useMemo(
    () => students.filter((s) => !seatedStudentIds.has(s.id)),
    [students, seatedStudentIds]
  );

  const handleDropOnSeat = async (targetRow: number, targetCol: number) => {
    if (!dragSource || !activePlan) return;
    const seats = activePlan.seats.map((s) => ({...s}));
    const target = seats.find((s) => s.row === targetRow && s.col === targetCol);
    if (!target) return;

    if (dragSource.type === 'unseated') {
      target.studentId = dragSource.studentId;
    } else {
      const source = seats.find((s) => s.row === dragSource.row && s.col === dragSource.col);
      if (!source || (source.row === target.row && source.col === target.col)) {
        setDragSource(null);
        return;
      }
      const tempId = target.studentId;
      const tempLock = target.locked;
      target.studentId = source.studentId;
      target.locked = source.locked;
      source.studentId = tempId;
      source.locked = tempLock;
    }

    await updatePlan({seats});
    setDragSource(null);
  };

  const handleToggleLock = async (row: number, col: number) => {
    if (!activePlan) return;
    const seats = activePlan.seats.map((s) =>
      s.row === row && s.col === col ? {...s, locked: !s.locked} : s
    );
    await updatePlan({seats});
  };

  const handleRandomShuffle = async () => {
    const plan = await ensurePlan();
    const lockedIds = new Set(plan.seats.filter((s) => s.locked && s.studentId).map((s) => s.studentId!));
    const movableStudents = students.filter((s) => !lockedIds.has(s.id)).map((s) => s.id);

    // Fisher-Yates shuffle
    for (let i = movableStudents.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [movableStudents[i], movableStudents[j]] = [movableStudents[j], movableStudents[i]];
    }

    let cursor = 0;
    const nextSeats = plan.seats.map((seat) => {
      if (seat.locked && seat.studentId) return seat;
      const nextId = movableStudents[cursor] ?? null;
      cursor++;
      return {...seat, studentId: nextId};
    });

    await updatePlan({seats: nextSeats});
    showToast('Sabit oturma yerleri korunarak rastgele yerleşim yapıldı.', 'success');
  };

  const handleSaveSnapshot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlan || !newPlanName.trim()) return;
    const ts = nowIso();
    // Mark others inactive
    for (const p of plans) {
      await db.seatingPlans.update(p.id, {isActive: false});
    }
    await db.seatingPlans.add({
      ...activePlan,
      id: createId('seat'),
      name: newPlanName.trim(),
      isActive: true,
      createdAt: ts,
      updatedAt: ts,
    });
    setNewPlanName('');
    setShowSaveAs(false);
    showToast('Yeni oturma düzeni kaydedildi.', 'success');
  };

  const handleSwitchPlan = async (planId: string) => {
    for (const p of plans) {
      await db.seatingPlans.update(p.id, {isActive: p.id === planId});
    }
  };

  // Quick Action Menu Handlers
  const handleQuickAttendance = async (student: Student, status: AttendanceStatus) => {
    const ts = nowIso();
    const existing = todayAttendance.find((r) => r.studentId === student.id && r.lessonOrder === 1);
    if (existing) {
      await db.attendanceRecords.update(existing.id, {status, updatedAt: ts});
    } else {
      await db.attendanceRecords.add({
        id: createId('att'),
        classId: student.classId,
        studentId: student.id,
        date: today,
        lessonOrder: 1,
        status,
        createdAt: ts,
        updatedAt: ts,
      });
    }
    showToast(`${student.fullName}: ${ATTENDANCE_LABELS[status]}`, 'success');
  };

  const handleQuickParticipation = async (student: Student, type: 'turn' | 'active' | 'homework_check', label: string) => {
    const ts = nowIso();
    await db.participationRecords.add({
      id: createId('part'),
      classId: student.classId,
      studentId: student.id,
      date: today,
      type,
      value: 1,
      createdAt: ts,
      updatedAt: ts,
    });
    showToast(`${student.fullName} için ${label} kaydedildi.`, 'success');
  };

  const handleSaveQuickNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentForMenu || !quickNoteText.trim()) return;
    const ts = nowIso();
    await db.teacherNotes.add({
      id: createId('note'),
      classId: selectedStudentForMenu.classId,
      studentId: selectedStudentForMenu.id,
      date: today,
      category: 'observation',
      content: quickNoteText.trim(),
      createdAt: ts,
      updatedAt: ts,
    });
    setQuickNoteText('');
    showToast('Öğretmen gözlem notu eklendi.', 'success');
  };

  const handleSaveSupportNeed = async () => {
    if (!selectedStudentForMenu) return;
    await db.students.update(selectedStudentForMenu.id, {
      supportNeedNote: quickSupportText.trim() || undefined,
      updatedAt: nowIso(),
    });
    setSelectedStudentForMenu({...selectedStudentForMenu, supportNeedNote: quickSupportText.trim() || undefined});
    showToast('Öğrenme desteği notu güncellendi.', 'success');
  };

  const rows = activePlan?.rows ?? 4;
  const cols = activePlan?.cols ?? 6;
  const boardPos = activePlan?.boardPosition ?? 'top';
  const deskPos = activePlan?.teacherDeskPosition ?? 'right';
  const grouping = activePlan?.deskGrouping ?? 'pairs';

  const seatLookup = useMemo(() => {
    const m = new Map<string, SeatAssignment>();
    activePlan?.seats.forEach((s) => m.set(`${s.row}-${s.col}`, s));
    return m;
  }, [activePlan]);

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Etkileşimli Oturma Planı</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Öğrencileri sürükleyip bırakarak yerleştirin. Öğrenci kartına dokunarak hızlı yoklama, söz hakkı ve not
            ekleyin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={activeClassId ?? ''}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131C28] px-3.5 py-2 text-sm font-medium min-h-[40px]"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{c.name} — {c.subject}</option>
            ))}
          </select>

          {plans.length > 0 && (
            <select
              value={activePlan?.id ?? ''}
              onChange={(e) => void handleSwitchPlan(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131C28] px-3 py-2 text-sm min-h-[40px]"
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          )}

          <button
            type="button"
            disabled={!activeClassId}
            onClick={() => void handleRandomShuffle()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
          >
            <Shuffle className="w-4 h-4" />
            <span>Rastgele Yer Değiştir</span>
          </button>

          <button
            type="button"
            disabled={!activeClassId}
            onClick={() => setShowSaveAs((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5C6E] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#0B4654] min-h-[40px]"
          >
            <Save className="w-4 h-4" />
            <span>Düzeni Kaydet</span>
          </button>
        </div>
      </div>

      {showSaveAs && (
        <form
          onSubmit={handleSaveSnapshot}
          className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center gap-3"
        >
          <input
            type="text"
            required
            value={newPlanName}
            onChange={(e) => setNewPlanName(e.target.value)}
            placeholder="Düzen adı (Örn: Sınav Oturma Planı, Grup Çalışması Düzeni)"
            className="flex-1 min-w-[240px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3.5 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-lg bg-[#0F5C6E] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B4654]"
          >
            Yeni Plan Olarak Sakla
          </button>
        </form>
      )}

      {!activeClassId ? (
        <div className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-10 text-center text-sm text-slate-500">
          Oturma planı oluşturmak için önce bir sınıf oluşturun.
        </div>
      ) : (
        <>
          {/* Layout Settings Toolbar */}
          <div className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 px-5 py-3.5 flex flex-wrap items-center gap-5 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-slate-500 dark:text-slate-400">Sıra (Satır):</span>
              <input
                type="number"
                min={2}
                max={7}
                value={rows}
                onChange={(e) => void handleResizeGrid(Number(e.target.value), cols)}
                className="w-16 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-2 py-1 font-mono text-center"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-500 dark:text-slate-400">Sütun:</span>
              <input
                type="number"
                min={2}
                max={8}
                value={cols}
                onChange={(e) => void handleResizeGrid(rows, Number(e.target.value))}
                className="w-16 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-2 py-1 font-mono text-center"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-500 dark:text-slate-400">Düzen:</span>
              <select
                value={grouping}
                onChange={(e) => void updatePlan({deskGrouping: e.target.value as SeatingPlan['deskGrouping']})}
                className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-2.5 py-1"
              >
                <option value="pairs">İkili Sıralar</option>
                <option value="singles">Tekli Sıralar</option>
                <option value="u_shape">U Düzeni</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-500 dark:text-slate-400">Tahta:</span>
              <select
                value={boardPos}
                onChange={(e) => void updatePlan({boardPosition: e.target.value as 'top' | 'bottom'})}
                className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-2.5 py-1"
              >
                <option value="top">Üstte (Ön)</option>
                <option value="bottom">Altta (Öğretmen Bakışı)</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-500 dark:text-slate-400">Öğretmen Masası:</span>
              <select
                value={deskPos}
                onChange={(e) => void updatePlan({teacherDeskPosition: e.target.value as 'left' | 'center' | 'right'})}
                className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-2.5 py-1"
              >
                <option value="left">Sol</option>
                <option value="center">Orta</option>
                <option value="right">Sağ</option>
              </select>
            </div>
            {!activePlan && (
              <button
                type="button"
                onClick={() => void ensurePlan()}
                className="ml-auto rounded-lg bg-[#0F5C6E] px-3 py-1.5 text-white font-medium"
              >
                Öğrencileri Otomatik Yerleştir
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Classroom Canvas */}
            <div className="xl:col-span-9 rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-6 space-y-5">
              {/* Board & Teacher Desk (Top) */}
              {boardPos === 'top' && (
                <div className="space-y-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="mx-auto max-w-md rounded-lg bg-[#0F5C6E] text-white text-center py-2 text-xs font-semibold tracking-wide">
                    ETKİLEŞİMLİ TAHTA
                  </div>
                  <div
                    className={`flex ${
                      deskPos === 'left'
                        ? 'justify-start'
                        : deskPos === 'center'
                        ? 'justify-center'
                        : 'justify-end'
                    }`}
                  >
                    <div className="rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-4 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                      Öğretmen Masası
                    </div>
                  </div>
                </div>
              )}

              {/* Desks Grid */}
              <div className="space-y-3 overflow-x-auto pb-2">
                {Array.from({length: rows}).map((_, r) => (
                  <div key={r} className="flex items-stretch justify-center gap-2 min-w-fit">
                    {Array.from({length: cols}).map((__, c) => {
                      const seat = seatLookup.get(`${r}-${c}`);
                      const student = seat?.studentId ? studentMap.get(seat.studentId) : undefined;
                      const att = student ? attendanceByStudent.get(student.id) : undefined;
                      const isAisleAfter = grouping === 'pairs' && c % 2 === 1 && c < cols - 1;
                      const isDragSelected =
                        dragSource?.type === 'seat' && dragSource.row === r && dragSource.col === c;

                      return (
                        <div
                          key={`${r}-${c}`}
                          draggable={Boolean(student)}
                          onDragStart={() => student && setDragSource({type: 'seat', row: r, col: c})}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => void handleDropOnSeat(r, c)}
                          className={`relative w-32 sm:w-36 min-h-[82px] rounded-lg border p-2.5 flex flex-col justify-between transition-colors ${
                            isAisleAfter ? 'mr-4' : ''
                          } ${
                            isDragSelected
                              ? 'border-[#0F5C6E] ring-2 ring-[#0F5C6E]/30'
                              : student
                              ? 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#0F1722] hover:border-[#0F5C6E]'
                              : 'border-dashed border-slate-300 dark:border-slate-700 bg-transparent'
                          }`}
                        >
                          {student ? (
                            <>
                              <div className="flex items-start justify-between gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (dragSource) {
                                      void handleDropOnSeat(r, c);
                                    } else {
                                      setSelectedStudentForMenu(student);
                                      setQuickSupportText(student.supportNeedNote ?? '');
                                    }
                                  }}
                                  className="text-left flex-1 min-w-0"
                                >
                                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2">
                                    {student.fullName}
                                  </div>
                                  <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                                    No: {student.schoolNumber}
                                  </div>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleToggleLock(r, c)}
                                  title={seat?.locked ? 'Sabit oturma kilidini kaldır' : 'Sabit oturma yeri olarak kilitle'}
                                  className={`p-1 rounded ${
                                    seat?.locked
                                      ? 'text-[#0F5C6E] dark:text-[#22A6B8]'
                                      : 'text-slate-300 dark:text-slate-600 hover:text-slate-500'
                                  }`}
                                >
                                  {seat?.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                                </button>
                              </div>

                              {viewMode === 'teacher' && (
                                <div className="flex items-center justify-between pt-1.5 text-[11px]">
                                  <span
                                    className={
                                      att === 'absent'
                                        ? 'font-medium text-red-600 dark:text-red-400'
                                        : att === 'late'
                                        ? 'font-medium text-amber-700 dark:text-amber-400'
                                        : att === 'present'
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : 'text-slate-400'
                                    }
                                  >
                                    {att ? ATTENDANCE_LABELS[att] : 'İşaretlenmedi'}
                                  </span>
                                  {student.supportNeedNote && (
                                    <span className="text-[#0F5C6E] dark:text-[#22A6B8]" title={student.supportNeedNote}>
                                      Destek
                                    </span>
                                  )}
                                </div>
                              )}
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => dragSource && void handleDropOnSeat(r, c)}
                              className="w-full h-full flex items-center justify-center text-xs text-slate-400 dark:text-slate-600"
                            >
                              {dragSource ? 'Buraya bırak' : 'Boş sıra'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>

              {/* Board (Bottom) */}
              {boardPos === 'bottom' && (
                <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <div
                    className={`flex ${
                      deskPos === 'left'
                        ? 'justify-start'
                        : deskPos === 'center'
                        ? 'justify-center'
                        : 'justify-end'
                    }`}
                  >
                    <div className="rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-4 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                      Öğretmen Masası
                    </div>
                  </div>
                  <div className="mx-auto max-w-md rounded-lg bg-[#0F5C6E] text-white text-center py-2 text-xs font-semibold tracking-wide">
                    ETKİLEŞİMLİ TAHTA
                  </div>
                </div>
              )}
            </div>

            {/* Unseated Students Tray */}
            <div className="xl:col-span-3 rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Yerleştirilmemiş ({unseatedStudents.length})
                </h2>
                {dragSource && (
                  <button
                    type="button"
                    onClick={() => setDragSource(null)}
                    className="text-xs text-slate-500 hover:underline"
                  >
                    Seçimi İptal Et
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sürükleyerek veya dokunup boş sıraya tıklayarak yerleştirin.
              </p>
              {unseatedStudents.length === 0 ? (
                <p className="text-xs text-emerald-700 dark:text-emerald-400 py-3">
                  Tüm öğrenciler sıralara yerleştirildi.
                </p>
              ) : (
                <div className="space-y-2 max-h-[420px] overflow-y-auto">
                  {unseatedStudents.map((st) => {
                    const isPicked = dragSource?.type === 'unseated' && dragSource.studentId === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        draggable
                        onDragStart={() => setDragSource({type: 'unseated', studentId: st.id})}
                        onClick={() =>
                          setDragSource(isPicked ? null : {type: 'unseated', studentId: st.id})
                        }
                        className={`w-full text-left rounded-lg border px-3 py-2 text-xs transition-colors ${
                          isPicked
                            ? 'border-[#0F5C6E] bg-[#0F5C6E]/10 text-[#0F5C6E] dark:text-[#22A6B8]'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="font-medium text-slate-900 dark:text-slate-100">{st.fullName}</div>
                        <div className="font-mono text-slate-500">No: {st.schoolNumber}</div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Quick Student Action Modal */}
      {selectedStudentForMenu && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#0F5C6E]/10 dark:bg-[#22A6B8]/15 flex items-center justify-center text-[#0F5C6E] dark:text-[#22A6B8]">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {selectedStudentForMenu.fullName}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    Okul No: {selectedStudentForMenu.schoolNumber} · Cevap Kartı #{selectedStudentForMenu.answerCardNumber}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudentForMenu(null)}
                className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {viewMode === 'classroom' ? (
              <div className="py-6 text-center text-sm text-slate-500 space-y-2">
                <EyeOff className="w-6 h-6 mx-auto text-slate-400" />
                <p>Öğrenci yoklama, not ve destek kayıtları Sınıf Modunda gizlenir.</p>
              </div>
            ) : (
              <>
                {/* 1. Attendance */}
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                    Bugünkü Yoklama Kaydı
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(['present', 'absent', 'late', 'excused'] as AttendanceStatus[]).map((st) => {
                      const current = attendanceByStudent.get(selectedStudentForMenu.id) === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => void handleQuickAttendance(selectedStudentForMenu, st)}
                          className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors min-h-[40px] ${
                            current
                              ? 'bg-[#0F5C6E] text-white border-[#0F5C6E]'
                              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {ATTENDANCE_LABELS[st]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Quick Participation & Homework */}
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                    Hızlı Sınıf İçi Kayıt (Toplam katılım: {studentParticipationCount})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => void handleQuickParticipation(selectedStudentForMenu, 'turn', 'söz hakkı')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2.5 text-xs font-medium hover:border-[#0F5C6E]"
                    >
                      <Hand className="w-4 h-4 text-[#0F5C6E]" /> Söz Hakkı
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleQuickParticipation(selectedStudentForMenu, 'active', 'derse katılım')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2.5 text-xs font-medium hover:border-[#0F5C6E]"
                    >
                      <Check className="w-4 h-4 text-emerald-600" /> Derse Katılım
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleQuickParticipation(selectedStudentForMenu, 'homework_check', 'ödev kontrolü')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2.5 text-xs font-medium hover:border-[#0F5C6E]"
                    >
                      <Check className="w-4 h-4 text-blue-600" /> Ödev Tamam
                    </button>
                  </div>
                </div>

                {/* 3. Learning Support Note */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <HeartHandshake className="w-3.5 h-3.5" />
                    <span>Öğrenme Desteği / Sabit Oturma İhtiyacı</span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={quickSupportText}
                      onChange={(e) => setQuickSupportText(e.target.value)}
                      placeholder="Örn: Ön sırada oturmalı, ek süre verilmeli..."
                      className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveSupportNeed()}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Kaydet
                    </button>
                  </div>
                </div>

                {/* 4. Private Teacher Note */}
                <form onSubmit={handleSaveQuickNote} className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    <span>Öğretmen Gözlem Notu (Özel)</span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={quickNoteText}
                      onChange={(e) => setQuickNoteText(e.target.value)}
                      placeholder="Gözlem notu ekleyin..."
                      className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-[#0F5C6E] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0B4654]"
                    >
                      Ekle
                    </button>
                  </div>

                  {studentNotes.length > 0 && (
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800 pt-2">
                      {studentNotes.slice(0, 4).map((n) => (
                        <li key={n.id} className="py-1.5 text-xs text-slate-600 dark:text-slate-300">
                          <span className="font-mono text-slate-400 mr-2">{n.date}</span>
                          {n.content}
                        </li>
                      ))}
                    </ul>
                  )}
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
