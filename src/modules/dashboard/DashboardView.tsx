import React, {useEffect, useMemo, useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  Check,
  CheckSquare,
  ClipboardCheck,
  Clock,
  Database,
  EyeOff,
  LayoutGrid,
  Monitor,
  Play,
  Plus,
  Shuffle,
  Trash2,
  Users,
  Volume2,
} from 'lucide-react';
import {clearDemoData, createId, db, nowIso, todayDateString} from '../../db/database';
import {loadDemoData} from '../../db/demoSeed';
import {DAY_NAMES, type Reminder} from '../../types/models';
import {useAppStore, type AppRoute} from '../../store/useAppStore';

function formatTurkishDate(d: Date): string {
  return d.toLocaleDateString('tr-TR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatClock(d: Date): string {
  return d.toLocaleTimeString('tr-TR', {hour: '2-digit', minute: '2-digit', second: '2-digit'});
}

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export const DashboardView: React.FC = () => {
  const [now, setNow] = useState(() => new Date());
  const setRoute = useAppStore((s) => s.setRoute);
  const selectedClassId = useAppStore((s) => s.selectedClassId);
  const setSelectedClassId = useAppStore((s) => s.setSelectedClassId);
  const viewMode = useAppStore((s) => s.viewMode);
  const startTimer = useAppStore((s) => s.startTimer);
  const showToast = useAppStore((s) => s.showToast);

  const [newReminderTitle, setNewReminderTitle] = useState('');
  const [newReminderType, setNewReminderType] = useState<Reminder['type']>('reminder');
  const [newReminderDate, setNewReminderDate] = useState(todayDateString());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const classes = useLiveQuery(
    () => db.classes.filter((c) => !c.isArchived).toArray(),
    []
  ) ?? [];

  const students = useLiveQuery(() => db.students.toArray(), []) ?? [];
  const timetable = useLiveQuery(() => db.timetable.toArray(), []) ?? [];
  const reminders = useLiveQuery(() => db.reminders.orderBy('dueDate').toArray(), []) ?? [];
  const lessonSessions = useLiveQuery(
    () => db.lessonSessions.orderBy('updatedAt').reverse().limit(12).toArray(),
    []
  ) ?? [];
  const todayAttendance = useLiveQuery(
    () => db.attendanceRecords.where('date').equals(todayDateString()).toArray(),
    []
  ) ?? [];

  const hasDemoData = useMemo(() => classes.some((c) => c.isDemo === true), [classes]);

  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const studentCountByClass = useMemo(() => {
    const map = new Map<string, number>();
    students.forEach((s) => {
      if (!s.isArchived) map.set(s.classId, (map.get(s.classId) ?? 0) + 1);
    });
    return map;
  }, [students]);

  const weekday = now.getDay(); // 0=Sun..6=Sat
  const activeDay = (weekday >= 1 && weekday <= 5 ? weekday : 1) as 1 | 2 | 3 | 4 | 5;
  const todaysSlots = useMemo(() => {
    return timetable
      .filter((slot) => slot.dayOfWeek === activeDay)
      .sort((a, b) => a.lessonOrder - b.lessonOrder);
  }, [timetable, activeDay]);

  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const nextOrCurrentSlot = useMemo(() => {
    if (todaysSlots.length === 0) return null;
    const upcoming = todaysSlots.find((s) => parseMinutes(s.endTime) >= currentMinutes);
    return upcoming ?? todaysSlots[0];
  }, [todaysSlots, currentMinutes]);

  const activeClassId = selectedClassId ?? nextOrCurrentSlot?.classId ?? classes[0]?.id ?? null;
  const activeClass = activeClassId ? classMap.get(activeClassId) ?? null : null;

  const activeClassLastSession = useMemo(() => {
    if (!activeClassId) return null;
    return lessonSessions.find((ls) => ls.classId === activeClassId) ?? null;
  }, [lessonSessions, activeClassId]);

  const activeClassTodayAtt = useMemo(() => {
    if (!activeClassId) return {present: 0, absent: 0, late: 0, total: 0};
    const recs = todayAttendance.filter((r) => r.classId === activeClassId);
    return {
      present: recs.filter((r) => r.status === 'present').length,
      absent: recs.filter((r) => r.status === 'absent').length,
      late: recs.filter((r) => r.status === 'late').length,
      total: studentCountByClass.get(activeClassId) ?? 0,
    };
  }, [todayAttendance, activeClassId, studentCountByClass]);

  const handleStartMyLesson = () => {
    const targetId = activeClass?.id ?? classes[0]?.id ?? null;
    if (targetId) setSelectedClassId(targetId);
    startTimer();
    setRoute('live');
    showToast('Canlı ders ekranı başlatıldı ve ders sayacı devreye alındı.', 'success');
  };

  const handleAddReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReminderTitle.trim()) return;
    const ts = nowIso();
    await db.reminders.add({
      id: createId('rem'),
      classId: activeClassId ?? undefined,
      title: newReminderTitle.trim(),
      dueDate: newReminderDate,
      type: newReminderType,
      completed: false,
      createdAt: ts,
      updatedAt: ts,
    });
    setNewReminderTitle('');
    showToast('Hatırlatma kaydedildi.', 'success');
  };

  const handleToggleReminder = async (rem: Reminder) => {
    await db.reminders.update(rem.id, {completed: !rem.completed, updatedAt: nowIso()});
  };

  const handleDeleteReminder = async (id: string) => {
    await db.reminders.delete(id);
  };

  const handleLoadDemo = async () => {
    await loadDemoData();
    setSelectedClassId('demo_cls_7a');
    showToast('Örnek sınıflar (7-A, 8-B) yüklendi. Gerçek verilerinizden ayrı işaretlenmiştir.', 'info');
  };

  const handleClearDemo = async () => {
    await clearDemoData();
    setSelectedClassId(null);
    showToast('Örnek veriler temizlendi.', 'success');
  };

  const quickTools: Array<{route: AppRoute; label: string; desc: string; icon: React.ReactNode}> = [
    {route: 'live', label: 'Canlı Ders Ekranı', desc: 'Tahta araçları ve şablonlar', icon: <Monitor className="w-5 h-5" />},
    {route: 'attendance', label: 'Akıllı Yoklama', desc: 'Hızlı dokunuşla yoklama', icon: <ClipboardCheck className="w-5 h-5" />},
    {route: 'seating', label: 'Oturma Planı', desc: 'Sürükle-bırak sınıf düzeni', icon: <LayoutGrid className="w-5 h-5" />},
    {route: 'picker', label: 'Adil Öğrenci Seçici', desc: 'Tekrarsız söz hakkı', icon: <Shuffle className="w-5 h-5" />},
    {route: 'groups', label: 'Grup Oluşturucu', desc: 'Dengeli takım dağılımı', icon: <Users className="w-5 h-5" />},
    {route: 'sound', label: 'Sınıf Ses Göstergesi', desc: 'Göreli ses seviyesi', icon: <Volume2 className="w-5 h-5" />},
  ];

  const pendingHomework = reminders.filter((r) => !r.completed && r.type === 'homework_check');
  const upcomingExams = reminders.filter((r) => !r.completed && r.type === 'exam');
  const generalReminders = reminders.filter((r) => !r.completed && r.type === 'reminder');

  return (
    <div className="space-y-8">
      {/* Demo Data Separation Banner */}
      {hasDemoData && viewMode === 'teacher' && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-300/80 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 px-5 py-3.5 text-sm">
          <div className="flex items-center gap-3 text-amber-900 dark:text-amber-200">
            <Database className="w-4 h-4 shrink-0" />
            <span>
              <strong>Örnek veriler etkin:</strong> İnceleme amaçlı 7-A ve 8-B örnek sınıfları yüklü. Kendi sınıflarınızı
              eklediğinizde örnek verileri tek tuşla kaldırabilirsiniz.
            </span>
          </div>
          <button
            type="button"
            onClick={() => void handleClearDemo()}
            className="rounded-lg border border-amber-400 dark:border-amber-600 px-3.5 py-1.5 text-xs font-medium text-amber-900 dark:text-amber-100 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors whitespace-nowrap shrink-0"
          >
            Örnek Verileri Temizle
          </button>
        </div>
      )}

      {/* Hero Row: Date/Clock + Next Lesson + Primary CTA */}
      <section className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-6 lg:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
              <span>{formatTurkishDate(now)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {formatClock(now)}
              </span>
              {viewMode === 'classroom' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[#0F5C6E] dark:text-[#22A6B8]">Sınıf Modu Etkin</span>
                </>
              )}
            </div>
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {nextOrCurrentSlot && classMap.get(nextOrCurrentSlot.classId)
                ? `Sıradaki ders: ${classMap.get(nextOrCurrentSlot.classId)?.name} — ${nextOrCurrentSlot.subject}`
                : 'Sınıfın bütün ihtiyaçları tek bir ekranda.'}
            </h1>
            <p className="text-sm lg:text-base text-slate-600 dark:text-slate-400">
              {nextOrCurrentSlot
                ? `${nextOrCurrentSlot.lessonOrder}. Ders · ${nextOrCurrentSlot.startTime}–${nextOrCurrentSlot.endTime}${nextOrCurrentSlot.room ? ` · ${nextOrCurrentSlot.room}` : ''}`
                : classes.length === 0
                ? 'Başlamak için ilk sınıfınızı oluşturun, Excel listenizi aktarın veya örnek sınıf verisiyle hemen deneyin.'
                : `${classes.length} aktif sınıf ve ${students.length} öğrenci yerel veri tabanınızda hazır.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleStartMyLesson}
              className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#0F5C6E] px-6 py-3.5 text-base font-semibold text-white hover:bg-[#0B4654] transition-colors whitespace-nowrap shrink-0 min-h-[48px]"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>Dersimi Başlat</span>
            </button>
            {classes.length === 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setRoute('classes')}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-5 py-3.5 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 min-h-[48px]"
                >
                  <Plus className="w-4 h-4" />
                  <span>İlk Sınıfı Oluştur</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleLoadDemo()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-5 py-3.5 text-sm font-medium text-[#0F5C6E] dark:text-[#22A6B8] hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 min-h-[48px]"
                >
                  <Database className="w-4 h-4" />
                  <span>Örnek Sınıf Yükle</span>
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Main 2-Column Workspace Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Classes + "Nerede Kalmıştık?" + Quick Tools */}
        <div className="xl:col-span-8 space-y-6">
          {/* Classes Strip & Active Class Context */}
          <section className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-6">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Sınıflarım</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sınıf seçerek son işlenen konuyu, yoklama özetini ve ders kaydını görüntüleyin.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRoute('classes')}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0F5C6E] dark:text-[#22A6B8] hover:underline whitespace-nowrap shrink-0"
              >
                <span>Tümünü Yönet</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {classes.length === 0 ? (
              <div className="py-8 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                <p className="text-sm text-slate-500 dark:text-slate-400 mb-3">
                  Henüz kayıtlı sınıfınız bulunmuyor.
                </p>
                <div className="flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setRoute('classes')}
                    className="rounded-lg bg-[#0F5C6E] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B4654]"
                  >
                    Sınıf Ekle veya Excel İçe Aktar
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleLoadDemo()}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Örnek Verilerle Deneyin
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap gap-2 pb-5 border-b border-slate-200 dark:border-slate-800">
                  {classes.map((cls) => {
                    const isSelected = cls.id === activeClass?.id;
                    const count = studentCountByClass.get(cls.id) ?? 0;
                    return (
                      <button
                        key={cls.id}
                        type="button"
                        onClick={() => setSelectedClassId(cls.id)}
                        className={`flex items-center gap-2.5 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors min-h-[44px] ${
                          isSelected
                            ? 'bg-[#0F5C6E] text-white'
                            : 'bg-slate-100 dark:bg-slate-800/70 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="font-semibold">{cls.name}</span>
                        <span className={isSelected ? 'text-white/80 text-xs tabular-nums' : 'text-slate-500 dark:text-slate-400 text-xs tabular-nums'}>
                          {cls.subject} · {count} öğrenci
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Selected Class Details & Nerede Kalmıştık */}
                {activeClass && (
                  <div className="pt-5 grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Nerede Kalmıştık? ({activeClass.name})
                        </span>
                        <button
                          type="button"
                          onClick={() => setRoute('log')}
                          className="text-xs font-medium text-[#0F5C6E] dark:text-[#22A6B8] hover:underline"
                        >
                          Ders Günlüğü
                        </button>
                      </div>
                      {activeClassLastSession ? (
                        <div className="space-y-1.5">
                          <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                            {activeClassLastSession.topic}
                          </p>
                          <p className="text-sm text-slate-600 dark:text-slate-400">
                            {activeClassLastSession.pageOrActivity || 'Sayfa / etkinlik belirtilmedi'}
                          </p>
                          {activeClassLastSession.nextLessonReview && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Tekrar notu: {activeClassLastSession.nextLessonReview}
                            </p>
                          )}
                          <div className="pt-2">
                            <button
                              type="button"
                              onClick={handleStartMyLesson}
                              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0F5C6E] dark:text-[#22A6B8] hover:underline"
                            >
                              <BookOpen className="w-4 h-4" />
                              <span>Kaldığım Yerden Devam Et</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="text-sm text-slate-500 dark:text-slate-400">
                          Bu sınıf için henüz ders günlüğü kaydı yok. Ders sonunda &ldquo;Nerede Kalmıştık?&rdquo; kaydı
                          ekleyebilirsiniz.
                        </div>
                      )}
                    </div>

                    <div className="space-y-3 md:border-l md:border-slate-200 dark:md:border-slate-800 md:pl-6">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Bugünkü Durum ({activeClass.name})
                        </span>
                        <button
                          type="button"
                          onClick={() => setRoute('attendance')}
                          className="text-xs font-medium text-[#0F5C6E] dark:text-[#22A6B8] hover:underline"
                        >
                          Yoklamayı Aç
                        </button>
                      </div>

                      {viewMode === 'classroom' ? (
                        <div className="flex items-center gap-2.5 py-3 text-sm text-slate-500 dark:text-slate-400">
                          <EyeOff className="w-4 h-4 shrink-0" />
                          <span>Sınıf Modunda öğrenci yoklama ve özel kayıtları gizlenir.</span>
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 gap-3 pt-1">
                          <div>
                            <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                              {activeClassTodayAtt.present}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">Geldi</div>
                          </div>
                          <div>
                            <div className="text-2xl font-bold font-mono tabular-nums text-red-700 dark:text-red-400">
                              {activeClassTodayAtt.absent}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">Gelmedi</div>
                          </div>
                          <div>
                            <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
                              {activeClassTodayAtt.late}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">Geç geldi</div>
                          </div>
                        </div>
                      )}
                      <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        Toplam mevcut: {activeClassTodayAtt.total} öğrenci
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>

          {/* Frequent Tools Grid */}
          <section className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-6">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-4">
              Sık Kullanılan Araçlar
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {quickTools.map((tool) => (
                <button
                  key={tool.route}
                  type="button"
                  onClick={() => setRoute(tool.route)}
                  className="group flex items-start gap-3.5 rounded-lg border border-slate-200 dark:border-slate-800 p-4 text-left hover:border-[#0F5C6E] dark:hover:border-[#22A6B8] hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors min-h-[76px]"
                >
                  <div className="mt-0.5 text-[#0F5C6E] dark:text-[#22A6B8] shrink-0">
                    {tool.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[#0F5C6E] dark:group-hover:text-[#22A6B8]">
                      {tool.label}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {tool.desc}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* Right Column: Today's Timetable + Teacher Reminders (hidden in Classroom Mode) */}
        <div className="xl:col-span-4 space-y-6">
          {/* Today's Timetable */}
          <section className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-5 h-5 text-[#0F5C6E] dark:text-[#22A6B8]" />
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Bugünkü Program ({DAY_NAMES[activeDay]})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setRoute('timetable')}
                className="text-xs font-medium text-[#0F5C6E] dark:text-[#22A6B8] hover:underline whitespace-nowrap shrink-0"
              >
                Düzenle
              </button>
            </div>

            {todaysSlots.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
                {DAY_NAMES[activeDay]} günü için kayıtlı ders saati yok. Ders programından haftalık çizelgenizi
                oluşturabilirsiniz.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {todaysSlots.map((slot) => {
                  const cls = classMap.get(slot.classId);
                  const isNext = nextOrCurrentSlot?.id === slot.id;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => {
                        if (cls) setSelectedClassId(cls.id);
                        setRoute('live');
                      }}
                      className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 px-2 -mx-2 rounded-lg transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          <span>{cls?.name ?? 'Sınıf'}</span>
                          <span className="text-slate-400">·</span>
                          <span className="truncate">{slot.subject}</span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                          {slot.lessonOrder}. Ders · {slot.startTime}–{slot.endTime}
                          {slot.room ? ` · ${slot.room}` : ''}
                        </div>
                      </div>
                      {isNext && (
                        <span className="text-xs font-semibold text-[#0F5C6E] dark:text-[#22A6B8] whitespace-nowrap shrink-0">
                          Sıradaki
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Teacher Reminders / Homework / Exams (Hidden in Classroom Mode!) */}
          <section className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-6">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <CheckSquare className="w-5 h-5 text-[#0F5C6E] dark:text-[#22A6B8]" />
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Öğretmen Hatırlatmaları
                </h2>
              </div>
              {viewMode === 'teacher' && (
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {pendingHomework.length} ödev · {upcomingExams.length} sınav · {generalReminders.length} not
                </span>
              )}
            </div>

            {viewMode === 'classroom' ? (
              <div className="py-6 text-center text-sm text-slate-500 dark:text-slate-400 space-y-2">
                <EyeOff className="w-6 h-6 mx-auto text-slate-400" />
                <p>Özel öğretmen hatırlatmaları ve sınav notları Sınıf Modunda gizlenir.</p>
              </div>
            ) : (
              <div className="space-y-4">
                <form onSubmit={handleAddReminder} className="space-y-2.5">
                  <input
                    type="text"
                    value={newReminderTitle}
                    onChange={(e) => setNewReminderTitle(e.target.value)}
                    placeholder="Yeni hatırlatma, ödev kontrolü veya sınav..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F5C6E]"
                  />
                  <div className="flex items-center gap-2">
                    <select
                      value={newReminderType}
                      onChange={(e) => setNewReminderType(e.target.value as Reminder['type'])}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
                    >
                      <option value="reminder">Hatırlatma</option>
                      <option value="homework_check">Ödev Kontrolü</option>
                      <option value="exam">Yaklaşan Sınav</option>
                    </select>
                    <input
                      type="date"
                      value={newReminderDate}
                      onChange={(e) => setNewReminderDate(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-2.5 py-2 text-xs font-mono text-slate-700 dark:text-slate-200"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-[#0F5C6E] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0B4654] transition-colors whitespace-nowrap shrink-0"
                    >
                      Ekle
                    </button>
                  </div>
                </form>

                {reminders.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
                    Bekleyen hatırlatma bulunmuyor.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-200 dark:divide-slate-800 max-h-72 overflow-y-auto">
                    {reminders.map((rem) => {
                      const typeLabel =
                        rem.type === 'exam'
                          ? 'Sınav'
                          : rem.type === 'homework_check'
                          ? 'Ödev'
                          : 'Not';
                      return (
                        <li key={rem.id} className="py-2.5 flex items-start justify-between gap-2.5">
                          <button
                            type="button"
                            onClick={() => void handleToggleReminder(rem)}
                            className="flex items-start gap-2.5 text-left min-w-0 flex-1"
                          >
                            <span
                              className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                rem.completed
                                  ? 'bg-[#0F5C6E] border-[#0F5C6E] text-white'
                                  : 'border-slate-300 dark:border-slate-600'
                              }`}
                            >
                              {rem.completed && <Check className="w-3 h-3" />}
                            </span>
                            <span className="min-w-0">
                              <span
                                className={`block text-sm ${
                                  rem.completed
                                    ? 'line-through text-slate-400 dark:text-slate-500'
                                    : 'text-slate-800 dark:text-slate-200'
                                }`}
                              >
                                {rem.title}
                              </span>
                              <span className="block text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                                {typeLabel} · {rem.dueDate}
                              </span>
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteReminder(rem.id)}
                            className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-red-600"
                            aria-label="Hatırlatmayı sil"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </section>

          {/* Recent Lesson Topics */}
          <section className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-6">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-[#0F5C6E] dark:text-[#22A6B8]" />
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Son İşlenen Konular
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setRoute('log')}
                className="text-xs font-medium text-[#0F5C6E] dark:text-[#22A6B8] hover:underline"
              >
                Tümü
              </button>
            </div>
            {lessonSessions.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Henüz kayıtlı ders özeti bulunmuyor.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                {lessonSessions.slice(0, 4).map((sess) => {
                  const cls = classMap.get(sess.classId);
                  return (
                    <li key={sess.id} className="py-2.5">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {sess.topic}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                        {cls?.name ?? 'Sınıf'} · {sess.date} · {sess.pageOrActivity || 'Kayıtlı oturum'}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
