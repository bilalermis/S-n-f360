import React, {useMemo, useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {Minus, Plus, Shuffle, Users} from 'lucide-react';
import {db} from '../../db/database';
import {generateStudentGroups} from '../../services/groupEngine';
import type {GroupMethod, StudentGroup} from '../../types/models';
import {useAppStore} from '../../store/useAppStore';

const PAIR_HISTORY_KEY = 'sinif360_group_pair_history_v1';

function loadPairHistory(classId: string): Array<[string, string]> {
  try {
    const raw = localStorage.getItem(`${PAIR_HISTORY_KEY}:${classId}`);
    return raw ? (JSON.parse(raw) as Array<[string, string]>) : [];
  } catch {
    return [];
  }
}

function savePairHistory(classId: string, groups: StudentGroup[]): void {
  try {
    const prev = loadPairHistory(classId);
    const next = [...prev];
    for (const g of groups) {
      for (let i = 0; i < g.studentIds.length; i++) {
        for (let j = i + 1; j < g.studentIds.length; j++) {
          next.push([g.studentIds[i], g.studentIds[j]]);
        }
      }
    }
    localStorage.setItem(`${PAIR_HISTORY_KEY}:${classId}`, JSON.stringify(next.slice(-400)));
  } catch {
    // Ignore storage quota errors
  }
}

export const GroupMakerView: React.FC = () => {
  const selectedClassId = useAppStore((s) => s.selectedClassId);
  const setSelectedClassId = useAppStore((s) => s.setSelectedClassId);
  const showToast = useAppStore((s) => s.showToast);

  const [mode, setMode] = useState<'by_group_count' | 'by_group_size'>('by_group_count');
  const [countOrSize, setCountOrSize] = useState(4);
  const [method, setMethod] = useState<GroupMethod>('random');
  const [groups, setGroups] = useState<StudentGroup[]>([]);
  const [draggedStudent, setDraggedStudent] = useState<{studentId: string; fromGroupId: string} | null>(null);

  const classes = useLiveQuery(() => db.classes.filter((c) => !c.isArchived).toArray(), []) ?? [];
  const activeClassId =
    selectedClassId && classes.some((c) => c.id === selectedClassId)
      ? selectedClassId
      : classes[0]?.id ?? null;

  const students = useLiveQuery(
    async () =>
      activeClassId
        ? db.students.where('classId').equals(activeClassId).toArray()
        : [],
    [activeClassId]
  ) ?? [];

  const activeSeatingPlan = useLiveQuery(
    async () =>
      activeClassId
        ? db.seatingPlans
            .where('classId')
            .equals(activeClassId)
            .filter((p) => p.isActive)
            .first()
        : undefined,
    [activeClassId]
  );

  const studentMap = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);

  const handleGenerate = () => {
    if (!activeClassId || students.length === 0) {
      showToast('Grup oluşturmak için sınıfta öğrenci bulunmalıdır.', 'warning');
      return;
    }
    const pairHistory = loadPairHistory(activeClassId);
    const created = generateStudentGroups({
      students,
      method,
      mode,
      countOrSize,
      seatingPlan: activeSeatingPlan ?? null,
      previousPairHistory: pairHistory,
    });
    setGroups(created);
    savePairHistory(activeClassId, created);
    showToast(`${created.length} grup oluşturuldu. Öğrencileri sürükleyerek düzenleyebilirsiniz.`, 'success');
  };

  const moveStudentToGroup = (studentId: string, fromGroupId: string, toGroupId: string) => {
    if (fromGroupId === toGroupId) return;
    setGroups((prev) =>
      prev.map((g) => {
        if (g.id === fromGroupId) {
          return {...g, studentIds: g.studentIds.filter((id) => id !== studentId)};
        }
        if (g.id === toGroupId) {
          return {...g, studentIds: [...g.studentIds, studentId]};
        }
        return g;
      })
    );
  };

  const updateGroup = (groupId: string, patch: Partial<StudentGroup>) => {
    setGroups((prev) => prev.map((g) => (g.id === groupId ? {...g, ...patch} : g)));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Grup Oluşturucu ve Takım Yönetimi
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Rastgele, oturma düzenine göre veya daha önce birlikte çalışmayan öğrencilerden dengeli gruplar kurun.
          </p>
        </div>

        <select
          value={activeClassId ?? ''}
          onChange={(e) => {
            setSelectedClassId(e.target.value);
            setGroups([]);
          }}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131C28] px-3.5 py-2 text-sm font-medium min-h-[42px]"
        >
          {classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name} — {c.subject}</option>
          ))}
        </select>
      </div>

      {/* Generator Controls */}
      <div className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-5 grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Dağıtım Ölçütü
          </label>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as 'by_group_count' | 'by_group_size')}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2.5 text-sm"
          >
            <option value="by_group_count">Grup sayısına göre</option>
            <option value="by_group_size">Gruptaki öğrenci sayısına göre</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            {mode === 'by_group_count' ? 'Toplam Grup Sayısı' : 'Her Gruptaki Kişi Sayısı'}
          </label>
          <input
            type="number"
            min={2}
            max={12}
            value={countOrSize}
            onChange={(e) => setCountOrSize(Math.max(2, Number(e.target.value)))}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2.5 text-sm font-mono"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Oluşturma Yöntemi
          </label>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as GroupMethod)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2.5 text-sm"
          >
            <option value="random">Rastgele gruplar</option>
            <option value="seating">Mevcut oturma düzenine göre</option>
            <option value="not_worked_together">Daha önce birlikte çalışmayanlar</option>
            <option value="manual">Sıralı (öğretmen kontrollü)</option>
          </select>
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F5C6E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0B4654] min-h-[42px]"
        >
          <Shuffle className="w-4 h-4" />
          <span>Grupları Oluştur</span>
        </button>
      </div>

      {/* Groups Grid */}
      {groups.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-12 text-center space-y-2">
          <Users className="w-9 h-9 mx-auto text-slate-300 dark:text-slate-600" />
          <div className="text-base font-medium text-slate-700 dark:text-slate-300">
            Henüz grup oluşturulmadı
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Sınıfta {students.length} öğrenci var. Yukarıdaki ayarlardan &ldquo;Grupları Oluştur&rdquo; düğmesine
            dokunun.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {groups.map((grp) => (
            <div
              key={grp.id}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (draggedStudent) {
                  moveStudentToGroup(draggedStudent.studentId, draggedStudent.fromGroupId, grp.id);
                  setDraggedStudent(null);
                }
              }}
              className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-5 space-y-4"
            >
              {/* Group Header & Score */}
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span
                    className="w-3.5 h-3.5 rounded-sm shrink-0"
                    style={{backgroundColor: grp.color}}
                  />
                  <input
                    type="text"
                    value={grp.name}
                    onChange={(e) => updateGroup(grp.id, {name: e.target.value})}
                    className="font-semibold text-base bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none focus:underline w-full"
                  />
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => updateGroup(grp.id, {points: Math.max(0, grp.points - 1)})}
                    className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    aria-label="Puan azalt"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-9 text-center font-mono tabular-nums font-bold text-sm text-slate-900 dark:text-slate-100">
                    {grp.points}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateGroup(grp.id, {points: grp.points + 1})}
                    className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    aria-label="Puan artır"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Group Task Input */}
              <input
                type="text"
                value={grp.task}
                onChange={(e) => updateGroup(grp.id, {task: e.target.value})}
                placeholder="Grup görevi veya ortak hedef..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B111A] px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200"
              />

              {/* Members */}
              <div className="space-y-1.5 min-h-[72px]">
                {grp.studentIds.map((stId) => {
                  const st = studentMap.get(stId);
                  if (!st) return null;
                  const isPicked = draggedStudent?.studentId === stId;
                  return (
                    <div
                      key={stId}
                      draggable
                      onDragStart={() => setDraggedStudent({studentId: stId, fromGroupId: grp.id})}
                      onClick={() => {
                        if (draggedStudent && draggedStudent.fromGroupId !== grp.id) {
                          moveStudentToGroup(draggedStudent.studentId, draggedStudent.fromGroupId, grp.id);
                          setDraggedStudent(null);
                        } else {
                          setDraggedStudent(isPicked ? null : {studentId: stId, fromGroupId: grp.id});
                        }
                      }}
                      className={`cursor-grab active:cursor-grabbing rounded-lg border px-3 py-2 text-xs flex items-center justify-between transition-colors ${
                        isPicked
                          ? 'border-[#0F5C6E] bg-[#0F5C6E]/10 text-[#0F5C6E] dark:text-[#22A6B8]'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B111A] text-slate-800 dark:text-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <span className="font-medium">{st.fullName}</span>
                      <span className="font-mono text-slate-400">{st.schoolNumber}</span>
                    </div>
                  );
                })}
                {draggedStudent && draggedStudent.fromGroupId !== grp.id && (
                  <button
                    type="button"
                    onClick={() => {
                      moveStudentToGroup(draggedStudent.studentId, draggedStudent.fromGroupId, grp.id);
                      setDraggedStudent(null);
                    }}
                    className="w-full rounded-lg border border-dashed border-[#0F5C6E] py-2 text-xs font-medium text-[#0F5C6E] dark:text-[#22A6B8]"
                  >
                    Seçili öğrenciyi buraya taşı
                  </button>
                )}
              </div>

              <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {grp.studentIds.length} üye · Sürükleyerek veya dokunarak taşıyabilirsiniz
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
