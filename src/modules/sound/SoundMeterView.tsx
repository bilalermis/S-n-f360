import React, {useEffect, useRef, useState} from 'react';
import {Mic, MicOff, ShieldCheck, Sliders, Volume2} from 'lucide-react';
import type {SoundMode} from '../../types/models';
import {evaluateSoundLevel, SOUND_MODE_PRESETS, type SoundZone} from './soundEngine';

export const SoundMeterView: React.FC<{compact?: boolean}> = ({compact = false}) => {
  const [mode, setMode] = useState<SoundMode>('normal');
  const preset = SOUND_MODE_PRESETS.find((p) => p.key === mode) ?? SOUND_MODE_PRESETS[3];

  const [sensitivity, setSensitivity] = useState(1.4);
  const [alertThreshold, setAlertThreshold] = useState(preset.alertThreshold);
  const [warningThreshold, setWarningThreshold] = useState(preset.warningThreshold);
  const [sustainedSeconds, setSustainedSeconds] = useState(3);

  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [manualMode, setManualMode] = useState(false);
  const [manualSliderLevel, setManualSliderLevel] = useState(28);

  const [level, setLevel] = useState(0);
  const [zone, setZone] = useState<SoundZone>('green');
  const [zoneLabel, setZoneLabel] = useState('Uygun Ses Düzeyi');
  const [gentleAlert, setGentleAlert] = useState(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const exceedingSinceRef = useRef<number | null>(null);
  const smoothedRef = useRef<number>(0);

  const settingsRef = useRef({sensitivity, warningThreshold, alertThreshold, sustainedSeconds});
  useEffect(() => {
    settingsRef.current = {sensitivity, warningThreshold, alertThreshold, sustainedSeconds};
  }, [sensitivity, warningThreshold, alertThreshold, sustainedSeconds]);

  const handleModeSelect = (nextMode: SoundMode) => {
    setMode(nextMode);
    const p = SOUND_MODE_PRESETS.find((x) => x.key === nextMode);
    if (p) {
      setWarningThreshold(p.warningThreshold);
      setAlertThreshold(p.alertThreshold);
    }
  };

  const stopMicrophone = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    exceedingSinceRef.current = null;
    smoothedRef.current = 0;
    setMicActive(false);
    setLevel(0);
    setZone('green');
    setZoneLabel('Uygun Ses Düzeyi');
    setGentleAlert(false);
  };

  const startMicrophone = async () => {
    setMicError(null);
    setManualMode(false);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicError('Tarayıcı mikrofon erişimini desteklemiyor veya güvenli bağlam (HTTPS/localhost) gerekli. Manuel modu kullanabilirsiniz.');
      setManualMode(true);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: false,
          autoGainControl: false,
        },
        video: false,
      });
      streamRef.current = stream;

      const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);

      const data = new Uint8Array(analyser.fftSize);
      setMicActive(true);

      const sampleLoop = () => {
        analyser.getByteTimeDomainData(data);
        let sumSquares = 0;
        for (let i = 0; i < data.length; i++) {
          const normalized = (data[i] - 128) / 128;
          sumSquares += normalized * normalized;
        }
        const rms = Math.sqrt(sumSquares / data.length);
        const rawRelative = Math.min(100, Math.round(rms * 260 * settingsRef.current.sensitivity));
        // Smooth sudden spikes slightly
        smoothedRef.current = smoothedRef.current * 0.72 + rawRelative * 0.28;
        const displayLevel = Math.round(smoothedRef.current);

        const evaluation = evaluateSoundLevel({
          relativeLevel: displayLevel,
          warningThreshold: settingsRef.current.warningThreshold,
          alertThreshold: settingsRef.current.alertThreshold,
          sustainedDurationMs: settingsRef.current.sustainedSeconds * 1000,
          previousExceedingSinceMs: exceedingSinceRef.current,
          nowMs: Date.now(),
        });

        exceedingSinceRef.current = evaluation.exceedingSinceMs;
        setLevel(displayLevel);
        setZone(evaluation.zone);
        setZoneLabel(evaluation.zoneLabel);
        setGentleAlert(evaluation.gentleAlertActive);

        rafRef.current = requestAnimationFrame(sampleLoop);
      };

      rafRef.current = requestAnimationFrame(sampleLoop);
    } catch {
      setMicError(
        'Mikrofon izni reddedildi veya cihaz bulunamadı. Aşağıdaki manuel seviye göstergesi ile sınıf görselini kullanmaya devam edebilirsiniz.'
      );
      setManualMode(true);
    }
  };

  // Evaluate manual fallback slider with the same sustained threshold logic
  useEffect(() => {
    if (!manualMode) return;
    const id = window.setInterval(() => {
      const evaluation = evaluateSoundLevel({
        relativeLevel: manualSliderLevel,
        warningThreshold,
        alertThreshold,
        sustainedDurationMs: sustainedSeconds * 1000,
        previousExceedingSinceMs: exceedingSinceRef.current,
        nowMs: Date.now(),
      });
      exceedingSinceRef.current = evaluation.exceedingSinceMs;
      setLevel(manualSliderLevel);
      setZone(evaluation.zone);
      setZoneLabel(evaluation.zoneLabel);
      setGentleAlert(evaluation.gentleAlertActive);
    }, 200);
    return () => window.clearInterval(id);
  }, [manualMode, manualSliderLevel, warningThreshold, alertThreshold, sustainedSeconds]);

  // Always release microphone immediately on unmount
  useEffect(() => {
    return () => {
      stopMicrophone();
    };
  }, []);

  const barColor =
    zone === 'red'
      ? 'bg-red-600'
      : zone === 'yellow'
      ? 'bg-amber-500'
      : 'bg-emerald-600';

  const statusTextColor =
    zone === 'red'
      ? 'text-red-700 dark:text-red-400'
      : zone === 'yellow'
      ? 'text-amber-700 dark:text-amber-400'
      : 'text-emerald-700 dark:text-emerald-400';

  if (compact) {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className={`text-sm font-semibold ${statusTextColor}`}>{zoneLabel}</span>
          <span className="font-mono tabular-nums text-sm font-bold text-slate-800 dark:text-slate-100">
            {level}/100
          </span>
        </div>

        <div className="relative h-5 rounded-md bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full transition-all duration-150 ${barColor}`}
            style={{width: `${level}%`}}
          />
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-slate-900/50 dark:bg-white/60"
            style={{left: `${alertThreshold}%`}}
            title={`Uyarı eşiği: ${alertThreshold}`}
          />
        </div>

        {gentleAlert && (
          <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 px-3 py-2 text-xs font-medium text-amber-900 dark:text-amber-200">
            Sınıf sesi {sustainedSeconds} saniyedir hedefin üzerinde. Daha sakin bir tonda devam edelim.
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          {micActive ? (
            <button
              type="button"
              onClick={stopMicrophone}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 dark:border-red-800 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-400"
            >
              <MicOff className="w-3.5 h-3.5" /> Durdur
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startMicrophone()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5C6E] px-3 py-1.5 text-xs font-medium text-white"
            >
              <Mic className="w-3.5 h-3.5" /> Mikrofonu Aç
            </button>
          )}
          <select
            value={mode}
            onChange={(e) => handleModeSelect(e.target.value as SoundMode)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-2 py-1 text-xs"
          >
            {SOUND_MODE_PRESETS.map((p) => (
              <option key={p.key} value={p.key}>{p.label}</option>
            ))}
          </select>
        </div>

        {manualMode && (
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-500">
              <span>Manuel Seviye</span>
              <span className="font-mono">{manualSliderLevel}</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={manualSliderLevel}
              onChange={(e) => setManualSliderLevel(Number(e.target.value))}
              className="w-full accent-[#0F5C6E]"
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Sınıf Ses Seviyesi Göstergesi
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Mikrofondan gelen anlık göreli ses yoğunluğunu görselleştirir. Ses kaydı yapılmaz ve dışarıya aktarılmaz.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (micActive) stopMicrophone();
              setManualMode((v) => !v);
            }}
            className={`rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors min-h-[42px] ${
              manualMode
                ? 'border-[#0F5C6E] text-[#0F5C6E] dark:text-[#22A6B8] bg-[#0F5C6E]/8'
                : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            {manualMode ? 'Manuel Mod Etkin' : 'Manuel Mod'}
          </button>

          {micActive ? (
            <button
              type="button"
              onClick={stopMicrophone}
              className="inline-flex items-center gap-2 rounded-lg bg-red-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-800 min-h-[42px]"
            >
              <MicOff className="w-4 h-4" />
              <span>Mikrofonu Kapat</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startMicrophone()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F5C6E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0B4654] min-h-[42px]"
            >
              <Mic className="w-4 h-4" />
              <span>Mikrofonu Başlat</span>
            </button>
          )}
        </div>
      </div>

      {micError && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 p-4 text-sm text-amber-900 dark:text-amber-200">
          {micError}
        </div>
      )}

      {/* Working Mode Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {SOUND_MODE_PRESETS.map((p) => {
          const active = p.key === mode;
          return (
            <button
              key={p.key}
              type="button"
              onClick={() => handleModeSelect(p.key)}
              className={`rounded-xl border p-4 text-left transition-colors ${
                active
                  ? 'border-[#0F5C6E] bg-[#0F5C6E] text-white'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C28] hover:border-[#0F5C6E]'
              }`}
            >
              <div className="text-sm font-semibold">{p.label}</div>
              <div className={`text-xs mt-1 ${active ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'}`}>
                {p.description}
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Visual Gauge */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-8 space-y-6">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Göreli Ses Seviyesi (Kalibresiz · 0–100)
              </div>
              <div className={`text-2xl lg:text-3xl font-bold mt-1 ${statusTextColor}`}>
                {zoneLabel}
              </div>
            </div>
            <div className="text-5xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {level}
              <span className="text-lg font-normal text-slate-400"> / 100</span>
            </div>
          </div>

          {/* Segmented 20-bar Visual Meter */}
          <div className="grid grid-cols-20 gap-1.5 h-32 items-end pt-4">
            {Array.from({length: 20}).map((_, idx) => {
              const stepVal = (idx + 1) * 5;
              const isLit = level >= stepVal - 2;
              const segColor =
                stepVal >= alertThreshold
                  ? 'bg-red-600'
                  : stepVal >= warningThreshold
                  ? 'bg-amber-500'
                  : 'bg-emerald-600';
              return (
                <div
                  key={idx}
                  className={`rounded-t-md transition-all duration-100 ${
                    isLit ? segColor : 'bg-slate-100 dark:bg-slate-800'
                  }`}
                  style={{height: `${28 + idx * 3.6}%`}}
                />
              );
            })}
          </div>

          {/* Threshold Legend */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-emerald-600" />
              Yeşil: Uygun (0–{warningThreshold - 1})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-amber-500" />
              Sarı: Yükseliyor ({warningThreshold}–{alertThreshold - 1})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-red-600" />
              Kırmızı: Eşik Üstü ({alertThreshold}+)
            </span>
          </div>

          {/* Gentle Sustained Alert Banner */}
          {gentleAlert && (
            <div
              role="alert"
              className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 p-4 flex items-center gap-3 text-amber-900 dark:text-amber-100"
            >
              <Volume2 className="w-6 h-6 shrink-0 text-amber-600 dark:text-amber-400" />
              <div>
                <div className="font-semibold text-base">Nazik Hatırlatma: Ses Seviyesini Biraz Azaltalım</div>
                <div className="text-xs opacity-85 mt-0.5">
                  Ses düzeyi {sustainedSeconds} saniye boyunca seçili &ldquo;{preset.label}&rdquo; eşiğinin üzerinde kaldı.
                </div>
              </div>
            </div>
          )}

          {manualMode && (
            <div className="rounded-lg bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-800 p-4 space-y-2">
              <div className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                <span>Manuel Ses Seviyesi Göstergesi (Donanımsız Kullanım)</span>
                <span className="font-mono tabular-nums">{manualSliderLevel} / 100</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={manualSliderLevel}
                onChange={(e) => setManualSliderLevel(Number(e.target.value))}
                className="w-full accent-[#0F5C6E]"
              />
            </div>
          )}
        </div>

        {/* Calibration Controls */}
        <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
            <Sliders className="w-4 h-4 text-[#0F5C6E] dark:text-[#22A6B8]" />
            <span>Hassasiyet ve Eşik Ayarları</span>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-600 dark:text-slate-300">Mikrofon Hassasiyeti</span>
              <span className="font-mono tabular-nums font-medium">{sensitivity.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={3.0}
              step={0.1}
              value={sensitivity}
              onChange={(e) => setSensitivity(Number(e.target.value))}
              className="w-full accent-[#0F5C6E]"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-600 dark:text-slate-300">Sarı (Yükseliyor) Eşiği</span>
              <span className="font-mono tabular-nums font-medium">{warningThreshold}</span>
            </div>
            <input
              type="range"
              min={10}
              max={alertThreshold - 5}
              value={warningThreshold}
              onChange={(e) => setWarningThreshold(Number(e.target.value))}
              className="w-full accent-amber-500"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-600 dark:text-slate-300">Kırmızı (Uyarı) Eşiği</span>
              <span className="font-mono tabular-nums font-medium">{alertThreshold}</span>
            </div>
            <input
              type="range"
              min={warningThreshold + 5}
              max={95}
              value={alertThreshold}
              onChange={(e) => setAlertThreshold(Number(e.target.value))}
              className="w-full accent-red-600"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-600 dark:text-slate-300">Sürekli Aşım Uyarı Süresi</span>
              <span className="font-mono tabular-nums font-medium">{sustainedSeconds} sn</span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              value={sustainedSeconds}
              onChange={(e) => setSustainedSeconds(Number(e.target.value))}
              className="w-full accent-[#0F5C6E]"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Anlık yüksek seslerde hemen uyarı verilmez; yalnızca ses bu süre boyunca eşiği aşarsa nazik bildirim
              görünür.
            </p>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700 dark:text-emerald-400" />
            <p>
              KVKK Güvencesi: Mikrofon yalnızca bu araç açıkken etkinleşir. Ses kaydı tutulmaz, konuşma metne
              dönüştürülmez ve harici sunucuya veri gönderilmez.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
