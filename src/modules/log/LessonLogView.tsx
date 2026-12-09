import React, {useMemo, useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {BookOpen, EyeOff, FileText, Play, Plus, Trash2} from 'lucide-react';
import {createId, db, nowIso, todayDateString} from '../../db/database';
import {generateLessonLogPdf} from '../../services/pdfService';
import {useAppStore} from '../../store/useAppStore';

export const LessonLogView: React.FC = () => {
  const selectedClassId = useAppStore((s) => s.selectedClassId);
  const setSelectedClassId = useAppStore((s) => s.setSelectedClassId);
  const viewMode = useAppStore((s) => s.viewMode);
  const setRoute = useAppStore((s) => s.setRoute);
  const startTimer = useAppStore((s) => s.startTimer);
  const showToast = useAppStore((s) => s.showToast);

  const classes = useLiveQuery(() => db.classes.filter((c) => !c.isArchived).toArray(), []) ?? [];
  const activeClassId =
    selectedClassId && classes.some((c) => c.id === selectedClassId)
      ? selectedClassId
      : classes[0]?.id ?? null;

  const activeClass = useMemo(
    () => classes.find((c) => c.id === activeClassId) ?? null,
    [classes, activeClassId]
  );

  const sessions = useLiveQuery(
    async () =>
      activeClassId
        ? db.lessonSessions.where('classId').equals(activeClassId).toArray()
        : [],
    [activeClassId]
  ) ?? [];

  const sortedSessions = useMemo(
    () =>
      sessions
        .slice()
        .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt)),
    [sessions]
  );

  const [showForm, setShowForm] = useState(false);
  const [date, setDate] = useState(todayDateString());
  const [lessonOrder, setLessonOrder] = useState(1);
  const [topic, setTopic] = useState('');
  const [pageOrActivity, setPageOrActivity] = useState('');
  const [outcomesText, setOutcomesText] = useState('');
  const [materialsText, setMaterialsText] = useState('');
  const [assessmentsDone, setAssessmentsDone] = useState('');
  const [homeworkGiven, setHomeworkGiven] = useState('');
  const [nextLessonReview, setNextLessonReview] = useState('');
  const [teacherNotes, setTeacherNotes] = useState('');

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClassId || !topic.trim()) return;
    const ts = nowIso();
    await db.lessonSessions.add({
      id: createId('sess'),
      classId: activeClassId,
      date,
      lessonOrder,
      durationMinutes: 40,
      topic: topic.trim(),
      pageOrActivity: pageOrActivity.trim(),
      completedOutcomes: outcomesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      materialsUsed: materialsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      assessmentsDone: assessmentsDone.trim(),
      homeworkGiven: homeworkGiven.trim(),
      nextLessonReview: nextLessonReview.trim(),
      teacherNotes: teacherNotes.trim(),
      status: 'completed',
      createdAt: ts,
      updatedAt: ts,
    });

    setTopic('');
    setPageOrActivity('');
    setOutcomesText('');
    setMaterialsText('');
    setAssessmentsDone('');
    setHomeworkGiven('');
    setNextLessonReview('');
    setTeacherNotes('');
    setShowForm(false);
    showToast('Ders günlüğü kaydedildi. Bir sonraki derste "Nerede Kalmıştık?" özeti hazır olacak.', 'success');
  };

  const handleExportPdf = async () => {
    if (!activeClass || sortedSessions.length === 0) return;
    const doc = await generateLessonLogPdf(activeClass, sortedSessions);
    doc.save(`Sinif360_Ders_Gunlugu_${activeClass.name}.pdf`);
    showToast('Ders günlüğü PDF olarak indirildi.', 'success');
  };

  const latest = sortedSessions[0] ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Nerede Kalmıştık? ve Ders Günlüğü
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Her ders sonunda işlenen konuyu, kalınan sayfayı ve tekrar notlarını saklayın; sonraki derste tek tuşla
            devam edin.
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

          <button
            type="button"
            disabled={!activeClass || sortedSessions.length === 0}
            onClick={() => void handleExportPdf()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 min-h-[40px]"
          >
            <FileText className="w-4 h-4" />
            <span>PDF Dışa Aktar</span>
          </button>

          <button
            type="button"
            disabled={!activeClassId}
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5C6E] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B4654] disabled:opacity-40 min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            <span>Ders Kaydı Ekle</span>
          </button>
        </div>
      </div>

      {/* Latest "Nerede Kalmıştık?" Summary Highlight */}
      {latest && activeClass && (
        <section className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-[#0F5C6E] dark:text-[#22A6B8] font-mono tabular-nums">
              {activeClass.name} · Son Ders Özeti ({latest.date} · {latest.lessonOrder}. Ders)
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">{latest.topic}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Kalınan yer: <strong>{latest.pageOrActivity || 'Belirtilmedi'}</strong>
              {latest.homeworkGiven ? ` · Ödev: ${latest.homeworkGiven}` : ''}
            </p>
            {latest.nextLessonReview && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tekrar edilecek: {latest.nextLessonReview}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              startTimer();
              setRoute('live');
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F5C6E] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0B4654] whitespace-nowrap shrink-0 min-h-[44px]"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Kaldığım Yerden Devam Et</span>
          </button>
        </section>
      )}

      {/* New Lesson Log Form */}
      {showForm && (
        <form
          onSubmit={handleSaveSession}
          className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-6 space-y-4"
        >
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Yeni Ders Sonu Kaydı</h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Tarih</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Ders Saati</label>
              <select
                value={lessonOrder}
                onChange={(e) => setLessonOrder(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2 text-sm"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <option key={n} value={n}>{n}. Ders</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">İşlenen Konu *</label>
              <input
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Örn: Kuvvet ve Enerji — Kütle ve Ağırlık"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Kalınan Sayfa / Etkinlik
              </label>
              <input
                type="text"
                value={pageOrActivity}
                onChange={(e) => setPageOrActivity(e.target.value)}
                placeholder="Ders kitabı s. 74 · Etkinlik 3"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Verilen Ödev / Görev
              </label>
              <input
                type="text"
                value={homeworkGiven}
                onChange={(e) => setHomeworkGiven(e.target.value)}
                placeholder="Çalışma kitabı s. 42-43"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Kullanılan Materyaller (virgülle ayırın)
              </label>
              <input
                type="text"
                value={materialsText}
                onChange={(e) => setMaterialsText(e.target.value)}
                placeholder="Dinamometre seti, çalışma kağıdı"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Sonraki Derste Tekrar Edilecek Konu
              </label>
              <input
                type="text"
                value={nextLessonReview}
                onChange={(e) => setNextLessonReview(e.target.value)}
                placeholder="Ay ve Dünya yüzeyindeki ağırlık farkı"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Tamamlanan Öğrenme Çıktıları (her satıra bir çıktı)
              </label>
              <textarea
                rows={2}
                value={outcomesText}
                onChange={(e) => setOutcomesText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Öğretmen Kısa Notu (Yalnızca Öğretmen Modunda görünür)
              </label>
              <textarea
                rows={2}
                value={teacherNotes}
                onChange={(e) => setTeacherNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm"
            >
              İptal
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#0F5C6E] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0B4654]"
            >
              Kaydet
            </button>
          </div>
        </form>
      )}

      {/* Historical Sessions List */}
      <div className="space-y-4">
        {sortedSessions.length === 0 ? (
          <div className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
            <BookOpen className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Bu sınıf için henüz ders günlüğü kaydı bulunmuyor.
            </p>
          </div>
        ) : (
          sortedSessions.map((sess) => (
            <article
              key={sess.id}
              className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {sess.date} · {sess.lessonOrder}. Ders · {sess.durationMinutes} dk
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    {sess.topic}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void db.lessonSessions.delete(sess.id);
                    showToast('Ders kaydı silindi.', 'info');
                  }}
                  className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 text-slate-400 hover:text-red-600"
                  aria-label="Kaydı sil"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-slate-600 dark:text-slate-300">
                {sess.pageOrActivity && (
                  <div>
                    <span className="text-slate-400">Kalınan yer: </span>
                    {sess.pageOrActivity}
                  </div>
                )}
                {sess.homeworkGiven && (
                  <div>
                    <span className="text-slate-400">Ödev: </span>
                    {sess.homeworkGiven}
                  </div>
                )}
                {sess.nextLessonReview && (
                  <div>
                    <span className="text-slate-400">Tekrar notu: </span>
                    {sess.nextLessonReview}
                  </div>
                )}
                {sess.materialsUsed.length > 0 && (
                  <div>
                    <span className="text-slate-400">Materyaller: </span>
                    {sess.materialsUsed.join(', ')}
                  </div>
                )}
              </div>

              {sess.teacherNotes && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  {viewMode === 'classroom' ? (
                    <span className="inline-flex items-center gap-1.5 text-slate-400">
                      <EyeOff className="w-3.5 h-3.5" /> Öğretmen özel notu Sınıf Modunda gizli
                    </span>
                  ) : (
                    <p className="text-slate-600 dark:text-slate-300">
                      <span className="font-medium text-slate-500">Öğretmen notu: </span>
                      {sess.teacherNotes}
                    </p>
                  )}
                </div>
              )}

              {sess.whiteboardSnapshot && (
                <div className="pt-2">
                  <img
                    src={sess.whiteboardSnapshot}
                    alt="Kaydedilen dijital tahta çizimi"
                    className="max-h-48 rounded-lg border border-slate-200 dark:border-slate-700"
                  />
                </div>
              )}
            </article>
          ))
        )}
      </div>
    </div>
  );
};
