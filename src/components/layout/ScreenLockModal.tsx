import React, {useState} from 'react';
import {Lock, ShieldAlert} from 'lucide-react';
import {db} from '../../db/database';
import {hashPin} from '../../services/backupService';
import {useAppStore} from '../../store/useAppStore';

export const ScreenLockModal: React.FC = () => {
  const isLocked = useAppStore((s) => s.isLocked);
  const setLocked = useAppStore((s) => s.setLocked);
  const [pinInput, setPinInput] = useState('');
  const [error, setError] = useState('');

  if (!isLocked) return null;

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const settings = await db.teacherSettings.get('default_settings');
    if (!settings?.pinHash) {
      setLocked(false);
      return;
    }
    const candidateHash = await hashPin(pinInput);
    if (candidateHash === settings.pinHash) {
      setPinInput('');
      setLocked(false);
    } else {
      setError('Girilen PIN hatalı. Lütfen tekrar deneyin.');
      setPinInput('');
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0B111A]/95 p-6">
      <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-8">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-11 h-11 rounded-lg bg-[#0F5C6E]/10 dark:bg-[#22A6B8]/15 flex items-center justify-center text-[#0F5C6E] dark:text-[#22A6B8]">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Öğretmen Ekranı Kilitli
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Devam etmek için ekran kilidi PIN kodunuzu girin.
            </p>
          </div>
        </div>

        <form onSubmit={handleUnlock} className="space-y-4">
          <div>
            <label htmlFor="pin-unlock" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              PIN Kodu
            </label>
            <input
              id="pin-unlock"
              type="password"
              inputMode="numeric"
              autoFocus
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="••••"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-4 py-3 text-lg font-mono tracking-widest text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F5C6E]"
            />
            {error && (
              <p className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>
            )}
          </div>

          <button
            type="submit"
            className="w-full rounded-lg bg-[#0F5C6E] py-3 text-base font-medium text-white hover:bg-[#0B4654] transition-colors"
          >
            Kilidi Aç
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-500 dark:text-slate-400">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <p>
            Bu kilit, etkileşimli tahta başında kısa süreli gizlilik içindir. Paylaşılan okul bilgisayarlarında
            verilerinizi korumak için ders sonunda şifreli yedek alıp işletim sistemi oturumunuzu kapatın.
          </p>
        </div>
      </div>
    </div>
  );
};
