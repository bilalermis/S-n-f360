import React, {useMemo, useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  Clock,
  EyeOff,
  RotateCcw,
  Shuffle,
  UserCheck,
} from 'lucide-react';
import {createId, db, nowIso, todayDateString} from '../../db/database';
import {pickFairStudent} from '../../services/pickerEngine';
import type {PickerMethod, Student} from '../../types/models';
import {useAppStore} from '../../store/useAppStore';

const METHOD_OPTIONS: Array<{value: PickerMethod; label: string; desc: string}> = [
  {value: 'no_repeat', label: 'Tekrarsız Rastgele', desc: 'Tüm sınıf söz hakkı alana kadar aynı öğrenci tekrar seçilmez'},
  {value: 'never_called', label: 'Henüz Söz Almayanlar', desc: 'Hiç söz hakkı kaydı olmayan öğrencilere öncelik verir'},
  {value: 'least_recent', label: 'Uzun Süredir Almayanlar', desc: 'En uzun süredir söz hakkı almayan öğrencilerden seçer'},
  {value: 'pure_random', label: 'Tamamen Rastgele', desc: 'Her seçimde eşit olasılıkla rastgele seçer'},
  {value: 'custom_pool', label: 'Özel Öğrenci Havuzu', desc: 'Yalnızca aşağıdan seçtiğiniz öğrenciler arasından seçer'},
];

