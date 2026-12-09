import type {SoundMode} from '../../types/models';

export interface SoundModePreset {
  key: SoundMode;
  label: string;
  description: string;
  warningThreshold: number; // 0..100 relative
  alertThreshold: number; // 0..100 relative
}

export const SOUND_MODE_PRESETS: SoundModePreset[] = [
  {
    key: 'silent',
    label: 'Sessiz Çalışma',
    description: 'Bireysel okuma ve sınav için düşük ses eşiği',
    warningThreshold: 22,
    alertThreshold: 36,
  },
  {
    key: 'whisper',
    label: 'Fısıltılı Çalışma',
    description: 'İkili çalışma ve alçak sesle paylaşım',
    warningThreshold: 36,
    alertThreshold: 52,
  },
  {
    key: 'group',
    label: 'Grup Çalışması',
    description: 'Takım içi tartışma ve iş birliği',
    warningThreshold: 54,
    alertThreshold: 72,
  },
  {
    key: 'normal',
    label: 'Normal Ders',
    description: 'Sınıf içi soru-cevap ve ders anlatımı',
    warningThreshold: 48,
    alertThreshold: 66,
  },
  {
    key: 'free',
    label: 'Serbest Etkinlik',
    description: 'Yüksek etkileşimli atölye ve oyun etkinliği',
    warningThreshold: 68,
    alertThreshold: 84,
  },
];

export type SoundZone = 'green' | 'yellow' | 'red';

export interface SoundAlertEvaluation {
  zone: SoundZone;
  zoneLabel: string;
  exceedingSinceMs: number | null;
  gentleAlertActive: boolean;
}

/**
 * Computes relative sound zone and sustained exceedance alert (hysteresis).
 * Prevents instant jarring warnings on brief sounds (e.g. a cough or dropped book).
 */
export function evaluateSoundLevel(params: {
  relativeLevel: number;
  warningThreshold: number;
  alertThreshold: number;
  sustainedDurationMs: number;
  previousExceedingSinceMs: number | null;
  nowMs: number;
}): SoundAlertEvaluation {
  const {
    relativeLevel,
    warningThreshold,
    alertThreshold,
    sustainedDurationMs,
    previousExceedingSinceMs,
    nowMs,
  } = params;

  let zone: SoundZone = 'green';
  let zoneLabel = 'Uygun Ses Düzeyi';

  if (relativeLevel >= alertThreshold) {
    zone = 'red';
    zoneLabel = 'Ses Yüksek — Biraz Kısalım';
  } else if (relativeLevel >= warningThreshold) {
    zone = 'yellow';
    zoneLabel = 'Ses Yükseliyor';
  }

  let exceedingSinceMs = previousExceedingSinceMs;
  if (relativeLevel >= alertThreshold) {
    if (exceedingSinceMs === null) {
      exceedingSinceMs = nowMs;
    }
  } else {
    exceedingSinceMs = null;
  }

  const gentleAlertActive =
    exceedingSinceMs !== null && nowMs - exceedingSinceMs >= sustainedDurationMs;

  return {
    zone,
    zoneLabel,
    exceedingSinceMs,
    gentleAlertActive,
  };
}
