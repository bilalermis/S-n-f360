import {create} from 'zustand';
import {DEFAULT_LESSON_STAGES, type LessonStage} from '../types/models';

export type AppRoute =
  | 'dashboard'
  | 'live'
  | 'classes'
  | 'timetable'
  | 'seating'
  | 'attendance'
  | 'picker'
  | 'groups'
  | 'sound'
  | 'whiteboard'
  | 'log'
  | 'settings';

export type ViewMode = 'teacher' | 'classroom';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  undoLabel?: string;
  onUndo?: () => void;
}

export interface LessonTimerState {
  stages: LessonStage[];
  activeStageIndex: number;
  autoAdvance: boolean;
  soundAlert: boolean;
  isRunning: boolean;
  /** Remaining ms in the current stage when paused, or base remaining ms at startedAtEpoch */
  remainingMs: number;
  /** Wall-clock Date.now() when started/resumed; null when paused */
  startedAtEpoch: number | null;
  /** Total elapsed lesson ms for completed stages */
  elapsedCompletedMs: number;
  isFinished: boolean;
}

export interface DisplaySyncPayload {
  type: 'SYNC_STATE';
  viewMode: ViewMode;
  selectedClassId: string | null;
  activeRoute: AppRoute;
  timer: LessonTimerState;
  spotlightStudentName?: string | null;
  classroomBannerText?: string;
}

const SYNC_CHANNEL_NAME = 'sinif360-display-sync';

