import React, {useEffect, useRef, useState} from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Dices,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Trash2,
} from 'lucide-react';
import {computeCurrentRemainingMs, useAppStore} from '../../store/useAppStore';
import {StudentPickerView} from '../picker/StudentPickerView';
import {SoundMeterView} from '../sound/SoundMeterView';
import {WhiteboardCanvas} from '../whiteboard/WhiteboardCanvas';
import type {WidgetType} from '../../types/models';

function formatMs(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export const ClockWidget: React.FC = () => {
  const [now, setNow] = useState(() => new Date());
  const [analog, setAnalog] = useState(true);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const sec = now.getSeconds();
  const min = now.getMinutes();
  const hr = now.getHours() % 12;

  return (
    <div className="flex flex-col items-center justify-center gap-3 py-2">
      {analog && (
        <svg viewBox="0 0 120 120" className="w-28 h-28">
          <circle cx="60" cy="60" r="54" fill="none" stroke="currentColor" strokeWidth="3" className="text-slate-300 dark:text-slate-700" />
          {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
            <line
              key={deg}
              x1="60"
              y1="10"
              x2="60"
              y2={deg % 90 === 0 ? '18' : '14'}
              stroke="currentColor"
              strokeWidth={deg % 90 === 0 ? '2.5' : '1.5'}
              className="text-slate-400"
              transform={`rotate(${deg} 60 60)`}
            />
          ))}
          <line
            x1="60"
            y1="60"
            x2="60"
            y2="30"
            stroke="currentColor"
            strokeWidth="3.5"
            strokeLinecap="round"
            className="text-slate-900 dark:text-slate-100"
            transform={`rotate(${hr * 30 + min * 0.5} 60 60)`}
          />
          <line
            x1="60"
            y1="60"
            x2="60"
            y2="20"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            className="text-slate-700 dark:text-slate-300"
            transform={`rotate(${min * 6} 60 60)`}
          />
          <line
            x1="60"
            y1="66"
            x2="60"
            y2="16"
            stroke="#0F5C6E"
            strokeWidth="1.5"
            strokeLinecap="round"
            transform={`rotate(${sec * 6} 60 60)`}
          />
          <circle cx="60" cy="60" r="3.5" fill="#0F5C6E" />
        </svg>
      )}
      <div className="text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
        {now.toLocaleTimeString('tr-TR', {hour: '2-digit', minute: '2-digit', second: '2-digit'})}
      </div>
      <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
        <span>{now.toLocaleDateString('tr-TR', {day: 'numeric', month: 'long', weekday: 'short'})}</span>
        <button
          type="button"
          onClick={() => setAnalog((v) => !v)}
          className="text-[#0F5C6E] dark:text-[#22A6B8] hover:underline"
        >
          {analog ? 'Yalnızca Dijital' : 'Analog Göster'}
        </button>
      </div>
    </div>
  );
};

