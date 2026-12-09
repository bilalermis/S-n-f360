import React, {useEffect, useState} from 'react';
import {
  Database,
  Download,
  Keyboard,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {clearDemoData, db, nowIso, todayDateString, wipeAllData} from '../../db/database';
import {loadDemoData} from '../../db/demoSeed';
import {
  decryptBackupEnvelope,
  exportDatabasePayload,
  exportEncryptedBackup,
  hashPin,
  restoreDatabasePayload,
  triggerDownloadBlob,
  type EncryptedBackupEnvelope,
  type Sinif360BackupPayload,
} from '../../services/backupService';
import {useAppStore} from '../../store/useAppStore';
import {PWAInstallButton} from '../../components/layout/PWAComponents';

export const SettingsView: React.FC = () => {
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const highContrast = useAppStore((s) => s.highContrast);
  const setHighContrast = useAppStore((s) => s.setHighContrast);
  const fontScale = useAppStore((s) => s.fontScale);
  const setFontScale = useAppStore((s) => s.setFontScale);
  const setLocked = useAppStore((s) => s.setLocked);
  const hasPin = useAppStore((s) => s.hasPin);
  const setHasPin = useAppStore((s) => s.setHasPin);
  const showToast = useAppStore((s) => s.showToast);

  const [teacherName, setTeacherName] = useState('Öğretmen');
  const [branch, setBranch] = useState('Genel');
  const [schoolName, setSchoolName] = useState('');
  const [pinInput, setPinInput] = useState('');

  // Backup state
  const [backupPassword, setBackupPassword] = useState('');
  const [restorePassword, setRestorePassword] = useState('');
  const [pendingRestoreText, setPendingRestoreText] = useState<string | null>(null);
  const [pendingRestoreEncrypted, setPendingRestoreEncrypted] = useState(false);
  const [confirmWipe, setConfirmWipe] = useState(false);

  useEffect(() => {
    void db.teacherSettings.get('default_settings').then((s) => {
      if (!s) return;
      setTeacherName(s.teacherName);
      setBranch(s.branch);
      setSchoolName(s.schoolName);
      setHasPin(Boolean(s.pinHash));
    });
  }, [setHasPin]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await db.teacherSettings.update('default_settings', {
      teacherName: teacherName.trim() || 'Öğretmen',
      branch: branch.trim() || 'Genel',
      schoolName: schoolName.trim(),
      updatedAt: nowIso(),
    });
    showToast('Öğretmen profili yerel olarak kaydedildi.', 'success');
  };

  const handleThemeSwitch = async (next: 'light' | 'dark') => {
    setTheme(next);
    await db.teacherSettings.update('default_settings', {theme: next, updatedAt: nowIso()});
  };

  const handleHighContrastToggle = async (enabled: boolean) => {
    setHighContrast(enabled);
    await db.teacherSettings.update('default_settings', {highContrast: enabled, updatedAt: nowIso()});
  };

  const handleFontScaleChange = async (scale: 'normal' | 'large' | 'board') => {
    setFontScale(scale);
    await db.teacherSettings.update('default_settings', {fontScale: scale, updatedAt: nowIso()});
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim().length < 4) {
      showToast('Ekran kilidi PIN kodu en az 4 karakter olmalıdır.', 'error');
      return;
    }
    const hashed = await hashPin(pinInput.trim());
    await db.teacherSettings.update('default_settings', {pinHash: hashed, updatedAt: nowIso()});
    setHasPin(true);
    setPinInput('');
    showToast('Öğretmen ekran kilidi PIN kodu kaydedildi.', 'success');
  };

  const handleRemovePin = async () => {
    await db.teacherSettings.update('default_settings', {pinHash: undefined, updatedAt: nowIso()});
    setHasPin(false);
    showToast('Ekran kilidi PIN kodu kaldırıldı.', 'info');
  };

  const handleExportJson = async () => {
    const payload = await exportDatabasePayload(false);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
    triggerDownloadBlob(blob, `Sinif360_Yedek_${todayDateString()}.json`);
    showToast('JSON yedek dosyası indirildi.', 'success');
  };

  const handleExportEncrypted = async () => {
    try {
      const envelope = await exportEncryptedBackup(backupPassword, false);
      const blob = new Blob([JSON.stringify(envelope, null, 2)], {type: 'application/json'});
      triggerDownloadBlob(blob, `Sinif360_Sifreli_Yedek_${todayDateString()}.sinif360.enc`);
      setBackupPassword('');
      showToast('AES-GCM şifreli yedek dosyası indirildi.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Şifreli yedek oluşturulamadı.', 'error');
    }
  };

  const handleSelectRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    try {
      const parsed = JSON.parse(text) as {app?: string; encrypted?: boolean};
      if (parsed.app !== 'Sinif360') {
        showToast('Bu dosya geçerli bir Sınıf360 yedek dosyası değil.', 'error');
        return;
      }
      setPendingRestoreText(text);
      setPendingRestoreEncrypted(Boolean(parsed.encrypted));
    } catch {
      showToast('Yedek dosyası okunamadı.', 'error');
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestoreText) return;
    try {
      const parsed = JSON.parse(pendingRestoreText) as EncryptedBackupEnvelope | Sinif360BackupPayload;
      const payload =
        'encrypted' in parsed && parsed.encrypted
          ? await decryptBackupEnvelope(parsed, restorePassword)
          : (parsed as Sinif360BackupPayload);

      const res = await restoreDatabasePayload(payload, 'replace');
      setPendingRestoreText(null);
      setRestorePassword('');
      showToast(`${res.restoredRecords} kayıt başarıyla geri yüklendi.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Geri yükleme başarısız oldu.', 'error');
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Ayarlar, Güvenlik ve Yedekleme
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Görünüm, etkileşimli tahta erişilebilirliği, şifreli yedekleme ve KVKK veri yönetimi.
          </p>
        </div>
        <PWAInstallButton />
      </div>

      {/* Appearance & Accessibility */}
      <section className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-6 space-y-5">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Tema ve Etkileşimli Tahta Erişilebilirliği
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Renk Teması</div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleThemeSwitch('light')}
                className={`flex-1 inline-flex items-center justify-center gap-2 rounded-lg border py-2.5 text-sm font-medium ${
                  theme === 'light'
                    ? 'border-[#0F5C6E] bg-[#0F5C6E] text-white'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                <Sun className="w-4 h-4" /> Açık
              </button>
              <button
                type="button"
                onClick={() => void handleThemeSwitch('dark')}
                className={`flex-1 inline-flex items-center justify-center gap-2 rounded-lg border py-2.5 text-sm font-medium ${
                  theme === 'dark'
                    ? 'border-[#0F5C6E] bg-[#0F5C6E] text-white'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                <Moon className="w-4 h-4" /> Koyu
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Yazı Boyutu</div>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                {id: 'normal' as const, label: 'Normal'},
                {id: 'large' as const, label: 'Büyük'},
                {id: 'board' as const, label: 'Tahta'},
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => void handleFontScaleChange(s.id)}
                  className={`rounded-lg border py-2.5 text-xs font-medium ${
                    fontScale === s.id
                      ? 'border-[#0F5C6E] bg-[#0F5C6E] text-white'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Yüksek Kontrast</div>
            <label className="flex items-center justify-between rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 cursor-pointer">
              <span className="text-sm font-medium">Projektör Kontrastı</span>
              <input
                type="checkbox"
                checked={highContrast}
                onChange={(e) => void handleHighContrastToggle(e.target.checked)}
                className="w-4 h-4 accent-[#0F5C6E]"
              />
            </label>
          </div>
        </div>
      </section>

      {/* Teacher Profile */}
      <form
        onSubmit={saveProfile}
        className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-6 space-y-4"
      >
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Öğretmen Bilgileri (Yerel)</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Ad Soyad</label>
            <input
              type="text"
              value={teacherName}
              onChange={(e) => setTeacherName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Branş</label>
            <input
              type="text"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Okul Adı (İsteğe bağlı)</label>
            <input
              type="text"
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2 text-sm"
            />
          </div>
        </div>
        <button
          type="submit"
          className="rounded-lg bg-[#0F5C6E] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B4654]"
        >
          Bilgileri Kaydet
        </button>
      </form>

      {/* Screen Lock & Privacy */}
      <section className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#0F5C6E] dark:text-[#22A6B8]" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Öğretmen Ekran Kilidi</h2>
        </div>

        <form onSubmit={handleSavePin} className="flex flex-wrap items-center gap-3">
          <input
            type="password"
            inputMode="numeric"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder={hasPin ? 'Yeni PIN kodu belirle (en az 4 hane)' : 'Ekran kilidi PIN kodu (en az 4 hane)'}
            className="flex-1 min-w-[240px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3.5 py-2 text-sm font-mono"
          />
          <button
            type="submit"
            className="rounded-lg bg-[#0F5C6E] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B4654]"
          >
            {hasPin ? 'PIN Güncelle' : 'PIN Oluştur'}
          </button>
          {hasPin && (
            <>
              <button
                type="button"
                onClick={() => setLocked(true)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium"
              >
                Şimdi Kilitle
              </button>
              <button
                type="button"
                onClick={() => void handleRemovePin()}
                className="text-xs text-red-600 dark:text-red-400 hover:underline px-2"
              >
                PIN Kaldır
              </button>
            </>
          )}
        </form>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Not: Arayüz PIN kilidi, sınıf içinde kısa süreli gizlilik sağlar; paylaşılan okul bilgisayarlarında tek
          başına disk şifrelemesi yerine geçmez. Paylaşılan cihazlarda şifreli yedek alıp verileri temizlemeniz
          önerilir.
        </p>
      </section>

      {/* Encrypted Backup & Restore */}
      <section className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-6 space-y-5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Şifreli Yedekleme ve Geri Yükleme
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Export */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">Verileri Dışa Aktar</h3>
            <div className="flex gap-2">
              <input
                type="password"
                value={backupPassword}
                onChange={(e) => setBackupPassword(e.target.value)}
                placeholder="AES-GCM yedek parolası (en az 4 karakter)"
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={() => void handleExportEncrypted()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5C6E] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0B4654] whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" /> Şifreli Yedekle
              </button>
            </div>
            <button
              type="button"
              onClick={() => void handleExportJson()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" /> Düz JSON Olarak İndir
            </button>
          </div>

          {/* Restore */}
          <div className="space-y-3 md:border-l md:border-slate-200 dark:md:border-slate-800 md:pl-6">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">Yedekten Geri Yükle</h3>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800">
              <Upload className="w-3.5 h-3.5" /> Yedek Dosyası Seç (.enc / .json)
              <input type="file" accept=".json,.enc" onChange={handleSelectRestoreFile} className="hidden" />
            </label>

            {pendingRestoreText && (
              <div className="space-y-2 pt-1">
                {pendingRestoreEncrypted && (
                  <input
                    type="password"
                    value={restorePassword}
                    onChange={(e) => setRestorePassword(e.target.value)}
                    placeholder="Şifreli yedek parolasını girin"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2 text-xs"
                  />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleConfirmRestore()}
                    className="rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white"
                  >
                    Geri Yüklemeyi Onayla
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingRestoreText(null)}
                    className="text-xs text-slate-500 hover:underline"
                  >
                    İptal
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Demo Data & Full Data Wipe + Keyboard Shortcuts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-[#0F5C6E] dark:text-[#22A6B8]" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Veri Yönetimi (KVKK)</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={async () => {
                await loadDemoData();
                showToast('Örnek sınıflar yüklendi.', 'info');
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Örnek Veri Yükle
            </button>
            <button
              type="button"
              onClick={async () => {
                await clearDemoData();
                showToast('Yalnızca örnek veriler temizlendi.', 'success');
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Örnek Verileri Temizle
            </button>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            {!confirmWipe ? (
              <button
                type="button"
                onClick={() => setConfirmWipe(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:underline"
              >
                <Trash2 className="w-3.5 h-3.5" /> Cihazdaki Tüm Sınıf360 Verilerini Kalıcı Olarak Sil
              </button>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-red-600 dark:text-red-400 font-medium">
                  Tüm sınıflar, öğrenciler, yoklamalar ve ders kayıtları bu tarayıcıdan silinecek. Emin misiniz?
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await wipeAllData();
                      setConfirmWipe(false);
                      showToast('Tüm yerel veriler silindi.', 'warning');
                    }}
                    className="rounded-lg bg-red-700 px-3.5 py-1.5 text-xs font-medium text-white"
                  >
                    Evet, Tümünü Sil
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmWipe(false)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs"
                  >
                    Vazgeç
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-[#0F5C6E] dark:text-[#22A6B8]" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Klavye Kısayolları</h2>
          </div>
          <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
            <li className="flex justify-between"><span>Öğretmen / Sınıf Modu geçişi</span><kbd className="font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">F2</kbd></li>
            <li className="flex justify-between"><span>Ana Kontrol Paneli</span><kbd className="font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">Alt + 1</kbd></li>
            <li className="flex justify-between"><span>Canlı Ders Ekranı</span><kbd className="font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">Alt + 2</kbd></li>
            <li className="flex justify-between"><span>Akıllı Yoklama</span><kbd className="font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">Alt + 3</kbd></li>
            <li className="flex justify-between"><span>Oturma Planı</span><kbd className="font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">Alt + 4</kbd></li>
            <li className="flex justify-between"><span>Öğrenci Seçici</span><kbd className="font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">Alt + 5</kbd></li>
            <li className="flex justify-between"><span>Ekranı Kilitle (PIN varsa)</span><kbd className="font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">Alt + L</kbd></li>
          </ul>
        </section>
      </div>
    </div>
  );
};
