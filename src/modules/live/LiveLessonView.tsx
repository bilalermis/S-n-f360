import React, {useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {
  ArrowLeft,
  ArrowRight,
  Maximize2,
  Minimize2,
  Plus,
  Save,
  X,
} from 'lucide-react';
import {createId, db, nowIso} from '../../db/database';
import type {BoardLayout, BoardWidgetInstance, WidgetType} from '../../types/models';
import {BUILTIN_BOARD_TEMPLATES} from './boardTemplates';
import {LiveWidgetRenderer} from './LiveWidgets';
import {useAppStore} from '../../store/useAppStore';

const WIDGET_CATALOG: Array<{type: WidgetType; label: string; defaultW: number}> = [
  {type: 'timer', label: 'Ders Sayacı & Kronometre', defaultW: 4},
  {type: 'clock', label: 'Dijital & Analog Saat', defaultW: 4},
  {type: 'lesson_flow', label: 'Akıllı Ders Akışı', defaultW: 6},
  {type: 'goals', label: 'Ders Hedefleri', defaultW: 4},
  {type: 'text', label: 'Metin Kutusu', defaultW: 6},
  {type: 'picker', label: 'Öğrenci Seçici', defaultW: 4},
  {type: 'wheel', label: 'Rastgele Soru Çarkı', defaultW: 4},
  {type: 'scoreboard', label: 'Takım Puan Tablosu', defaultW: 4},
  {type: 'dice', label: 'Dijital Zar', defaultW: 4},
  {type: 'traffic_light', label: 'Trafik Işığı', defaultW: 4},
  {type: 'sound_meter', label: 'Ses Göstergesi', defaultW: 4},
  {type: 'work_symbols', label: 'Çalışma Sembolleri', defaultW: 6},
  {type: 'qr_code', label: 'QR Kod Oluşturucu', defaultW: 4},
  {type: 'calculator', label: 'Hesap Makinesi', defaultW: 4},
  {type: 'tasks', label: 'Günlük Görevler', defaultW: 4},
  {type: 'whiteboard', label: 'Mini Yazı Tahtası', defaultW: 12},
];

function instantiateTemplate(key: string): BoardWidgetInstance[] {
  const tpl = BUILTIN_BOARD_TEMPLATES.find((t) => t.key === key) ?? BUILTIN_BOARD_TEMPLATES[0];
  return tpl.widgets.map((w, idx) => ({
    ...w,
    id: `w_${tpl.key}_${idx}_${Date.now()}`,
  }));
}

export const LiveLessonView: React.FC = () => {
  const showToast = useAppStore((s) => s.showToast);
  const selectedClassId = useAppStore((s) => s.selectedClassId);

  const [widgets, setWidgets] = useState<BoardWidgetInstance[]>(() => instantiateTemplate('normal_lesson'));
  const [activeTemplateKey, setActiveTemplateKey] = useState<string>('normal_lesson');
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [customLayoutName, setCustomLayoutName] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [draggedWidgetId, setDraggedWidgetId] = useState<string | null>(null);

  const savedLayouts = useLiveQuery(() => db.boardLayouts.orderBy('updatedAt').reverse().toArray(), []) ?? [];
  const activeClass = useLiveQuery(
    async () => (selectedClassId ? db.classes.get(selectedClassId) : undefined),
    [selectedClassId]
  );

  const lastSession = useLiveQuery(
    async () =>
      selectedClassId
        ? db.lessonSessions
            .where('classId')
            .equals(selectedClassId)
            .reverse()
            .first()
        : undefined,
    [selectedClassId]
  );

  const handleApplyBuiltIn = (key: string) => {
    setActiveTemplateKey(key);
    setWidgets(instantiateTemplate(key));
  };

  const handleApplyCustom = (layout: BoardLayout) => {
    setActiveTemplateKey(layout.id);
    setWidgets(layout.widgets.map((w) => ({...w})));
    showToast(`"${layout.name}" şablonu yüklendi.`, 'info');
  };

  const handleAddWidget = (type: WidgetType, label: string, defaultW: number) => {
    setWidgets((prev) => [
      ...prev,
      {
        id: createId('w'),
        type,
        title: label,
        x: 1,
        y: prev.length + 1,
        w: defaultW,
        h: 4,
        zIndex: prev.length + 1,
        config: {},
      },
    ]);
    setShowAddMenu(false);
  };

  const handleRemoveWidget = (id: string) => {
    setWidgets((prev) => prev.filter((w) => w.id !== id));
  };

  const handleCycleWidth = (id: string) => {
    setWidgets((prev) =>
      prev.map((w) => {
        if (w.id !== id) return w;
        const nextW = w.w <= 4 ? 6 : w.w <= 6 ? 12 : 4;
        return {...w, w: nextW};
      })
    );
  };

  const handleMoveWidget = (id: string, dir: -1 | 1) => {
    setWidgets((prev) => {
      const idx = prev.findIndex((w) => w.id === id);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= prev.length) return prev;
      const copy = prev.slice();
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy;
    });
  };

  const handleDropSwap = (targetId: string) => {
    if (!draggedWidgetId || draggedWidgetId === targetId) return;
    setWidgets((prev) => {
      const fromIdx = prev.findIndex((w) => w.id === draggedWidgetId);
      const toIdx = prev.findIndex((w) => w.id === targetId);
      if (fromIdx < 0 || toIdx < 0) return prev;
      const copy = prev.slice();
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return copy;
    });
    setDraggedWidgetId(null);
  };

  const handleSaveCustomTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customLayoutName.trim()) return;
    const ts = nowIso();
    await db.boardLayouts.add({
      id: createId('layout'),
      name: customLayoutName.trim(),
      isTemplate: true,
      widgets,
      createdAt: ts,
      updatedAt: ts,
    });
    setCustomLayoutName('');
    setShowSaveForm(false);
    showToast('Ekran düzeni özel şablon olarak kaydedildi.', 'success');
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Fullscreen restricted inside sandboxed iframes
      setIsFullscreen((v) => !v);
    }
  };

  const colSpanClass = (w: number) => {
    if (w >= 10) return 'lg:col-span-12';
    if (w >= 6) return 'lg:col-span-6';
    return 'lg:col-span-4';
  };

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Canlı Ders Ekranı{activeClass ? ` · ${activeClass.name}` : ''}
            </h1>
            {lastSession && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Önceki dersten: {lastSession.topic} ({lastSession.pageOrActivity || 'Kayıtlı'})
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Template Selector */}
          <select
            value={activeTemplateKey}
            onChange={(e) => {
              const val = e.target.value;
              const custom = savedLayouts.find((l) => l.id === val);
              if (custom) {
                handleApplyCustom(custom);
              } else {
                handleApplyBuiltIn(val);
              }
            }}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2 text-xs font-medium min-h-[38px]"
            aria-label="Ekran şablonu seç"
          >
            <optgroup label="Hazır Ders Şablonları (10)">
              {BUILTIN_BOARD_TEMPLATES.map((t) => (
                <option key={t.key} value={t.key}>{t.name}</option>
              ))}
            </optgroup>
            {savedLayouts.length > 0 && (
              <optgroup label="Kaydedilmiş Şablonlarım">
                {savedLayouts.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </optgroup>
            )}
          </select>

          <button
            type="button"
            onClick={() => setShowAddMenu((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5C6E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B4654] min-h-[38px]"
          >
            <Plus className="w-4 h-4" />
            <span>Araç Ekle</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSaveForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px]"
          >
            <Save className="w-4 h-4" />
            <span>Şablon Kaydet</span>
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            title="Tam Ekran"
            className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px]"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Save Custom Template Bar */}
      {showSaveForm && (
        <form
          onSubmit={handleSaveCustomTemplate}
          className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center gap-3"
        >
          <input
            type="text"
            required
            value={customLayoutName}
            onChange={(e) => setCustomLayoutName(e.target.value)}
            placeholder="Özel şablon adı (Örn: Fen Deney Ekranım)"
            className="flex-1 min-w-[220px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2 text-sm"
          />
          <button type="submit" className="rounded-lg bg-[#0F5C6E] px-4 py-2 text-sm font-medium text-white">
            Kaydet
          </button>
          <button
            type="button"
            onClick={() => setShowSaveForm(false)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm"
          >
            İptal
          </button>
        </form>
      )}

      {/* Widget Catalog Drawer */}
      {showAddMenu && (
        <div className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Canlı Ders Ekranına Araç Ekle
            </h2>
            <button type="button" onClick={() => setShowAddMenu(false)} className="p-1 text-slate-500">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
            {WIDGET_CATALOG.map((item) => (
              <button
                key={item.type}
                type="button"
                onClick={() => handleAddWidget(item.type, item.label, item.defaultW)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2.5 text-xs font-medium text-left text-slate-800 dark:text-slate-200 hover:border-[#0F5C6E] hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Draggable / Resizable Modular Widget Board */}
      {widgets.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-[#131C28] border border-dashed border-slate-300 dark:border-slate-700 p-12 text-center space-y-3">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Canlı ders ekranınız boş. Yukarıdan hazır bir şablon seçin veya yeni araç ekleyin.
          </p>
          <button
            type="button"
            onClick={() => setShowAddMenu(true)}
            className="rounded-lg bg-[#0F5C6E] px-4 py-2 text-sm font-medium text-white"
          >
            Araç Ekle
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {widgets.map((widget, idx) => (
            <div
              key={widget.id}
              draggable
              onDragStart={() => setDraggedWidgetId(widget.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDropSwap(widget.id)}
              className={`${colSpanClass(widget.w)} rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 overflow-hidden`}
            >
              {/* Widget Drag Header */}
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F1722] flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {widget.title}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMoveWidget(widget.id, -1)}
                    title="Sola taşı"
                    className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 disabled:opacity-30"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === widgets.length - 1}
                    onClick={() => handleMoveWidget(widget.id, 1)}
                    title="Sağa taşı"
                    className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 disabled:opacity-30"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCycleWidth(widget.id)}
                    title="Genişliği değiştir (1/3 · 1/2 · Tam)"
                    className="px-1.5 py-0.5 rounded text-[11px] font-mono text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700"
                  >
                    {widget.w >= 10 ? 'Tam' : widget.w >= 6 ? '1/2' : '1/3'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveWidget(widget.id)}
                    title="Aracı kaldır"
                    className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-950/30 text-slate-400 hover:text-red-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Widget Body */}
              <div className="p-4">
                <LiveWidgetRenderer type={widget.type} config={widget.config} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
