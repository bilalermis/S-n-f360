import React, {useEffect, useRef, useState} from 'react';
import {
  ArrowUpRight,
  Circle,
  Download,
  Eraser,
  Eye,
  EyeOff,
  Highlighter,
  PenTool,
  Plus,
  Redo2,
  Save,
  Square,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react';
import {createId, db, nowIso, todayDateString} from '../../db/database';
import {useAppStore} from '../../store/useAppStore';

type DrawTool = 'pen' | 'highlighter' | 'eraser' | 'rect' | 'circle' | 'arrow' | 'text';
type PaperBg = 'blank' | 'grid' | 'lined';

interface PageState {
  id: string;
  history: string[]; // dataURL snapshots
  historyIndex: number;
}

const PEN_COLORS = ['#111827', '#0F5C6E', '#DC2626', '#2563EB', '#15803D', '#D97706', '#7C3AED'];

export const WhiteboardCanvas: React.FC<{compact?: boolean}> = ({compact = false}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selectedClassId = useAppStore((s) => s.selectedClassId);
  const showToast = useAppStore((s) => s.showToast);

  const [tool, setTool] = useState<DrawTool>('pen');
  const [color, setColor] = useState('#111827');
  const [lineWidth, setLineWidth] = useState(4);
  const [paperBg, setPaperBg] = useState<PaperBg>('blank');
  const [curtainEnabled, setCurtainEnabled] = useState(false);
  const [curtainHeightPct, setCurtainHeightPct] = useState(50);

  const [pages, setPages] = useState<PageState[]>([{id: 'p1', history: [], historyIndex: -1}]);
  const [activePageIdx, setActivePageIdx] = useState(0);

  const isDrawingRef = useRef(false);
  const startPosRef = useRef<{x: number; y: number}>({x: 0, y: 0});
  const preShapeSnapshotRef = useRef<ImageData | null>(null);

  const drawPaperBackground = (ctx: CanvasRenderingContext2D, w: number, h: number, bg: PaperBg) => {
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);

    if (bg === 'grid') {
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      for (let x = 28; x < w; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 28; y < h; y += 28) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    } else if (bg === 'lined') {
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1;
      for (let y = 36; y < h; y += 36) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.strokeStyle = '#FCA5A5';
      ctx.beginPath();
      ctx.moveTo(56, 0);
      ctx.lineTo(56, h);
      ctx.stroke();
    }
    ctx.restore();
  };

  const restoreDataUrlToCanvas = (dataUrl?: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    drawPaperBackground(ctx, canvas.width, canvas.height, paperBg);
    if (!dataUrl) return;
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = dataUrl;
  };

  // Initialize canvas resolution once on mount / resize
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const width = compact ? 720 : 1280;
    const height = compact ? 380 : 640;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        drawPaperBackground(ctx, width, height, paperBg);
        const snap = canvas.toDataURL('image/png');
        setPages([{id: 'p1', history: [snap], historyIndex: 0}]);
      }
    }
  }, [compact]);

  // Redraw active page when switching page or paper background
  useEffect(() => {
    const page = pages[activePageIdx];
    if (!page) return;
    const snap = page.history[page.historyIndex];
    restoreDataUrlToCanvas(snap);
  }, [activePageIdx, paperBg]);

  const commitHistory = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const snap = canvas.toDataURL('image/png');
    setPages((prev) =>
      prev.map((p, idx) => {
        if (idx !== activePageIdx) return p;
        const trimmed = p.history.slice(0, p.historyIndex + 1);
        const nextHistory = [...trimmed, snap].slice(-25);
        return {...p, history: nextHistory, historyIndex: nextHistory.length - 1};
      })
    );
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pt = getCanvasPoint(e);

    if (tool === 'text') {
      const text = window.prompt('Tahtaya eklenecek metni yazın:');
      if (text && text.trim()) {
        ctx.save();
        ctx.fillStyle = color;
        ctx.font = `600 ${Math.max(20, lineWidth * 5)}px "DM Sans", sans-serif`;
        ctx.fillText(text.trim(), pt.x, pt.y);
        ctx.restore();
        commitHistory();
      }
      return;
    }

    canvas.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    startPosRef.current = pt;

    if (tool === 'rect' || tool === 'circle' || tool === 'arrow') {
      preShapeSnapshotRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
      return;
    }

    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (tool === 'eraser') {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = lineWidth * 4;
      ctx.globalAlpha = 1;
    } else if (tool === 'highlighter') {
      ctx.strokeStyle = color === '#111827' ? '#FACC15' : color;
      ctx.lineWidth = lineWidth * 4;
      ctx.globalAlpha = 0.28;
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.globalAlpha = 1;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);

    if (tool === 'pen' || tool === 'highlighter' || tool === 'eraser') {
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      return;
    }

    if (preShapeSnapshotRef.current) {
      ctx.putImageData(preShapeSnapshotRef.current, 0, 0);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 1;

      const {x: sx, y: sy} = startPosRef.current;
      if (tool === 'rect') {
        ctx.strokeRect(sx, sy, pt.x - sx, pt.y - sy);
      } else if (tool === 'circle') {
        const radius = Math.hypot(pt.x - sx, pt.y - sy);
        ctx.beginPath();
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);
        ctx.stroke();
      } else if (tool === 'arrow') {
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
        const angle = Math.atan2(pt.y - sy, pt.x - sx);
        const headLen = 14 + lineWidth * 1.5;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x - headLen * Math.cos(angle - Math.PI / 6), pt.y - headLen * Math.sin(angle - Math.PI / 6));
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x - headLen * Math.cos(angle + Math.PI / 6), pt.y - headLen * Math.sin(angle + Math.PI / 6));
        ctx.stroke();
      }
      ctx.restore();
    }
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    preShapeSnapshotRef.current = null;
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) {
      ctx.globalAlpha = 1;
      ctx.closePath();
    }
    commitHistory();
  };

  const handleUndo = () => {
    const page = pages[activePageIdx];
    if (!page || page.historyIndex <= 0) return;
    const nextIdx = page.historyIndex - 1;
    setPages((prev) => prev.map((p, i) => (i === activePageIdx ? {...p, historyIndex: nextIdx} : p)));
    restoreDataUrlToCanvas(page.history[nextIdx]);
  };

  const handleRedo = () => {
    const page = pages[activePageIdx];
    if (!page || page.historyIndex >= page.history.length - 1) return;
    const nextIdx = page.historyIndex + 1;
    setPages((prev) => prev.map((p, i) => (i === activePageIdx ? {...p, historyIndex: nextIdx} : p)));
    restoreDataUrlToCanvas(page.history[nextIdx]);
  };

  const handleClearPage = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawPaperBackground(ctx, canvas.width, canvas.height, paperBg);
    commitHistory();
  };

  const handleAddPage = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawPaperBackground(ctx, canvas.width, canvas.height, paperBg);
    const blankSnap = canvas.toDataURL('image/png');
    const nextPages = [...pages, {id: `p_${Date.now()}`, history: [blankSnap], historyIndex: 0}];
    setPages(nextPages);
    setActivePageIdx(nextPages.length - 1);
  };

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `Sinif360_Tahta_Sayfa${activePageIdx + 1}_${todayDateString()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    showToast('Tahta çizimi PNG olarak indirildi.', 'success');
  };

  const handleSaveToLessonLog = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const snapshot = canvas.toDataURL('image/png');
    const ts = nowIso();
    const classId = selectedClassId ?? (await db.classes.toCollection().first())?.id;
    if (!classId) {
      showToast('Ders günlüğüne kaydetmek için önce bir sınıf oluşturun.', 'warning');
      return;
    }
    await db.lessonSessions.add({
      id: createId('sess'),
      classId,
      date: todayDateString(),
      lessonOrder: 1,
      durationMinutes: 40,
      topic: 'Dijital Tahta Çizimi',
      pageOrActivity: `Tahta Sayfa ${activePageIdx + 1}`,
      completedOutcomes: [],
      materialsUsed: ['Dijital Yazı Tahtası'],
      assessmentsDone: '',
      homeworkGiven: '',
      nextLessonReview: '',
      teacherNotes: 'Tahta görüntüsü ders günlüğüne eklendi.',
      whiteboardSnapshot: snapshot,
      status: 'completed',
      createdAt: ts,
      updatedAt: ts,
    });
    showToast('Tahta çizimi sınıfın ders günlüğüne kaydedildi.', 'success');
  };

  const activePage = pages[activePageIdx];

  return (
    <div ref={containerRef} className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 px-3 py-2.5">
        {/* Drawing tools */}
        <div className="flex flex-wrap items-center gap-1">
          {[
            {id: 'pen' as DrawTool, label: 'Kalem', icon: <PenTool className="w-4 h-4" />},
            {id: 'highlighter' as DrawTool, label: 'Fosforlu', icon: <Highlighter className="w-4 h-4" />},
            {id: 'eraser' as DrawTool, label: 'Silgi', icon: <Eraser className="w-4 h-4" />},
            {id: 'rect' as DrawTool, label: 'Dikdörtgen', icon: <Square className="w-4 h-4" />},
            {id: 'circle' as DrawTool, label: 'Çember', icon: <Circle className="w-4 h-4" />},
            {id: 'arrow' as DrawTool, label: 'Ok', icon: <ArrowUpRight className="w-4 h-4" />},
            {id: 'text' as DrawTool, label: 'Metin', icon: <Type className="w-4 h-4" />},
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTool(item.id)}
              title={item.label}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors min-h-[38px] ${
                tool === item.id
                  ? 'bg-[#0F5C6E] text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {item.icon}
              {!compact && <span className="hidden md:inline">{item.label}</span>}
            </button>
          ))}
        </div>

        {/* Colors & Width */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1">
            {PEN_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setColor(hex)}
                className={`w-6 h-6 rounded-md transition-transform ${
                  color === hex ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-white scale-110' : ''
                }`}
                style={{backgroundColor: hex}}
                aria-label={`Renk ${hex}`}
              />
            ))}
          </div>
          <input
            type="range"
            min={2}
            max={14}
            value={lineWidth}
            onChange={(e) => setLineWidth(Number(e.target.value))}
            title={`Kalınlık: ${lineWidth}px`}
            className="w-20 accent-[#0F5C6E]"
          />
        </div>

        {/* Paper, Curtain, Undo/Redo, Export */}
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={paperBg}
            onChange={(e) => setPaperBg(e.target.value as PaperBg)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-2 py-1.5 text-xs"
          >
            <option value="blank">Boş Zemin</option>
            <option value="grid">Kareli</option>
            <option value="lined">Çizgili</option>
          </select>

          <button
            type="button"
            onClick={() => setCurtainEnabled((v) => !v)}
            title="Ekran Perdesi"
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
              curtainEnabled
                ? 'border-[#0F5C6E] text-[#0F5C6E] bg-[#0F5C6E]/10'
                : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {curtainEnabled ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {!compact && <span>Perde</span>}
          </button>

          <button
            type="button"
            disabled={!activePage || activePage.historyIndex <= 0}
            onClick={handleUndo}
            title="Geri Al"
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!activePage || activePage.historyIndex >= activePage.history.length - 1}
            onClick={handleRedo}
            title="Yinele"
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleClearPage}
            title="Temizle"
            className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 text-slate-600 hover:text-red-600"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleExportPng}
            title="PNG İndir"
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="w-4 h-4" />
          </button>
          {!compact && (
            <button
              type="button"
              onClick={() => void handleSaveToLessonLog()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5C6E] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0B4654]"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Günlüğe Kaydet</span>
            </button>
          )}
        </div>
      </div>

      {/* Canvas Stage */}
      <div className="relative rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white select-none">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full h-auto block touch-none cursor-crosshair"
        />

        {/* Progressive Reveal Curtain Shade */}
        {curtainEnabled && (
          <div
            className="absolute inset-x-0 bottom-0 bg-[#131C28]/95 border-t-2 border-[#22A6B8] flex flex-col items-center justify-start pt-2"
            style={{height: `${curtainHeightPct}%`}}
          >
            <div className="flex items-center gap-3 text-xs text-slate-200 px-4">
              <span>Ekran Perdesi</span>
              <input
                type="range"
                min={10}
                max={95}
                value={curtainHeightPct}
                onChange={(e) => setCurtainHeightPct(Number(e.target.value))}
                className="w-40 accent-[#22A6B8]"
              />
              <button
                type="button"
                onClick={() => setCurtainEnabled(false)}
                className="rounded bg-white/10 px-2 py-0.5 text-[11px] hover:bg-white/20"
              >
                Kaldır
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Multi-page pagination */}
      {!compact && (
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            {pages.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setActivePageIdx(idx)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  idx === activePageIdx
                    ? 'bg-[#0F5C6E] text-white'
                    : 'bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                Sayfa {idx + 1}
              </button>
            ))}
            <button
              type="button"
              onClick={handleAddPage}
              className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-[#0F5C6E]"
            >
              <Plus className="w-3.5 h-3.5" /> Sayfa Ekle
            </button>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Dokunmatik ekran, kalem ve fare destekli
          </span>
        </div>
      )}
    </div>
  );
};
