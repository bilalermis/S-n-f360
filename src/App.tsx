import React, {useEffect, useState} from 'react';
import {
  BookOpen,
  CalendarClock,
  ClipboardCheck,
  Eye,
  EyeOff,
  GraduationCap,
  Home,
  LayoutGrid,
  Lock,
  Menu,
  Monitor,
  Pause,
  PenTool,
  Play,
  Settings,
  Shuffle,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import {ensureBaseSettings} from './db/database';
import {
  computeCurrentRemainingMs,
  playGentleChime,
  useAppStore,
  type AppRoute,
} from './store/useAppStore';
import {OfflineIndicator, PWAInstallButton} from './components/layout/PWAComponents';
import {ScreenLockModal} from './components/layout/ScreenLockModal';
import {SecondScreenView} from './components/layout/SecondScreenView';
import {DashboardView} from './modules/dashboard/DashboardView';
import {ClassesView} from './modules/classes/ClassesView';
import {TimetableView} from './modules/timetable/TimetableView';
import {SeatingPlanView} from './modules/seating/SeatingPlanView';
import {AttendanceView} from './modules/attendance/AttendanceView';
import {StudentPickerView} from './modules/picker/StudentPickerView';
import {GroupMakerView} from './modules/groups/GroupMakerView';
import {SoundMeterView} from './modules/sound/SoundMeterView';
import {LiveLessonView} from './modules/live/LiveLessonView';
import {WhiteboardView} from './modules/whiteboard/WhiteboardView';
import {LessonLogView} from './modules/log/LessonLogView';
import {SettingsView} from './modules/settings/SettingsView';

const NAV_ITEMS: Array<{route: AppRoute; label: string; icon: React.ReactNode}> = [
  {route: 'dashboard', label: 'Ana Ekran', icon: <Home className="w-5 h-5 shrink-0" />},
  {route: 'live', label: 'Canlı Ders', icon: <Monitor className="w-5 h-5 shrink-0" />},
  {route: 'classes', label: 'Sınıflar', icon: <GraduationCap className="w-5 h-5 shrink-0" />},
  {route: 'timetable', label: 'Ders Programı', icon: <CalendarClock className="w-5 h-5 shrink-0" />},
  {route: 'seating', label: 'Oturma Planı', icon: <LayoutGrid className="w-5 h-5 shrink-0" />},
  {route: 'attendance', label: 'Yoklama', icon: <ClipboardCheck className="w-5 h-5 shrink-0" />},
  {route: 'picker', label: 'Öğrenci Seçici', icon: <Shuffle className="w-5 h-5 shrink-0" />},
  {route: 'groups', label: 'Gruplar', icon: <Users className="w-5 h-5 shrink-0" />},
  {route: 'sound', label: 'Ses Göstergesi', icon: <Volume2 className="w-5 h-5 shrink-0" />},
  {route: 'whiteboard', label: 'Yazı Tahtası', icon: <PenTool className="w-5 h-5 shrink-0" />},
  {route: 'log', label: 'Ders Günlüğü', icon: <BookOpen className="w-5 h-5 shrink-0" />},
  {route: 'settings', label: 'Ayarlar', icon: <Settings className="w-5 h-5 shrink-0" />},
];

function formatTimerShort(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  const isSecondScreen =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('display') === 'classroom';

  const activeRoute = useAppStore((s) => s.activeRoute);
  const setRoute = useAppStore((s) => s.setRoute);
  const viewMode = useAppStore((s) => s.viewMode);
  const toggleViewMode = useAppStore((s) => s.toggleViewMode);
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const setSidebarCollapsed = useAppStore((s) => s.setSidebarCollapsed);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const highContrast = useAppStore((s) => s.highContrast);
  const setHighContrast = useAppStore((s) => s.setHighContrast);
  const fontScale = useAppStore((s) => s.fontScale);
  const setFontScale = useAppStore((s) => s.setFontScale);
  const hasPin = useAppStore((s) => s.hasPin);
  const setHasPin = useAppStore((s) => s.setHasPin);
  const setLocked = useAppStore((s) => s.setLocked);
  const toast = useAppStore((s) => s.toast);
  const clearToast = useAppStore((s) => s.clearToast);
  const timer = useAppStore((s) => s.timer);
  const startTimer = useAppStore((s) => s.startTimer);
  const pauseTimer = useAppStore((s) => s.pauseTimer);
  const tickTimer = useAppStore((s) => s.tickTimer);
  const showToast = useAppStore((s) => s.showToast);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [liveRemainingMs, setLiveRemainingMs] = useState(() => computeCurrentRemainingMs(timer));

  // Bootstrap settings from IndexedDB
  useEffect(() => {
    void ensureBaseSettings()
      .then((s) => {
        setTheme(s.theme);
        setHighContrast(s.highContrast);
        setFontScale(s.fontScale);
        setHasPin(Boolean(s.pinHash));
      })
      .catch(() => {
        // Ignore storage initialization errors on restricted private browsers
      });
  }, [setTheme, setHighContrast, setFontScale, setHasPin]);

  // Apply theme, high contrast, and font scale classes to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.classList.toggle('high-contrast', highContrast);
    root.classList.remove('font-scale-large', 'font-scale-board');
    if (fontScale === 'large') root.classList.add('font-scale-large');
    if (fontScale === 'board') root.classList.add('font-scale-board');
  }, [theme, highContrast, fontScale]);

  // Global persistent wall-clock timer engine (never resets across route changes!)
  useEffect(() => {
    setLiveRemainingMs(computeCurrentRemainingMs(timer));
    const id = window.setInterval(() => {
      const state = useAppStore.getState();
      if (state.timer.isRunning) {
        const res = state.tickTimer(Date.now());
        if (res.stageCompleted) {
          if (state.timer.soundAlert) playGentleChime();
          const msg = res.lessonCompleted
            ? 'Ders süresi tamamlandı! Ders günlüğünü kaydetmeyi unutmayın.'
            : `Yeni aşamaya geçildi: ${useAppStore.getState().timer.stages[useAppStore.getState().timer.activeStageIndex]?.title ?? ''}`;
          state.showToast(msg, 'info');
        }
      }
      setLiveRemainingMs(computeCurrentRemainingMs(useAppStore.getState().timer));
    }, 300);
    return () => window.clearInterval(id);
  }, [timer.isRunning, timer.activeStageIndex, tickTimer]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        toggleViewMode();
        showToast(
          useAppStore.getState().viewMode === 'classroom'
            ? 'Sınıf Modu etkinleştirildi — Kişisel veriler gizlendi.'
            : 'Öğretmen Moduna dönüldü.',
          'info'
        );
      } else if (e.altKey) {
        if (e.key === '1') setRoute('dashboard');
        if (e.key === '2') setRoute('live');
        if (e.key === '3') setRoute('attendance');
        if (e.key === '4') setRoute('seating');
        if (e.key === '5') setRoute('picker');
        if (e.key.toLowerCase() === 'l' && hasPin) setLocked(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleViewMode, setRoute, hasPin, setLocked, showToast]);

  if (isSecondScreen) {
    return <SecondScreenView />;
  }

  const activeNav = NAV_ITEMS.find((n) => n.route === activeRoute) ?? NAV_ITEMS[0];
  const currentStage = timer.stages[timer.activeStageIndex];

  const renderPage = () => {
    switch (activeRoute) {
      case 'dashboard':
        return <DashboardView />;
      case 'live':
        return <LiveLessonView />;
      case 'classes':
        return <ClassesView />;
      case 'timetable':
        return <TimetableView />;
      case 'seating':
        return <SeatingPlanView />;
      case 'attendance':
        return <AttendanceView />;
      case 'picker':
        return <StudentPickerView />;
      case 'groups':
        return <GroupMakerView />;
      case 'sound':
        return <SoundMeterView />;
      case 'whiteboard':
        return <WhiteboardView />;
      case 'log':
        return <LessonLogView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <div className="min-h-screen flex bg-[#F7F8FA] dark:bg-[#0B111A] text-[#111827] dark:text-[#F1F5F9]">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C28] transition-all duration-200 ${
          sidebarCollapsed ? 'w-[76px]' : 'w-[248px]'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setRoute('dashboard')}
              className="text-lg font-display font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
            >
              Sınıf360
            </button>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            title={sidebarCollapsed ? 'Menüyü genişlet' : 'Menüyü daralt'}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 mx-auto lg:mx-0"
            aria-label="Kenar menüsünü aç veya gizle"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const active = item.route === activeRoute;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => setRoute(item.route)}
                title={sidebarCollapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors min-h-[42px] whitespace-nowrap ${
                  active
                    ? 'bg-[#0F5C6E] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
              >
                {item.icon}
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Bottom Mode & Lock Actions */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          {!sidebarCollapsed && <PWAInstallButton />}
          {hasPin && (
            <button
              type="button"
              onClick={() => setLocked(true)}
              title="Öğretmen Ekranını Kilitle (Alt+L)"
              className={`w-full flex items-center gap-2.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 ${
                sidebarCollapsed ? 'justify-center px-0' : ''
              }`}
            >
              <Lock className="w-4 h-4 shrink-0" />
              {!sidebarCollapsed && <span>Ekranı Kilitle</span>}
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-64 max-w-[80vw] bg-white dark:bg-[#131C28] h-full flex flex-col border-r border-slate-200 dark:border-slate-800">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="text-lg font-display font-bold">Sınıf360</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-2 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const active = item.route === activeRoute;
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => {
                      setRoute(item.route);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium min-h-[44px] ${
                      active
                        ? 'bg-[#0F5C6E] text-white'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Single-Row Top Bar */}
        <header className="h-16 shrink-0 bg-white dark:bg-[#131C28] border-b border-slate-200 dark:border-slate-800 px-4 lg:px-8 flex items-center justify-between gap-4">
          {/* Left: Mobile Menu + Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Menüyü aç"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 truncate">
              <span className="font-display font-bold text-slate-900 dark:text-slate-100 lg:hidden">Sınıf360</span>
              <span className="lg:hidden">/</span>
              <span className="font-medium text-slate-900 dark:text-slate-100 truncate">{activeNav.label}</span>
            </div>
          </div>

          {/* Center: Live Persistent Lesson Timer Strip (when running or on non-live pages) */}
          <div className="hidden md:flex items-center gap-3 text-xs">
            <span className="text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
              {currentStage?.title ?? 'Ders Sayacı'}
            </span>
            <span className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-slate-100">
              {formatTimerShort(liveRemainingMs)}
            </span>
            <button
              type="button"
              onClick={() => (timer.isRunning ? pauseTimer() : startTimer())}
              title={timer.isRunning ? 'Sayacı duraklat' : 'Sayacı başlat'}
              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              {timer.isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            </button>
          </div>

          {/* Right: Single Primary Mode Toggle (Teacher vs Classroom) */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                toggleViewMode();
                showToast(
                  useAppStore.getState().viewMode === 'classroom'
                    ? 'Sınıf Modu açık — Özel öğrenci ve öğretmen kayıtları gizlendi.'
                    : 'Öğretmen Modu açık.',
                  'info'
                );
              }}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
                viewMode === 'classroom'
                  ? 'bg-[#0F5C6E] text-white'
                  : 'border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
              title="Öğretmen / Sınıf Modu Değiştir (F2)"
            >
              {viewMode === 'classroom' ? (
                <>
                  <EyeOff className="w-4 h-4" />
                  <span>Sınıf Modu</span>
                </>
              ) : (
                <>
                  <Eye className="w-4 h-4" />
                  <span>Öğretmen Modu</span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* Active View Canvas */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          {renderPage()}
        </main>
      </div>

      {/* Toast Notification with Optional Undo */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 max-w-md rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-3 text-sm shadow-lg flex items-center gap-3"
        >
          <span className="flex-1">{toast.text}</span>
          {toast.onUndo && toast.undoLabel && (
            <button
              type="button"
              onClick={() => {
                toast.onUndo?.();
                clearToast();
              }}
              className="text-xs font-semibold underline shrink-0"
            >
              {toast.undoLabel}
            </button>
          )}
          <button type="button" onClick={clearToast} className="opacity-70 hover:opacity-100" aria-label="Bildirimi kapat">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <OfflineIndicator />
      <ScreenLockModal />
    </div>
  );
}
