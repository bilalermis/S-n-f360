import React, {useMemo, useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {CalendarClock, Plus, Trash2, X} from 'lucide-react';
import {createId, db, nowIso} from '../../db/database';
import {DAY_NAMES, type TimetableSlot} from '../../types/models';
import {useAppStore} from '../../store/useAppStore';

const DEFAULT_BELL_TIMES: Array<[string, string]> = [
  ['08:30', '09:10'],
  ['09:20', '10:00'],
  ['10:10', '10:50'],
  ['11:00', '11:40'],
  ['11:50', '12:30'],
  ['13:20', '14:00'],
  ['14:10', '14:50'],
  ['15:00', '15:40'],
];

const DAYS: Array<1 | 2 | 3 | 4 | 5> = [1, 2, 3, 4, 5];

export const TimetableView: React.FC = () => {
  const showToast = useAppStore((s) => s.showToast);
  const setRoute = useAppStore((s) => s.setRoute);
  const setSelectedClassId = useAppStore((s) => s.setSelectedClassId);

  const classes = useLiveQuery(() => db.classes.filter((c) => !c.isArchived).toArray(), []) ?? [];
  const slots = useLiveQuery(() => db.timetable.toArray(), []) ?? [];

  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const slotMap = useMemo(() => {
    const m = new Map<string, TimetableSlot>();
    slots.forEach((s) => m.set(`${s.dayOfWeek}-${s.lessonOrder}`, s));
    return m;
  }, [slots]);

  const [editingCell, setEditingCell] = useState<{day: 1 | 2 | 3 | 4 | 5; order: number} | null>(null);
  const [formClassId, setFormClassId] = useState('');
  const [formSubject, setFormSubject] = useState('');
  const [formStart, setFormStart] = useState('08:30');
  const [formEnd, setFormEnd] = useState('09:10');
  const [formRoom, setFormRoom] = useState('');

  const openCellEditor = (day: 1 | 2 | 3 | 4 | 5, order: number) => {
    const existing = slotMap.get(`${day}-${order}`);
    const [defStart, defEnd] = DEFAULT_BELL_TIMES[order - 1] ?? ['08:30', '09:10'];
    setEditingCell({day, order});
    if (existing) {
      setFormClassId(existing.classId);
      setFormSubject(existing.subject);
      setFormStart(existing.startTime);
      setFormEnd(existing.endTime);
      setFormRoom(existing.room ?? '');
    } else {
      const firstClass = classes[0];
      setFormClassId(firstClass?.id ?? '');
      setFormSubject(firstClass?.subject ?? '');
      setFormStart(defStart);
      setFormEnd(defEnd);
      setFormRoom(firstClass?.room ?? '');
    }
  };

  const handleClassChange = (classId: string) => {
    setFormClassId(classId);
    const cls = classMap.get(classId);
    if (cls) {
      setFormSubject(cls.subject);
      if (cls.room) setFormRoom(cls.room);
    }
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCell || !formClassId) return;
    const key = `${editingCell.day}-${editingCell.order}`;
    const existing = slotMap.get(key);
    const ts = nowIso();

    if (existing) {
      await db.timetable.update(existing.id, {
        classId: formClassId,
        subject: formSubject.trim() || classMap.get(formClassId)?.subject || 'Ders',
        startTime: formStart,
        endTime: formEnd,
        room: formRoom.trim() || undefined,
        updatedAt: ts,
      });
    } else {
      await db.timetable.add({
        id: createId('tt'),
        dayOfWeek: editingCell.day,
        lessonOrder: editingCell.order,
        startTime: formStart,
        endTime: formEnd,
        classId: formClassId,
        subject: formSubject.trim() || classMap.get(formClassId)?.subject || 'Ders',
        room: formRoom.trim() || undefined,
        createdAt: ts,
        updatedAt: ts,
      });
    }

    setEditingCell(null);
    showToast('Ders programı güncellendi.', 'success');
  };

  const handleDeleteSlot = async () => {
    if (!editingCell) return;
    const existing = slotMap.get(`${editingCell.day}-${editingCell.order}`);
    if (existing) {
      await db.timetable.delete(existing.id);
      showToast('Ders saati programdan kaldırıldı.', 'info');
    }
    setEditingCell(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Haftalık Ders Programı</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Hücrelere dokunarak haftalık ders saatlerinizi tanımlayın; ana ekran otomatik olarak sıradaki dersinizi
            gösterir.
          </p>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          Toplam haftalık ders: {slots.length} saat
        </div>
      </div>

      {classes.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
          <CalendarClock className="w-8 h-8 mx-auto text-slate-400" />
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Ders programı oluşturmadan önce en az bir sınıf tanımlamalısınız.
          </p>
          <button
            type="button"
            onClick={() => setRoute('classes')}
            className="rounded-lg bg-[#0F5C6E] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B4654]"
          >
            Sınıflara Git
          </button>
        </div>
      ) : (
        <div className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0F1722] text-xs font-semibold text-slate-600 dark:text-slate-300">
                <th className="py-3 px-4 text-left w-28">Saat</th>
                {DAYS.map((d) => (
                  <th key={d} className="py-3 px-3 text-left">{DAY_NAMES[d]}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {DEFAULT_BELL_TIMES.map(([defStart, defEnd], idx) => {
                const order = idx + 1;
                return (
                  <tr key={order}>
                    <td className="py-3 px-4 align-top">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {order}. Ders
                      </div>
                      <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {defStart}–{defEnd}
                      </div>
                    </td>
                    {DAYS.map((day) => {
                      const slot = slotMap.get(`${day}-${order}`);
                      const cls = slot ? classMap.get(slot.classId) : undefined;
                      return (
                        <td key={day} className="p-2 align-top border-l border-slate-100 dark:border-slate-800/70">
                          {slot && cls ? (
                            <button
                              type="button"
                              onClick={() => openCellEditor(day, order)}
                              className="w-full text-left rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50 hover:border-[#0F5C6E] dark:hover:border-[#22A6B8] p-2.5 transition-colors min-h-[68px]"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                                  {cls.name}
                                </span>
                                <span
                                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                                  style={{backgroundColor: cls.color}}
                                />
                              </div>
                              <div className="text-xs text-slate-600 dark:text-slate-300 truncate mt-0.5">
                                {slot.subject}
                              </div>
                              <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
                                {slot.startTime}–{slot.endTime}
                              </div>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openCellEditor(day, order)}
                              className="w-full rounded-lg border border-dashed border-transparent hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/30 p-2.5 min-h-[68px] flex items-center justify-center text-slate-300 dark:text-slate-700 hover:text-slate-500 transition-colors"
                              aria-label={`${DAY_NAMES[day]} ${order}. ders ekle`}
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Slot Editor Modal */}
      {editingCell && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSaveSlot}
            className="w-full max-w-md rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {DAY_NAMES[editingCell.day]} · {editingCell.order}. Ders
              </h3>
              <button
                type="button"
                onClick={() => setEditingCell(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Sınıf</label>
              <select
                required
                value={formClassId}
                onChange={(e) => handleClassChange(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2.5 text-sm"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} — {c.subject}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Ders Adı</label>
              <input
                type="text"
                required
                value={formSubject}
                onChange={(e) => setFormSubject(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Başlangıç</label>
                <input
                  type="time"
                  value={formStart}
                  onChange={(e) => setFormStart(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Bitiş</label>
                <input
                  type="time"
                  value={formEnd}
                  onChange={(e) => setFormEnd(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Derslik / Laboratuvar</label>
              <input
                type="text"
                value={formRoom}
                onChange={(e) => setFormRoom(e.target.value)}
                placeholder="Örn: Derslik 204"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2.5 text-sm"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              {slotMap.has(`${editingCell.day}-${editingCell.order}`) ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleDeleteSlot()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Kaldır
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedClassId(formClassId);
                      setEditingCell(null);
                      setRoute('live');
                    }}
                    className="text-xs font-medium text-[#0F5C6E] dark:text-[#22A6B8] hover:underline"
                  >
                    Dersi Aç
                  </button>
                </div>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingCell(null)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0F5C6E] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B4654]"
                >
                  Kaydet
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