export const StudentPickerView: React.FC<{compact?: boolean}> = ({compact = false}) => {
  const selectedClassId = useAppStore((s) => s.selectedClassId);
  const setSelectedClassId = useAppStore((s) => s.setSelectedClassId);
  const viewMode = useAppStore((s) => s.viewMode);
  const setSpotlightStudentName = useAppStore((s) => s.setSpotlightStudentName);
  const showToast = useAppStore((s) => s.showToast);

  const [method, setMethod] = useState<PickerMethod>('no_repeat');
  const [excludeAbsent, setExcludeAbsent] = useState(true);
  const [cyclePickedIds, setCyclePickedIds] = useState<string[]>([]);
  const [deferredIds, setDeferredIds] = useState<string[]>([]);
  const [customPoolIds, setCustomPoolIds] = useState<string[]>([]);
  const [currentPick, setCurrentPick] = useState<Student | null>(null);
  const [isSpinning, setIsSpinning] = useState(false);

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

  const participationHistory = useLiveQuery(
    async () =>
      activeClassId
        ? db.participationRecords.where('classId').equals(activeClassId).toArray()
        : [],
    [activeClassId]
  ) ?? [];

  const absentCount = useMemo(
    () =>
      new Set(
        todayAttendance
          .filter((r) => r.status === 'absent' || r.status === 'excused')
          .map((r) => r.studentId)
      ).size,
    [todayAttendance]
  );

  // Weekly distribution (teacher-only chart)
  const weeklyChartData = useMemo(() => {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const cutoff = sevenDaysAgo.toISOString().slice(0, 10);

    const turnCounts = new Map<string, number>();
    participationHistory
      .filter((p) => p.type === 'turn' && p.date >= cutoff)
      .forEach((p) => turnCounts.set(p.studentId, (turnCounts.get(p.studentId) ?? 0) + 1));

    return students
      .slice()
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'tr-TR'))
      .map((s) => ({
        name: s.firstName,
        fullName: s.fullName,
        sozHakki: turnCounts.get(s.id) ?? 0,
      }));
  }, [students, participationHistory]);

  const handlePick = () => {
    if (students.length === 0) return;

    const result = pickFairStudent({
      students,
      method,
      excludeAbsent,
      todayAttendance,
      participationHistory,
      alreadyPickedInCycle: cyclePickedIds,
      deferredStudentIds: deferredIds,
      customPoolIds: method === 'custom_pool' ? customPoolIds : undefined,
    });

    if (!result.selected) {
      showToast('Seçilebilecek uygun öğrenci bulunamadı. Havuz veya devamsızlık filtresini kontrol edin.', 'warning');
      return;
    }

    setIsSpinning(true);
    setTimeout(() => {
      setIsSpinning(false);
      setCurrentPick(result.selected);
      setCyclePickedIds(result.nextCyclePickedIds);
      setSpotlightStudentName(result.selected?.fullName ?? null);
      if (result.cycleReset) {
        showToast('Tüm öğrenciler söz hakkı aldı, yeni tur başlatıldı.', 'info');
      }
    }, 260);
  };

  const handleConfirmTurn = async () => {
    if (!currentPick || !activeClassId) return;
    const ts = nowIso();
    await db.participationRecords.add({
      id: createId('part'),
      classId: activeClassId,
      studentId: currentPick.id,
      date: today,
      type: 'turn',
      value: 1,
      createdAt: ts,
      updatedAt: ts,
    });
    showToast(`${currentPick.fullName} için söz hakkı kaydedildi.`, 'success');
  };

  const handleDefer = () => {
    if (!currentPick) return;
    const deferredId = currentPick.id;
    setDeferredIds((prev) => (prev.includes(deferredId) ? prev : [...prev, deferredId]));
    setCyclePickedIds((prev) => prev.filter((id) => id !== deferredId));
    setCurrentPick(null);
    setSpotlightStudentName(null);
    showToast(`${currentPick.fullName} ertelendi; daha sonra tekrar söz hakkı verilebilir.`, 'info');
  };

  const handleResetCycle = () => {
    setCyclePickedIds([]);
    setDeferredIds([]);
    setCurrentPick(null);
    setSpotlightStudentName(null);
    showToast('Seçim turu sıfırlandı.', 'info');
  };

  if (compact) {
    return (
      <div className="space-y-3 text-center">
        <div className="rounded-lg bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-800 py-5 px-3">
          {currentPick ? (
            <>
              <div className="text-xl font-bold text-slate-900 dark:text-slate-100">
                {currentPick.fullName}
              </div>
              <div className="text-xs font-mono text-slate-500 mt-1">
                No: {currentPick.schoolNumber}
              </div>
            </>
          ) : (
            <div className="text-sm text-slate-500 dark:text-slate-400">
              Adil söz hakkı için düğmeye dokunun
            </div>
          )}
        </div>
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={students.length === 0 || isSpinning}
            onClick={handlePick}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F5C6E] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0B4654] disabled:opacity-40"
          >
            <Shuffle className="w-3.5 h-3.5" /> Öğrenci Seç
          </button>
          {currentPick && (
            <button
              type="button"
              onClick={() => void handleConfirmTurn()}
              className="rounded-lg border border-emerald-600 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400"
            >
              Kaydet
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Adil Söz Hakkı ve Öğrenci Seçici
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Sürekli aynı öğrencilerin seçilmesini önler; devamsız öğrencileri otomatik hariç tutar.
          </p>
        </div>

        <select
          value={activeClassId ?? ''}
          onChange={(e) => {
            setSelectedClassId(e.target.value);
            setCyclePickedIds([]);
            setDeferredIds([]);
            setCurrentPick(null);
          }}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131C28] px-3.5 py-2 text-sm font-medium min-h-[42px]"
        >
          {classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name} — {c.subject}</option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Main Spotlight Stage */}
        <div className="xl:col-span-7 rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-8 text-center space-y-6">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="tabular-nums">
              Sınıf mevcudu: {students.length} · Turda seçilen: {cyclePickedIds.length}
            </span>
            {excludeAbsent && absentCount > 0 && (
              <span className="tabular-nums text-amber-700 dark:text-amber-400">
                Bugün gelmeyen {absentCount} öğrenci hariç tutuldu
              </span>
            )}
          </div>

          <div
            className={`py-14 px-6 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-800 transition-opacity duration-200 ${
              isSpinning ? 'opacity-40' : 'opacity-100'
            }`}
          >
            {currentPick ? (
              <div className="space-y-2">
                <div className="text-xs font-medium text-[#0F5C6E] dark:text-[#22A6B8]">
                  Söz Hakkı Seçilen Öğrenci
                </div>
                <div className="text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {currentPick.fullName}
                </div>
                <div className="text-sm font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  Okul No: {currentPick.schoolNumber}
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <UserCheck className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600" />
                <div className="text-lg font-medium text-slate-600 dark:text-slate-300">
                  Seçime Hazır
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Aşağıdaki düğmeye dokunarak seçili adil kurala göre öğrenci belirleyin.
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={students.length === 0 || isSpinning}
              onClick={handlePick}
              className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#0F5C6E] px-8 py-3.5 text-base font-semibold text-white hover:bg-[#0B4654] disabled:opacity-40 min-h-[48px]"
            >
              <Shuffle className="w-5 h-5" />
              <span>{currentPick ? 'Sonraki Öğrenciyi Seç' : 'Öğrenci Seç'}</span>
            </button>

            {currentPick && (
              <>
                <button
                  type="button"
                  onClick={() => void handleConfirmTurn()}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-3.5 text-sm font-semibold text-white hover:bg-emerald-800 min-h-[48px]"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Söz Hakkını Kaydet</span>
                </button>
                <button
                  type="button"
                  onClick={handleDefer}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-3.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[48px]"
                >
                  <Clock className="w-4 h-4" />
                  <span>Ertele</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleResetCycle}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-3.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[48px]"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Turu Sıfırla</span>
            </button>
          </div>
        </div>

        {/* Selection Method Controls */}
        <div className="xl:col-span-5 rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Seçim Yöntemi</h2>

          <div className="space-y-2">
            {METHOD_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setMethod(opt.value)}
                className={`w-full text-left rounded-lg border p-3 transition-colors ${
                  method === opt.value
                    ? 'border-[#0F5C6E] bg-[#0F5C6E]/8 dark:bg-[#22A6B8]/12'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{opt.label}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{opt.desc}</div>
              </button>
            ))}
          </div>

          <label className="flex items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Devamsız öğrencileri otomatik hariç tut
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Bugün Gelmedi / İzinli işaretlenenler seçilmez
              </div>
            </div>
            <input
              type="checkbox"
              checked={excludeAbsent}
              onChange={(e) => setExcludeAbsent(e.target.checked)}
              className="w-5 h-5 accent-[#0F5C6E]"
            />
          </label>

          {/* Custom Pool Selector */}
          {method === 'custom_pool' && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Özel Havuz ({customPoolIds.length} öğrenci seçili)
              </div>
              <div className="max-h-44 overflow-y-auto grid grid-cols-2 gap-1.5">
                {students.map((st) => {
                  const inPool = customPoolIds.includes(st.id);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() =>
                        setCustomPoolIds((prev) =>
                          inPool ? prev.filter((id) => id !== st.id) : [...prev, st.id]
                        )
                      }
                      className={`text-left text-xs px-2.5 py-1.5 rounded border truncate ${
                        inPool
                          ? 'bg-[#0F5C6E] text-white border-[#0F5C6E]'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {st.fullName}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Weekly Participation Distribution (Strictly Teacher-Only!) */}
      <section className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-6">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Haftalık Söz Hakkı Dağılımı (Yalnızca Öğretmen Görünümü)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sınıf içi söz hakkı dengesini izlemek içindir. Kamuya açık sıralama veya başarı listesi değildir; Sınıf
              Modunda otomatik gizlenir.
            </p>
          </div>
        </div>

        {viewMode === 'classroom' ? (
          <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400 space-y-2">
            <EyeOff className="w-6 h-6 mx-auto text-slate-400" />
            <p>Haftalık söz hakkı grafiği Sınıf Modunda öğrencilere gösterilmez.</p>
          </div>
        ) : weeklyChartData.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">Grafik için öğrenci listesi gereklidir.</p>
        ) : (
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyChartData} margin={{top: 8, right: 12, left: -16, bottom: 4}}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                <XAxis dataKey="name" tick={{fontSize: 11}} />
                <YAxis allowDecimals={false} tick={{fontSize: 11}} />
                <Tooltip
                  formatter={(val: unknown) => [`${String(val)} kez`, 'Söz Hakkı']}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName ?? ''}
                />
                <Bar dataKey="sozHakki" fill="#0F5C6E" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
};