let syncChannel: BroadcastChannel | null = null;
function getSyncChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!syncChannel) {
    try {
      syncChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return syncChannel;
}

/**
 * Computes exact remaining ms for the active stage using wall-clock timestamps,
 * guaranteeing the timer NEVER drifts or breaks when navigating pages or backgrounding tabs.
 */
export function computeCurrentRemainingMs(timer: LessonTimerState, nowEpoch = Date.now()): number {
  if (!timer.isRunning || timer.startedAtEpoch === null) {
    return Math.max(0, timer.remainingMs);
  }
  const elapsed = nowEpoch - timer.startedAtEpoch;
  return Math.max(0, timer.remainingMs - elapsed);
}

interface AppStoreState {
  activeRoute: AppRoute;
  selectedClassId: string | null;
  viewMode: ViewMode;
  sidebarCollapsed: boolean;
  theme: 'light' | 'dark';
  highContrast: boolean;
  fontScale: 'normal' | 'large' | 'board';
  isLocked: boolean;
  hasPin: boolean;
  toast: ToastMessage | null;
  spotlightStudentName: string | null;
  timer: LessonTimerState;

  setRoute: (route: AppRoute) => void;
  setSelectedClassId: (classId: string | null) => void;
  setViewMode: (mode: ViewMode) => void;
  toggleViewMode: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setTheme: (theme: 'light' | 'dark') => void;
  setHighContrast: (enabled: boolean) => void;
  setFontScale: (scale: 'normal' | 'large' | 'board') => void;
  setLocked: (locked: boolean) => void;
  setHasPin: (hasPin: boolean) => void;
  showToast: (text: string, tone?: ToastMessage['tone'], undoAction?: {label: string; onUndo: () => void}) => void;
  clearToast: () => void;
  setSpotlightStudentName: (name: string | null) => void;

  // Lesson Flow Timer Actions
  setTimerStages: (stages: LessonStage[]) => void;
  startTimer: (nowEpoch?: number) => void;
  pauseTimer: (nowEpoch?: number) => void;
  resetTimer: () => void;
  selectStage: (index: number, keepRunning?: boolean, nowEpoch?: number) => void;
  setTimerAutoAdvance: (auto: boolean) => void;
  setTimerSoundAlert: (enabled: boolean) => void;
  tickTimer: (nowEpoch?: number) => {stageCompleted: boolean; lessonCompleted: boolean};
  broadcastSync: () => void;
}

function createInitialTimer(stages: LessonStage[] = DEFAULT_LESSON_STAGES): LessonTimerState {
  const firstMin = stages[0]?.minutes ?? 5;
  return {
    stages,
    activeStageIndex: 0,
    autoAdvance: true,
    soundAlert: true,
    isRunning: false,
    remainingMs: firstMin * 60 * 1000,
    startedAtEpoch: null,
    elapsedCompletedMs: 0,
    isFinished: false,
  };
}

export const useAppStore = create<AppStoreState>((set, get) => ({
  activeRoute: 'dashboard',
  selectedClassId: null,
  viewMode: 'teacher',
  sidebarCollapsed: false,
  theme: 'light',
  highContrast: false,
  fontScale: 'normal',
  isLocked: false,
  hasPin: false,
  toast: null,
  spotlightStudentName: null,
  timer: createInitialTimer(),

  setRoute: (route) => {
    set({activeRoute: route});
    get().broadcastSync();
  },

  setSelectedClassId: (classId) => {
    set({selectedClassId: classId});
    get().broadcastSync();
  },

  setViewMode: (mode) => {
    set({viewMode: mode});
    get().broadcastSync();
  },

  toggleViewMode: () => {
    const next = get().viewMode === 'teacher' ? 'classroom' : 'teacher';
    set({viewMode: next});
    get().broadcastSync();
  },

  setSidebarCollapsed: (collapsed) => set({sidebarCollapsed: collapsed}),
  setTheme: (theme) => set({theme}),
  setHighContrast: (highContrast) => set({highContrast}),
  setFontScale: (fontScale) => set({fontScale}),
  setLocked: (isLocked) => set({isLocked}),
  setHasPin: (hasPin) => set({hasPin}),

  showToast: (text, tone = 'info', undoAction) => {
    const id = `toast_${Date.now()}`;
    set({
      toast: {
        id,
        text,
        tone,
        undoLabel: undoAction?.label,
        onUndo: undoAction?.onUndo,
      },
    });
    setTimeout(() => {
      if (get().toast?.id === id) {
        set({toast: null});
      }
    }, 4500);
  },

  clearToast: () => set({toast: null}),

  setSpotlightStudentName: (name) => {
    set({spotlightStudentName: name});
    get().broadcastSync();
  },

  setTimerStages: (stages) => {
    if (stages.length === 0) return;
    set({timer: createInitialTimer(stages)});
    get().broadcastSync();
  },

  startTimer: (nowEpoch = Date.now()) => {
    const {timer} = get();
    if (timer.isRunning) return;
    const baseRemaining = timer.isFinished
      ? (timer.stages[0]?.minutes ?? 5) * 60 * 1000
      : timer.remainingMs > 0
      ? timer.remainingMs
      : (timer.stages[timer.activeStageIndex]?.minutes ?? 5) * 60 * 1000;

    set({
      timer: {
        ...timer,
        activeStageIndex: timer.isFinished ? 0 : timer.activeStageIndex,
        elapsedCompletedMs: timer.isFinished ? 0 : timer.elapsedCompletedMs,
        isFinished: false,
        isRunning: true,
        remainingMs: baseRemaining,
        startedAtEpoch: nowEpoch,
      },
    });
    get().broadcastSync();
  },

  pauseTimer: (nowEpoch = Date.now()) => {
    const {timer} = get();
    if (!timer.isRunning) return;
    const left = computeCurrentRemainingMs(timer, nowEpoch);
    set({
      timer: {
        ...timer,
        isRunning: false,
        remainingMs: left,
        startedAtEpoch: null,
      },
    });
    get().broadcastSync();
  },

  resetTimer: () => {
    const {timer} = get();
    set({timer: createInitialTimer(timer.stages)});
    get().broadcastSync();
  },

  selectStage: (index, keepRunning = false, nowEpoch = Date.now()) => {
    const {timer} = get();
    const clamped = Math.max(0, Math.min(index, timer.stages.length - 1));
    const stageMs = (timer.stages[clamped]?.minutes ?? 5) * 60 * 1000;
    const prevElapsed = timer.stages
      .slice(0, clamped)
      .reduce((sum, s) => sum + s.minutes * 60 * 1000, 0);

    set({
      timer: {
        ...timer,
        activeStageIndex: clamped,
        remainingMs: stageMs,
        elapsedCompletedMs: prevElapsed,
        isRunning: keepRunning,
        startedAtEpoch: keepRunning ? nowEpoch : null,
        isFinished: false,
      },
    });
    get().broadcastSync();
  },

  setTimerAutoAdvance: (autoAdvance) => {
    set({timer: {...get().timer, autoAdvance}});
  },

  setTimerSoundAlert: (soundAlert) => {
    set({timer: {...get().timer, soundAlert}});
  },

  tickTimer: (nowEpoch = Date.now()) => {
    const {timer} = get();
    if (!timer.isRunning || timer.startedAtEpoch === null) {
      return {stageCompleted: false, lessonCompleted: false};
    }
    const left = computeCurrentRemainingMs(timer, nowEpoch);
    if (left > 0) {
      return {stageCompleted: false, lessonCompleted: false};
    }

    const currentStageMs = (timer.stages[timer.activeStageIndex]?.minutes ?? 0) * 60 * 1000;
    const nextIdx = timer.activeStageIndex + 1;

    if (nextIdx < timer.stages.length) {
      const nextStageMs = (timer.stages[nextIdx]?.minutes ?? 5) * 60 * 1000;
      set({
        timer: {
          ...timer,
          activeStageIndex: nextIdx,
          elapsedCompletedMs: timer.elapsedCompletedMs + currentStageMs,
          remainingMs: nextStageMs,
          isRunning: timer.autoAdvance,
          startedAtEpoch: timer.autoAdvance ? nowEpoch : null,
          isFinished: false,
        },
      });
      get().broadcastSync();
      return {stageCompleted: true, lessonCompleted: false};
    }

    // Lesson finished
    set({
      timer: {
        ...timer,
        elapsedCompletedMs: timer.elapsedCompletedMs + currentStageMs,
        remainingMs: 0,
        isRunning: false,
        startedAtEpoch: null,
        isFinished: true,
      },
    });
    get().broadcastSync();
    return {stageCompleted: true, lessonCompleted: true};
  },

  broadcastSync: () => {
    const ch = getSyncChannel();
    if (!ch) return;
    const state = get();
    const payload: DisplaySyncPayload = {
      type: 'SYNC_STATE',
      viewMode: state.viewMode,
      selectedClassId: state.selectedClassId,
      activeRoute: state.activeRoute,
      timer: state.timer,
      spotlightStudentName: state.spotlightStudentName,
    };
    try {
      ch.postMessage(payload);
    } catch {
      // Ignore closed channel errors
    }
  },
}));

/**
 * Gentle Web Audio bell chime for stage/timer completion (zero external audio files needed)
 */
export function playGentleChime(): void {
  if (typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.12);
      gain.gain.setValueAtTime(0.001, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.12 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.7);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.75);
    });
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1500);
  } catch {
    // Audio playback blocked by autoplay policy
  }
}
