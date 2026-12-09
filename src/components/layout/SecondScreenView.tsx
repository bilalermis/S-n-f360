import React, {useEffect, useState} from 'react';
import {computeCurrentRemainingMs, type DisplaySyncPayload, type LessonTimerState} from '../../store/useAppStore';
import {DEFAULT_LESSON_STAGES} from '../../types/models';

function formatMs(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

/**
 * Clean Second-Screen / Interactive Smartboard Classroom Display (?display=classroom).
 * Receives live timer and spotlight updates via BroadcastChannel.
 * Strictly NEVER displays private student records, attendance, or teacher notes.
 */
export const SecondScreenView: React.FC = () => {
  const [now, setNow] = useState(() => new Date());
  const [spotlightName, setSpotlightName] = useState<string | null>(null);
  const [timer, setTimer] = useState<LessonTimerState>({
    stages: DEFAULT_LESSON_STAGES,
    activeStageIndex: 0,
    autoAdvance: true,
    soundAlert: false,
    isRunning: false,
    remainingMs: DEFAULT_LESSON_STAGES[0].minutes * 60 * 1000,
    startedAtEpoch: null,
    elapsedCompletedMs: 0,
    isFinished: false,
  });

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 250);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    let ch: BroadcastChannel | null = null;
    try {
      ch = new BroadcastChannel('sinif360-display-sync');
      ch.onmessage = (event: MessageEvent<DisplaySyncPayload>) => {
        if (event.data?.type === 'SYNC_STATE') {
          setTimer(event.data.timer);
          setSpotlightName(event.data.spotlightStudentName ?? null);
        }
      };
    } catch {
      return;
    }
    return () => ch?.close();
  }, []);

  const currentStage = timer.stages[timer.activeStageIndex];
  const remaining = computeCurrentRemainingMs(timer, now.getTime());

  return (
    <div className="min-h-screen bg-[#0B111A] text-slate-100 p-10 flex flex-col justify-between">
      <header className="flex items-center justify-between border-b border-slate-800 pb-6">
        <div className="text-2xl font-display font-bold tracking-tight">Sınıf360 · Sınıf Ekranı</div>
        <div className="text-3xl font-mono tabular-nums font-bold text-[#22A6B8]">
          {now.toLocaleTimeString('tr-TR', {hour: '2-digit', minute: '2-digit', second: '2-digit'})}
        </div>
      </header>

      <main className="my-auto py-12 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
        <div className="rounded-2xl bg-[#131C28] border border-slate-800 p-10 text-center space-y-4">
          <div className="text-sm font-medium text-[#22A6B8]">
            {currentStage ? `${timer.activeStageIndex + 1}/${timer.stages.length} · ${currentStage.title}` : 'Ders Zamanlayıcısı'}
          </div>
          <div className="text-7xl lg:text-8xl font-mono tabular-nums font-bold">
            {formatMs(remaining)}
          </div>
          <div className="text-sm text-slate-400">
            {timer.isRunning ? 'Ders akışı devam ediyor' : timer.isFinished ? 'Ders süresi tamamlandı' : 'Hazır / Duraklatıldı'}
          </div>
        </div>

        <div className="rounded-2xl bg-[#131C28] border border-slate-800 p-10 text-center space-y-4">
          <div className="text-sm font-medium text-slate-400">Söz Hakkı / Etkinlik Alanı</div>
          {spotlightName ? (
            <div className="text-5xl lg:text-6xl font-display font-bold text-white">
              {spotlightName}
            </div>
          ) : (
            <div className="text-2xl font-medium text-slate-300">
              İyi dersler! Öğretmen ekranı ile canlı senkronize.
            </div>
          )}
        </div>
      </main>

      <footer className="text-xs text-slate-500 flex items-center justify-between border-t border-slate-800 pt-4">
        <span>Sınıf Modu — Kişisel öğrenci kayıtları ve öğretmen notları bu ekranda gösterilmez.</span>
        <span>{now.toLocaleDateString('tr-TR', {day: 'numeric', month: 'long', year: 'numeric'})}</span>
      </footer>
    </div>
  );
};