export const TimerStopwatchWidget: React.FC = () => {
  const [subMode, setSubMode] = useState<'lesson' | 'stopwatch'>('lesson');
  const timer = useAppStore((s) => s.timer);
  const startTimer = useAppStore((s) => s.startTimer);
  const pauseTimer = useAppStore((s) => s.pauseTimer);
  const resetTimer = useAppStore((s) => s.resetTimer);
  const selectStage = useAppStore((s) => s.selectStage);

  const [displayMs, setDisplayMs] = useState(() => computeCurrentRemainingMs(timer));
  const [swMs, setSwMs] = useState(0);
  const [swRunning, setSwRunning] = useState(false);

  useEffect(() => {
    setDisplayMs(computeCurrentRemainingMs(timer));
    const id = window.setInterval(() => {
      setDisplayMs(computeCurrentRemainingMs(useAppStore.getState().timer));
    }, 250);
    return () => window.clearInterval(id);
  }, [timer]);

  useEffect(() => {
    if (!swRunning) return;
    const started = Date.now() - swMs;
    const id = window.setInterval(() => setSwMs(Date.now() - started), 100);
    return () => window.clearInterval(id);
  }, [swRunning]);

  const currentStage = timer.stages[timer.activeStageIndex];
  const stageTotalMs = (currentStage?.minutes ?? 1) * 60 * 1000;
  const pct = stageTotalMs > 0 ? Math.min(100, Math.max(0, (displayMs / stageTotalMs) * 100)) : 0;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md text-xs">
          <button
            type="button"
            onClick={() => setSubMode('lesson')}
            className={`px-2.5 py-1 rounded font-medium ${
              subMode === 'lesson' ? 'bg-white dark:bg-[#131C28] text-slate-900 dark:text-slate-100 shadow-sm' : 'text-slate-500'
            }`}
          >
            Ders Sayacı
          </button>
          <button
            type="button"
            onClick={() => setSubMode('stopwatch')}
            className={`px-2.5 py-1 rounded font-medium ${
              subMode === 'stopwatch' ? 'bg-white dark:bg-[#131C28] text-slate-900 dark:text-slate-100 shadow-sm' : 'text-slate-500'
            }`}
          >
            Kronometre
          </button>
        </div>
        {subMode === 'lesson' && currentStage && (
          <span className="text-xs font-medium text-[#0F5C6E] dark:text-[#22A6B8] truncate">
            {timer.activeStageIndex + 1}/{timer.stages.length} · {currentStage.title}
          </span>
        )}
      </div>

      {subMode === 'lesson' ? (
        <>
          <div className="text-center py-2">
            <div className="text-4xl lg:text-5xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatMs(displayMs)}
            </div>
            <div className="mt-3 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${pct < 20 ? 'bg-red-600' : 'bg-[#0F5C6E]'}`}
                style={{width: `${pct}%`}}
              />
            </div>
          </div>
          <div className="flex items-center justify-center gap-2">
            {timer.isRunning ? (
              <button
                type="button"
                onClick={() => pauseTimer()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700"
              >
                <Pause className="w-3.5 h-3.5" /> Duraklat
              </button>
            ) : (
              <button
                type="button"
                onClick={() => startTimer()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5C6E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B4654]"
              >
                <Play className="w-3.5 h-3.5 fill-current" /> Başlat
              </button>
            )}
            <button
              type="button"
              onClick={() => selectStage((timer.activeStageIndex + 1) % timer.stages.length, timer.isRunning)}
              title="Sonraki aşamaya geç"
              className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <SkipForward className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => resetTimer()}
              title="Sıfırla"
              className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="text-center py-3 text-4xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatMs(swMs)}
          </div>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setSwRunning((r) => !r)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5C6E] px-4 py-2 text-xs font-semibold text-white"
            >
              {swRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {swRunning ? 'Duraklat' : 'Başlat'}
            </button>
            <button
              type="button"
              onClick={() => {
                setSwRunning(false);
                setSwMs(0);
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs"
            >
              Sıfırla
            </button>
          </div>
        </>
      )}
    </div>
  );
};

export const LessonFlowWidget: React.FC = () => {
  const timer = useAppStore((s) => s.timer);
  const setTimerStages = useAppStore((s) => s.setTimerStages);
  const selectStage = useAppStore((s) => s.selectStage);
  const setTimerAutoAdvance = useAppStore((s) => s.setTimerAutoAdvance);
  const setTimerSoundAlert = useAppStore((s) => s.setTimerSoundAlert);

  const totalMinutes = timer.stages.reduce((sum, s) => sum + s.minutes, 0);

  const updateStageMin = (idx: number, delta: number) => {
    const updated = timer.stages.map((st, i) =>
      i === idx ? {...st, minutes: Math.max(1, Math.min(60, st.minutes + delta))} : st
    );
    setTimerStages(updated);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
          Toplam: {totalMinutes} dk
        </span>
        <div className="flex items-center gap-3">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={timer.autoAdvance}
              onChange={(e) => setTimerAutoAdvance(e.target.checked)}
              className="accent-[#0F5C6E]"
            />
            Otomatik geçiş
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={timer.soundAlert}
              onChange={(e) => setTimerSoundAlert(e.target.checked)}
              className="accent-[#0F5C6E]"
            />
            Sesli bildirim
          </label>
        </div>
      </div>

      <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
        {timer.stages.map((st, idx) => {
          const active = idx === timer.activeStageIndex;
          const done = idx < timer.activeStageIndex || timer.isFinished;
          return (
            <div
              key={st.id}
              className={`py-2 px-2 rounded-md flex items-center justify-between gap-2 ${
                active ? 'bg-[#0F5C6E]/10 dark:bg-[#22A6B8]/15' : ''
              }`}
            >
              <button
                type="button"
                onClick={() => selectStage(idx, timer.isRunning)}
                className="text-left flex-1 min-w-0"
              >
                <div className={`text-xs font-semibold truncate ${done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'}`}>
                  {idx + 1}. {st.title}
                </div>
              </button>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => updateStageMin(idx, -1)}
                  className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700"
                  aria-label="Süre azalt"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="w-10 text-center text-xs font-mono tabular-nums font-medium">
                  {st.minutes} dk
                </span>
                <button
                  type="button"
                  onClick={() => updateStageMin(idx, 1)}
                  className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700"
                  aria-label="Süre artır"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const GoalsWidget: React.FC = () => {
  const [goals, setGoals] = useState([
    {id: 'g1', text: 'Temel kavramları örneklerle açıklamak', done: false},
    {id: 'g2', text: 'Grup etkinliğini iş birliği içinde tamamlamak', done: false},
  ]);
  const [input, setInput] = useState('');

  const addGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    setGoals((prev) => [...prev, {id: `g_${Date.now()}`, text: input.trim(), done: false}]);
    setInput('');
  };

  return (
    <div className="space-y-3">
      <ul className="space-y-1.5">
        {goals.map((g) => (
          <li key={g.id} className="flex items-start justify-between gap-2 text-sm">
            <button
              type="button"
              onClick={() => setGoals((prev) => prev.map((x) => (x.id === g.id ? {...x, done: !x.done} : x)))}
              className="flex items-start gap-2 text-left flex-1"
            >
              <span
                className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                  g.done ? 'bg-[#0F5C6E] border-[#0F5C6E] text-white' : 'border-slate-300 dark:border-slate-600'
                }`}
              >
                {g.done && <Check className="w-3 h-3" />}
              </span>
              <span className={g.done ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200'}>
                {g.text}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setGoals((prev) => prev.filter((x) => x.id !== g.id))}
              className="text-slate-400 hover:text-red-600 p-0.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={addGoal} className="flex gap-1.5">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Hedef veya görev ekle..."
          className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-2.5 py-1.5 text-xs"
        />
        <button type="submit" className="rounded-lg bg-[#0F5C6E] px-3 py-1.5 text-xs font-medium text-white">
          Ekle
        </button>
      </form>
    </div>
  );
};

export const TextWidget: React.FC<{initialContent?: string}> = ({initialContent = ''}) => {
  const [text, setText] = useState(
    initialContent || 'Ders yönergesi, günün sorusu veya önemli hatırlatma notunu buraya yazabilirsiniz.'
  );
  const [size, setSize] = useState<'base' | 'lg' | 'xl'>('lg');

  return (
    <div className="space-y-2">
      <div className="flex justify-end gap-1 text-xs">
        {(['base', 'lg', 'xl'] as const).map((sz) => (
          <button
            key={sz}
            type="button"
            onClick={() => setSize(sz)}
            className={`px-2 py-0.5 rounded ${size === sz ? 'bg-[#0F5C6E] text-white' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
          >
            {sz === 'base' ? 'A' : sz === 'lg' ? 'A+' : 'A++'}
          </button>
        ))}
      </div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={4}
        className={`w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B111A] p-3 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F5C6E] resize-y ${
          size === 'xl' ? 'text-xl font-medium' : size === 'lg' ? 'text-base' : 'text-sm'
        }`}
      />
    </div>
  );
};

export const WheelWidget: React.FC = () => {
  const [itemsText, setItemsText] = useState('Kavramı tanımla\nGünlük hayattan örnek ver\nKarşılaştırma yap\nKısa özet çıkar\nSoru oluştur\nArkadaşını destekle');
  const [angle, setAngle] = useState(0);
  const [result, setResult] = useState<string | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [editing, setEditing] = useState(false);

  const items = itemsText
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  const colors = ['#0F5C6E', '#2563EB', '#15803D', '#B45309', '#7C3AED', '#0369A1'];

  const spin = () => {
    if (items.length < 2 || spinning) return;
    setSpinning(true);
    const extra = 1080 + Math.floor(Math.random() * 720);
    const nextAngle = angle + extra;
    setAngle(nextAngle);
    setTimeout(() => {
      const normalized = (360 - (nextAngle % 360)) % 360;
      const sliceDeg = 360 / items.length;
      const hitIdx = Math.floor(normalized / sliceDeg) % items.length;
      setResult(items[hitIdx]);
      setSpinning(false);
    }, 1200);
  };

  return (
    <div className="space-y-3 text-center">
      {editing ? (
        <div className="space-y-2 text-left">
          <textarea
            value={itemsText}
            onChange={(e) => setItemsText(e.target.value)}
            rows={5}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] p-2 text-xs"
            placeholder="Her satıra bir soru veya görev yazın..."
          />
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="rounded-lg bg-[#0F5C6E] px-3 py-1.5 text-xs font-medium text-white"
          >
            Çarka Dön
          </button>
        </div>
      ) : (
        <>
          <div className="relative mx-auto w-44 h-44 flex items-center justify-center">
            <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-10 w-0 h-0 border-l-[8px] border-r-[8px] border-t-[14px] border-l-transparent border-r-transparent border-t-red-600" />
            <svg
              viewBox="0 0 200 200"
              className="w-40 h-40 transition-transform duration-[1200ms] ease-out"
              style={{transform: `rotate(${angle}deg)`}}
            >
              {items.map((label, idx) => {
                const slice = (2 * Math.PI) / items.length;
                const a0 = idx * slice - Math.PI / 2;
                const a1 = a0 + slice;
                const x1 = 100 + 95 * Math.cos(a0);
                const y1 = 100 + 95 * Math.sin(a0);
                const x2 = 100 + 95 * Math.cos(a1);
                const y2 = 100 + 95 * Math.sin(a1);
                const large = slice > Math.PI ? 1 : 0;
                const midAngle = (a0 + a1) / 2;
                const tx = 100 + 58 * Math.cos(midAngle);
                const ty = 100 + 58 * Math.sin(midAngle);
                return (
                  <g key={idx}>
                    <path
                      d={`M100,100 L${x1},${y1} A95,95 0 ${large} 1 ${x2},${y2} Z`}
                      fill={colors[idx % colors.length]}
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />
                    <text
                      x={tx}
                      y={ty}
                      fill="#FFFFFF"
                      fontSize="9"
                      fontWeight="600"
                      textAnchor="middle"
                      dominantBaseline="middle"
                    >
                      {label.slice(0, 10)}
                    </text>
                  </g>
                );
              })}
              <circle cx="100" cy="100" r="14" fill="#FFFFFF" />
            </svg>
          </div>
          {result && (
            <div className="rounded-lg bg-[#0F5C6E]/10 dark:bg-[#22A6B8]/15 px-3 py-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {result}
            </div>
          )}
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              disabled={spinning}
              onClick={spin}
              className="rounded-lg bg-[#0F5C6E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B4654]"
            >
              Çarkı Çevir
            </button>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs"
            >
              Soruları Düzenle
            </button>
          </div>
        </>
      )}
    </div>
  );
};

export const ScoreboardWidget: React.FC = () => {
  const [teams, setTeams] = useState([
    {id: 't1', name: '1. Takım', score: 0},
    {id: 't2', name: '2. Takım', score: 0},
    {id: 't3', name: '3. Takım', score: 0},
  ]);

  return (
    <div className="space-y-2.5">
      {teams.map((t) => (
        <div
          key={t.id}
          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2"
        >
          <input
            type="text"
            value={t.name}
            onChange={(e) =>
              setTeams((prev) => prev.map((x) => (x.id === t.id ? {...x, name: e.target.value} : x)))
            }
            className="text-sm font-medium bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none w-32"
          />
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setTeams((prev) =>
                  prev.map((x) => (x.id === t.id ? {...x, score: Math.max(0, x.score - 1)} : x))
                )
              }
              className="p-1.5 rounded border border-slate-200 dark:border-slate-700"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="w-9 text-center font-mono tabular-nums font-bold text-base">{t.score}</span>
            <button
              type="button"
              onClick={() =>
                setTeams((prev) => prev.map((x) => (x.id === t.id ? {...x, score: x.score + 1} : x)))
              }
              className="p-1.5 rounded bg-[#0F5C6E] text-white"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ))}
      <div className="flex justify-between pt-1">
        <button
          type="button"
          onClick={() =>
            setTeams((prev) => [...prev, {id: `t_${Date.now()}`, name: `${prev.length + 1}. Takım`, score: 0}])
          }
          className="text-xs font-medium text-[#0F5C6E] dark:text-[#22A6B8] hover:underline"
        >
          + Takım Ekle
        </button>
        <button
          type="button"
          onClick={() => setTeams((prev) => prev.map((x) => ({...x, score: 0})))}
          className="text-xs text-slate-500 hover:underline"
        >
          Puanları Sıfırla
        </button>
      </div>
    </div>
  );
};

export const DiceWidget: React.FC = () => {
  const [count, setCount] = useState(2);
  const [values, setValues] = useState([3, 5]);
  const [rolling, setRolling] = useState(false);

  const roll = () => {
    setRolling(true);
    setTimeout(() => {
      setValues(Array.from({length: count}, () => Math.floor(Math.random() * 6) + 1));
      setRolling(false);
    }, 220);
  };

  return (
    <div className="space-y-4 text-center py-2">
      <div className="flex items-center justify-center gap-3">
        {values.slice(0, count).map((v, idx) => (
          <div
            key={idx}
            className={`w-16 h-16 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B111A] flex items-center justify-center text-3xl font-bold font-mono text-slate-900 dark:text-slate-100 transition-transform ${
              rolling ? 'scale-90 opacity-50' : 'scale-100'
            }`}
          >
            {v}
          </div>
        ))}
      </div>
      <div className="flex items-center justify-center gap-2">
        <select
          value={count}
          onChange={(e) => {
            const c = Number(e.target.value);
            setCount(c);
            setValues(Array.from({length: c}, () => Math.floor(Math.random() * 6) + 1));
          }}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-2.5 py-1.5 text-xs"
        >
          <option value={1}>1 Zar</option>
          <option value={2}>2 Zar</option>
          <option value={3}>3 Zar</option>
        </select>
        <button
          type="button"
          onClick={roll}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5C6E] px-4 py-1.5 text-xs font-semibold text-white"
        >
          <Dices className="w-4 h-4" /> Zar At
        </button>
      </div>
    </div>
  );
};

export const TrafficLightWidget: React.FC = () => {
  const [light, setLight] = useState<'red' | 'yellow' | 'green'>('green');
  const labels = {
    red: 'Dur · Sessizlik',
    yellow: 'Hazırlan · Alçak Ses',
    green: 'Başla · Çalışma Zamanı',
  };

  return (
    <div className="flex flex-col items-center gap-3 py-1">
      <div className="flex items-center gap-3 rounded-xl bg-slate-900 px-4 py-3">
        {(['red', 'yellow', 'green'] as const).map((colorKey) => {
          const active = light === colorKey;
          const colorCls =
            colorKey === 'red'
              ? active
                ? 'bg-red-500 shadow-[0_0_16px_rgba(239,68,68,0.8)]'
                : 'bg-red-950'
              : colorKey === 'yellow'
              ? active
                ? 'bg-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.8)]'
                : 'bg-amber-950'
              : active
              ? 'bg-emerald-500 shadow-[0_0_16px_rgba(16,185,129,0.8)]'
              : 'bg-emerald-950';
          return (
            <button
              key={colorKey}
              type="button"
              onClick={() => setLight(colorKey)}
              className={`w-11 h-11 rounded-full transition-all ${colorCls}`}
              aria-label={labels[colorKey]}
            />
          );
        })}
      </div>
      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{labels[light]}</div>
    </div>
  );
};

export const WorkSymbolsWidget: React.FC<{initialSymbol?: string}> = ({initialSymbol = 'normal'}) => {
  const [active, setActive] = useState(initialSymbol);
  const symbols = [
    {key: 'silent', label: 'Sessiz Çalışma', detail: 'Konuşmadan bireysel odaklanma'},
    {key: 'whisper', label: 'Fısıltılı Çalışma', detail: 'Sadece yanındaki arkadaşınla alçak ses'},
    {key: 'pair', label: 'Eşli Çalışma', detail: 'Sıra arkadaşı ile birlikte çözüm'},
    {key: 'group', label: 'Grup Çalışması', detail: 'Takım halinde iş birliği'},
    {key: 'normal', label: 'Sınıf Tartışması', detail: 'Parmak kaldırarak söz alma'},
  ];

  const current = symbols.find((s) => s.key === active) ?? symbols[4];

  return (
    <div className="space-y-3">
      <div className="rounded-lg bg-[#0F5C6E] text-white p-4 text-center">
        <div className="text-lg font-bold">{current.label}</div>
        <div className="text-xs text-white/85 mt-0.5">{current.detail}</div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {symbols.map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => setActive(s.key)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              active === s.key
                ? 'border-[#0F5C6E] bg-[#0F5C6E]/10 text-[#0F5C6E] dark:text-[#22A6B8]'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
};

export const QrCodeWidget: React.FC = () => {
  const [text, setText] = useState('https://eba.gov.tr');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    QRCode.toCanvas(
      canvasRef.current,
      text.trim() || 'Sınıf360',
      {width: 148, margin: 1, color: {dark: '#0F172A', light: '#FFFFFF'}},
      () => {}
    );
  }, [text]);

  return (
    <div className="space-y-2.5 flex flex-col items-center">
      <div className="p-2 rounded-lg bg-white border border-slate-200">
        <canvas ref={canvasRef} />
      </div>
      <input
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Bağlantı veya metin girin..."
        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-2.5 py-1.5 text-xs"
      />
    </div>
  );
};

export const CalculatorWidget: React.FC = () => {
  const [expr, setExpr] = useState('');
  const [display, setDisplay] = useState('0');

  const press = (val: string) => {
    if (val === 'C') {
      setExpr('');
      setDisplay('0');
      return;
    }
    if (val === '=') {
      try {
        // Safe arithmetic parser: digits, operators, decimal point only
        const clean = expr.replace(/[^0-9+\-*/.()]/g, '');
        if (!clean) return;
        const result = Function(`"use strict"; return (${clean});`)() as number;
        const formatted = Number.isFinite(result) ? String(Number(result.toFixed(6))) : 'Hata';
        setDisplay(formatted);
        setExpr(formatted === 'Hata' ? '' : formatted);
      } catch {
        setDisplay('Hata');
      }
      return;
    }
    const next = expr + val;
    setExpr(next);
    setDisplay(next);
  };

  const keys = ['7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', 'C', '0', '.', '+', '='];

  return (
    <div className="space-y-2">
      <div className="rounded-lg bg-slate-100 dark:bg-[#0B111A] px-3 py-2 text-right font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-slate-100 truncate">
        {display}
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            className={`rounded-lg py-2 text-sm font-mono font-semibold transition-colors ${
              k === '='
                ? 'col-span-4 bg-[#0F5C6E] text-white'
                : ['/', '*', '-', '+'].includes(k)
                ? 'bg-slate-200 dark:bg-slate-800 text-[#0F5C6E] dark:text-[#22A6B8]'
                : 'bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {k}
          </button>
        ))}
      </div>
    </div>
  );
};

export const LiveWidgetRenderer: React.FC<{
  type: WidgetType;
  config: Record<string, unknown>;
}> = ({type, config}) => {
  switch (type) {
    case 'clock':
      return <ClockWidget />;
    case 'timer':
      return <TimerStopwatchWidget />;
    case 'lesson_flow':
      return <LessonFlowWidget />;
    case 'goals':
    case 'tasks':
      return <GoalsWidget />;
    case 'text':
      return <TextWidget initialContent={typeof config.content === 'string' ? config.content : undefined} />;
    case 'picker':
      return <StudentPickerView compact />;
    case 'wheel':
      return <WheelWidget />;
    case 'scoreboard':
      return <ScoreboardWidget />;
    case 'dice':
      return <DiceWidget />;
    case 'traffic_light':
      return <TrafficLightWidget />;
    case 'sound_meter':
      return <SoundMeterView compact />;
    case 'work_symbols':
      return <WorkSymbolsWidget initialSymbol={typeof config.activeSymbol === 'string' ? config.activeSymbol : undefined} />;
    case 'qr_code':
      return <QrCodeWidget />;
    case 'calculator':
      return <CalculatorWidget />;
    case 'whiteboard':
      return <WhiteboardCanvas compact />;
    default:
      return null;
  }
};
