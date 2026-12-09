import React, {useMemo, useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {
  Archive,
  ArchiveRestore,
  ArrowRightLeft,
  CheckCircle2,
  Download,
  EyeOff,
  FileSpreadsheet,
  Plus,
  Search,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import {
  createId,
  db,
  deleteClassCascade,
  deleteStudentCascade,
  nowIso,
  transferStudentToClass,
} from '../../db/database';
import {
  buildClassRosterExcelBuffer,
  buildSampleStudentTemplateBuffer,
  guessColumnMapping,
  normalizeTurkish,
  parseWorkbookBuffer,
  validateStudentImportRows,
  type ColumnMapping,
  type ExcelParsedSheet,
} from '../../services/excelService';
import {triggerDownloadBlob} from '../../services/backupService';
import {useAppStore} from '../../store/useAppStore';
import type {SchoolClass, Student} from '../../types/models';

const CLASS_COLORS = ['#0F5C6E', '#2563EB', '#15803D', '#B45309', '#7C3AED', '#BE123C'];

export const ClassesView: React.FC = () => {
  const selectedClassId = useAppStore((s) => s.selectedClassId);
  const setSelectedClassId = useAppStore((s) => s.setSelectedClassId);
  const viewMode = useAppStore((s) => s.viewMode);
  const showToast = useAppStore((s) => s.showToast);

  const [showArchived, setShowArchived] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Create class form
  const [showClassForm, setShowClassForm] = useState(false);
  const [clsGrade, setClsGrade] = useState(7);
  const [clsSection, setClsSection] = useState('A');
  const [clsSubject, setClsSubject] = useState('Matematik');
  const [clsRoom, setClsRoom] = useState('');
  const [clsColor, setClsColor] = useState(CLASS_COLORS[0]);

  // Add student form
  const [showStudentForm, setShowStudentForm] = useState(false);
  const [stNumber, setStNumber] = useState('');
  const [stFirstName, setStFirstName] = useState('');
  const [stLastName, setStLastName] = useState('');
  const [stSupportNote, setStSupportNote] = useState('');

  // Transfer modal
  const [transferStudent, setTransferStudent] = useState<Student | null>(null);
  const [transferTargetClassId, setTransferTargetClassId] = useState('');

  // Excel import wizard state
  const [showExcelModal, setShowExcelModal] = useState(false);
  const [parsedSheet, setParsedSheet] = useState<ExcelParsedSheet | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({schoolNumber: '', fullName: '', firstName: '', lastName: ''});
  const [importFileName, setImportFileName] = useState('');

  const allClasses = useLiveQuery(() => db.classes.toArray(), []) ?? [];
  const visibleClasses = useMemo(
    () => allClasses.filter((c) => Boolean(c.isArchived) === showArchived),
    [allClasses, showArchived]
  );

  const activeClassId =
    selectedClassId && visibleClasses.some((c) => c.id === selectedClassId)
      ? selectedClassId
      : visibleClasses[0]?.id ?? null;

  const activeClass = useMemo(
    () => allClasses.find((c) => c.id === activeClassId) ?? null,
    [allClasses, activeClassId]
  );

  const classStudents = useLiveQuery(
    async () => (activeClassId ? db.students.where('classId').equals(activeClassId).toArray() : []),
    [activeClassId]
  ) ?? [];

  const filteredStudents = useMemo(() => {
    const q = normalizeTurkish(searchQuery);
    return classStudents
      .filter((s) => !q || normalizeTurkish(s.fullName).includes(q) || s.schoolNumber.includes(q))
      .sort((a, b) => Number(a.schoolNumber) - Number(b.schoolNumber) || a.fullName.localeCompare(b.fullName, 'tr-TR'));
  }, [classStudents, searchQuery]);

  const validatedImportRows = useMemo(() => {
    if (!parsedSheet) return [];
    return validateStudentImportRows(parsedSheet.rows, mapping, classStudents);
  }, [parsedSheet, mapping, classStudents]);

  const importSummary = useMemo(() => {
    return {
      valid: validatedImportRows.filter((r) => r.status === 'valid').length,
      duplicates: validatedImportRows.filter(
        (r) => r.status === 'duplicate_existing' || r.status === 'duplicate_in_file'
      ).length,
      errors: validatedImportRows.filter((r) => r.status === 'error').length,
    };
  }, [validatedImportRows]);

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = `${clsGrade}-${clsSection.trim().toUpperCase()}`;
    const ts = nowIso();
    const newClass: SchoolClass = {
      id: createId('cls'),
      academicYearId: 'ay_active',
      name,
      gradeLevel: clsGrade,
      section: clsSection.trim().toUpperCase(),
      subject: clsSubject.trim() || 'Genel',
      room: clsRoom.trim() || undefined,
      color: clsColor,
      isArchived: false,
      createdAt: ts,
      updatedAt: ts,
    };
    await db.classes.add(newClass);
    setSelectedClassId(newClass.id);
    setShowClassForm(false);
    setClsRoom('');
    showToast(`${name} sınıfı oluşturuldu.`, 'success');
  };

  const handleToggleArchiveClass = async (cls: SchoolClass) => {
    await db.classes.update(cls.id, {isArchived: !cls.isArchived, updatedAt: nowIso()});
    showToast(cls.isArchived ? `${cls.name} arşivden çıkarıldı.` : `${cls.name} arşivlendi.`, 'info');
  };

  const handleDeleteClass = async (cls: SchoolClass) => {
    await deleteClassCascade(cls.id);
    if (selectedClassId === cls.id) setSelectedClassId(null);
    showToast(`${cls.name} sınıfı ve ilişkili kayıtları silindi.`, 'warning');
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass) return;
    const num = stNumber.trim();
    const first = stFirstName.trim();
    const last = stLastName.trim();
    const full = `${first} ${last}`.trim();
    if (!num || !full) {
      showToast('Okul numarası ve ad soyad zorunludur.', 'error');
      return;
    }

    const dupNum = classStudents.some((s) => s.schoolNumber.trim() === num);
    const dupName = classStudents.some((s) => normalizeTurkish(s.fullName) === normalizeTurkish(full));
    if (dupNum || dupName) {
      showToast('Bu okul numarası veya öğrenci adı bu sınıfta zaten kayıtlı.', 'error');
      return;
    }

    const maxCard = classStudents.reduce((acc, s) => Math.max(acc, s.answerCardNumber || 0), 0);
    const ts = nowIso();
    const id = createId('st');
    await db.students.add({
      id,
      classId: activeClass.id,
      schoolNumber: num,
      firstName: first,
      lastName: last,
      fullName: full,
      answerCardNumber: maxCard + 1,
      supportNeedNote: stSupportNote.trim() || undefined,
      createdAt: ts,
      updatedAt: ts,
    });
    await db.enrollments.add({
      id: createId('enr'),
      studentId: id,
      classId: activeClass.id,
      academicYearId: activeClass.academicYearId,
      enrolledAt: ts,
      status: 'active',
      createdAt: ts,
      updatedAt: ts,
    });

    setStNumber('');
    setStFirstName('');
    setStLastName('');
    setStSupportNote('');
    setShowStudentForm(false);
    showToast(`${full} sınıfa eklendi.`, 'success');
  };

  const handleExcelFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const sheet = parseWorkbookBuffer(buf);
      if (sheet.headers.length === 0) {
        showToast('Excel dosyasında geçerli veri bulunamadı.', 'error');
        return;
      }
      setImportFileName(file.name);
      setParsedSheet(sheet);
      setMapping(guessColumnMapping(sheet.headers));
    } catch {
      showToast('Excel dosyası okunamadı. Lütfen geçerli bir .xlsx dosyası seçin.', 'error');
    }
  };

  const handleConfirmExcelImport = async () => {
    if (!activeClass) return;
    const validRows = validatedImportRows.filter((r) => r.status === 'valid');
    if (validRows.length === 0) {
      showToast('İçe aktarılacak geçerli yeni öğrenci bulunamadı.', 'warning');
      return;
    }

    const ts = nowIso();
    let nextCard = classStudents.reduce((acc, s) => Math.max(acc, s.answerCardNumber || 0), 0) + 1;
    const newStudents: Student[] = validRows.map((row) => ({
      id: createId('st'),
      classId: activeClass.id,
      schoolNumber: row.schoolNumber,
      firstName: row.firstName,
      lastName: row.lastName,
      fullName: row.fullName,
      answerCardNumber: nextCard++,
      createdAt: ts,
      updatedAt: ts,
    }));

    await db.transaction('rw', [db.students, db.enrollments], async () => {
      await db.students.bulkAdd(newStudents);
      await db.enrollments.bulkAdd(
        newStudents.map((st) => ({
          id: createId('enr'),
          studentId: st.id,
          classId: activeClass.id,
          academicYearId: activeClass.academicYearId,
          enrolledAt: ts,
          status: 'active' as const,
          createdAt: ts,
          updatedAt: ts,
        }))
      );
    });

    setShowExcelModal(false);
    setParsedSheet(null);
    setImportFileName('');
    showToast(`${newStudents.length} öğrenci ${activeClass.name} sınıfına aktarıldı.`, 'success');
  };

  const handleDownloadTemplate = () => {
    const buf = buildSampleStudentTemplateBuffer();
    triggerDownloadBlob(
      new Blob([buf.buffer as ArrayBuffer], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),
      'Sinif360_Ogrenci_Sablonu.xlsx'
    );
  };

  const handleExportRoster = () => {
    if (!activeClass) return;
    const buf = buildClassRosterExcelBuffer(activeClass, classStudents);
    triggerDownloadBlob(
      new Blob([buf.buffer as ArrayBuffer], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),
      `Sinif360_${activeClass.name}_Listesi.xlsx`
    );
  };

  const handleExecuteTransfer = async () => {
    if (!transferStudent || !transferTargetClassId) return;
    await transferStudentToClass(transferStudent.id, transferTargetClassId);
    const targetName = allClasses.find((c) => c.id === transferTargetClassId)?.name ?? 'yeni sınıf';
    showToast(`${transferStudent.fullName}, ${targetName} sınıfına taşındı.`, 'success');
    setTransferStudent(null);
    setTransferTargetClassId('');
  };

  if (viewMode === 'classroom') {
    return (
      <div className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-12 text-center space-y-3">
        <EyeOff className="w-8 h-8 mx-auto text-slate-400" />
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
          Öğrenci Listesi Sınıf Modunda Gizlidir
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Kişisel öğrenci bilgileri ve öğretmen notları etkileşimli tahtada görünmemesi için Sınıf Modunda korunur.
          Düzenleme yapmak için Öğretmen Moduna geçin.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Sınıflar ve Öğrenciler</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Sınıflarınızı oluşturun, Excel listelerinizi aktarın veya öğrencileri sınıflar arasında taşıyın.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setShowArchived(false)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                !showArchived
                  ? 'bg-white dark:bg-[#131C28] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Aktif Sınıflar
            </button>
            <button
              type="button"
              onClick={() => setShowArchived(true)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                showArchived
                  ? 'bg-white dark:bg-[#131C28] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Arşiv
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowClassForm((v) => !v)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F5C6E] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0B4654] transition-colors whitespace-nowrap shrink-0 min-h-[42px]"
          >
            <Plus className="w-4 h-4" />
            <span>Yeni Sınıf</span>
          </button>
        </div>
      </div>

      {/* Inline New Class Form */}
      {showClassForm && (
        <form
          onSubmit={handleCreateClass}
          className="rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end"
        >
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Sınıf Düzeyi</label>
            <select
              value={clsGrade}
              onChange={(e) => setClsGrade(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2.5 text-sm"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((g) => (
                <option key={g} value={g}>{g}. Sınıf</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Şube</label>
            <input
              type="text"
              maxLength={4}
              value={clsSection}
              onChange={(e) => setClsSection(e.target.value)}
              placeholder="A"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2.5 text-sm uppercase"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Ders / Branş</label>
            <input
              type="text"
              value={clsSubject}
              onChange={(e) => setClsSubject(e.target.value)}
              placeholder="Örn: Fen Bilimleri"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Derslik (İsteğe bağlı)</label>
            <input
              type="text"
              value={clsRoom}
              onChange={(e) => setClsRoom(e.target.value)}
              placeholder="Derslik 204"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2.5 text-sm"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="flex-1 rounded-lg bg-[#0F5C6E] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0B4654]"
            >
              Kaydet
            </button>
            <button
              type="button"
              onClick={() => setShowClassForm(false)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-sm text-slate-600 dark:text-slate-300"
            >
              İptal
            </button>
          </div>
          <div className="sm:col-span-2 lg:col-span-6 flex items-center gap-2 pt-1">
            <span className="text-xs text-slate-500 dark:text-slate-400">Renk:</span>
            {CLASS_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setClsColor(hex)}
                className={`w-6 h-6 rounded-md transition-transform ${clsColor === hex ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-110' : ''}`}
                style={{backgroundColor: hex}}
                aria-label={`Renk ${hex}`}
              />
            ))}
          </div>
        </form>
      )}

      {/* Split Panel: Class List + Student Roster */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Classes */}
        <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
          {visibleClasses.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
              {showArchived ? 'Arşivlenmiş sınıf yok.' : 'Henüz sınıf eklenmedi.'}
            </div>
          ) : (
            visibleClasses.map((cls) => {
              const selected = cls.id === activeClassId;
              return (
                <div
                  key={cls.id}
                  onClick={() => setSelectedClassId(cls.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === 'Enter' && setSelectedClassId(cls.id)}
                  className={`p-4 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                    selected
                      ? 'bg-[#0F5C6E]/8 dark:bg-[#22A6B8]/12'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{backgroundColor: cls.color}}
                      />
                      <span className="font-semibold text-slate-900 dark:text-slate-100">{cls.name}</span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        · {cls.subject}
                      </span>
                    </div>
                    {cls.room && (
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 pl-4">
                        {cls.room}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => void handleToggleArchiveClass(cls)}
                      title={cls.isArchived ? 'Arşivden çıkar' : 'Sınıfı arşivle'}
                      className="p-2 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400"
                    >
                      {cls.isArchived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteClass(cls)}
                      title="Sınıfı sil"
                      className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 text-slate-500 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right: Student Roster */}
        <div className="lg:col-span-8 rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          {!activeClass ? (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              Öğrenci listesini yönetmek için soldan bir sınıf seçin veya yeni bir sınıf oluşturun.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {activeClass.name} Öğrenci Listesi
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {activeClass.subject} · {classStudents.length} kayıtlı öğrenci
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowStudentForm((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5C6E] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0B4654] min-h-[38px]"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Öğrenci Ekle</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowExcelModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px]"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Excel İçe Aktar</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportRoster}
                    disabled={classStudents.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 min-h-[38px]"
                  >
                    <Download className="w-4 h-4" />
                    <span>Excel Dışa Aktar</span>
                  </button>
                </div>
              </div>

              {/* Manual Add Student Form */}
              {showStudentForm && (
                <form
                  onSubmit={handleAddStudent}
                  className="rounded-lg bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
                >
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Okul No</label>
                    <input
                      type="text"
                      required
                      value={stNumber}
                      onChange={(e) => setStNumber(e.target.value)}
                      placeholder="101"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131C28] px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Adı</label>
                    <input
                      type="text"
                      required
                      value={stFirstName}
                      onChange={(e) => setStFirstName(e.target.value)}
                      placeholder="Ayşe"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131C28] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Soyadı</label>
                    <input
                      type="text"
                      required
                      value={stLastName}
                      onChange={(e) => setStLastName(e.target.value)}
                      placeholder="Kaya"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131C28] px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#0F5C6E] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B4654] min-h-[38px]"
                  >
                    Kaydet
                  </button>
                  <div className="sm:col-span-4">
                    <input
                      type="text"
                      value={stSupportNote}
                      onChange={(e) => setStSupportNote(e.target.value)}
                      placeholder="Öğrenme desteği / oturma ihtiyacı notu (isteğe bağlı, yalnızca öğretmen görür)"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131C28] px-3 py-2 text-xs"
                    />
                  </div>
                </form>
              )}

              {/* Search Bar */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Öğrenci adı veya okul numarası ara..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F5C6E]"
                />
              </div>

              {/* Roster Table */}
              {filteredStudents.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  {classStudents.length === 0
                    ? 'Bu sınıfta henüz öğrenci yok. Tek tek ekleyebilir veya Excel dosyasından toplu aktarabilirsiniz.'
                    : 'Aramanızla eşleşen öğrenci bulunamadı.'}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 pr-4">Okul No</th>
                        <th className="py-2.5 pr-4">Adı Soyadı</th>
                        <th className="py-2.5 pr-4 text-right">Cevap Kartı</th>
                        <th className="py-2.5 text-right">İşlem</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                      {filteredStudents.map((st) => (
                        <tr key={st.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                          <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {st.schoolNumber}
                          </td>
                          <td className="py-2.5 pr-4">
                            <div className="font-medium text-slate-900 dark:text-slate-100">{st.fullName}</div>
                            {st.supportNeedNote && (
                              <div className="text-xs text-slate-500 dark:text-slate-400">{st.supportNeedNote}</div>
                            )}
                          </td>
                          <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            #{st.answerCardNumber}
                          </td>
                          <td className="py-2.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              {allClasses.filter((c) => !c.isArchived && c.id !== activeClass.id).length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTransferStudent(st);
                                    const firstOther = allClasses.find((c) => !c.isArchived && c.id !== activeClass.id);
                                    setTransferTargetClassId(firstOther?.id ?? '');
                                  }}
                                  title="Başka sınıfa taşı"
                                  className="p-2 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400"
                                >
                                  <ArrowRightLeft className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  void deleteStudentCascade(st.id);
                                  showToast(`${st.fullName} silindi.`, 'info');
                                }}
                                title="Öğrenciyi sil"
                                className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 text-slate-500 hover:text-red-600"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Transfer Student Modal */}
      {transferStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Öğrenciyi Taşı</h3>
              <button type="button" onClick={() => setTransferStudent(null)} className="p-1.5 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              <strong>{transferStudent.fullName}</strong> ({transferStudent.schoolNumber}) öğrencisini hangi sınıfa
              taşımak istiyorsunuz?
            </p>
            <select
              value={transferTargetClassId}
              onChange={(e) => setTransferTargetClassId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-3 py-2.5 text-sm"
            >
              {allClasses
                .filter((c) => !c.isArchived && c.id !== transferStudent.classId)
                .map((c) => (
                  <option key={c.id} value={c.id}>{c.name} — {c.subject}</option>
                ))}
            </select>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTransferStudent(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm"
              >
                İptal
              </button>
              <button
                type="button"
                onClick={() => void handleExecuteTransfer()}
                className="rounded-lg bg-[#0F5C6E] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B4654]"
              >
                Taşı
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Excel Import Wizard Modal */}
      {showExcelModal && activeClass && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-xl bg-white dark:bg-[#131C28] border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="w-5 h-5 text-[#0F5C6E] dark:text-[#22A6B8]" />
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Excel Öğrenci Listesi İçe Aktarma — {activeClass.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowExcelModal(false);
                  setParsedSheet(null);
                }}
                className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {/* Step 1: File selection + sample template */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-4">
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {importFileName ? `Seçilen dosya: ${importFileName}` : 'XLSX, XLS veya CSV dosyası seçin'}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Türkçe karakterler (Ç, Ğ, İ, Ö, Ş, Ü) tam olarak desteklenir. Mükerrer kayıtlar otomatik elenir.
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Örnek Şablon İndir
                  </button>
                  <label className="cursor-pointer rounded-lg bg-[#0F5C6E] px-4 py-2 text-xs font-medium text-white hover:bg-[#0B4654]">
                    Dosya Seç
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={handleExcelFileSelect}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* Step 2: Column Mapping */}
              {parsedSheet && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Okul No Sütunu *
                      </label>
                      <select
                        value={mapping.schoolNumber}
                        onChange={(e) => setMapping({...mapping, schoolNumber: e.target.value})}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-2.5 py-2 text-sm"
                      >
                        <option value="">Seçiniz</option>
                        {parsedSheet.headers.map((h) => (
                          <option key={h} value={h}>{h}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Ad Soyad (Tek Sütun)
                      </label>
                      <select
                        value={mapping.fullName || ''}
                        onChange={(e) => setMapping({...mapping, fullName: e.target.value})}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-2.5 py-2 text-sm"
                      >
                        <option value="">Ayrı sütun kullan</option>
                        {parsedSheet.headers.map((h) => (
                          <option key={h} value={h}>{h}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Adı Sütunu
                      </label>
                      <select
                        disabled={Boolean(mapping.fullName)}
                        value={mapping.firstName || ''}
                        onChange={(e) => setMapping({...mapping, firstName: e.target.value})}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-2.5 py-2 text-sm disabled:opacity-40"
                      >
                        <option value="">Seçiniz</option>
                        {parsedSheet.headers.map((h) => (
                          <option key={h} value={h}>{h}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Soyadı Sütunu
                      </label>
                      <select
                        disabled={Boolean(mapping.fullName)}
                        value={mapping.lastName || ''}
                        onChange={(e) => setMapping({...mapping, lastName: e.target.value})}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111A] px-2.5 py-2 text-sm disabled:opacity-40"
                      >
                        <option value="">Seçiniz</option>
                        {parsedSheet.headers.map((h) => (
                          <option key={h} value={h}>{h}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Step 3: Validation summary & Preview */}
                  <div className="flex flex-wrap items-center gap-4 text-xs font-medium">
                    <span className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                      Geçerli: {importSummary.valid}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-amber-700 dark:text-amber-400 tabular-nums">
                      Mükerrer (atlanacak): {importSummary.duplicates}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-red-700 dark:text-red-400 tabular-nums">
                      Hatalı satır: {importSummary.errors}
                    </span>
                  </div>

                  <div className="max-h-64 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-50 dark:bg-slate-800/70 sticky top-0">
                        <tr>
                          <th className="py-2 px-3">Satır</th>
                          <th className="py-2 px-3">Okul No</th>
                          <th className="py-2 px-3">Adı Soyadı</th>
                          <th className="py-2 px-3">Durum</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {validatedImportRows.map((row) => (
                          <tr key={row.rowIndex}>
                            <td className="py-2 px-3 font-mono tabular-nums text-slate-500">{row.rowIndex}</td>
                            <td className="py-2 px-3 font-mono tabular-nums">{row.schoolNumber || '—'}</td>
                            <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100">{row.fullName || '—'}</td>
                            <td className="py-2 px-3">
                              {row.status === 'valid' ? (
                                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Hazır
                                </span>
                              ) : row.status === 'error' ? (
                                <span className="text-red-600 dark:text-red-400">{row.message}</span>
                              ) : (
                                <span className="text-amber-700 dark:text-amber-400">{row.message}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B111A]">
              <button
                type="button"
                onClick={() => {
                  setShowExcelModal(false);
                  setParsedSheet(null);
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm text-slate-700 dark:text-slate-200"
              >
                Kapat
              </button>
              <button
                type="button"
                disabled={importSummary.valid === 0}
                onClick={() => void handleConfirmExcelImport()}
                className="rounded-lg bg-[#0F5C6E] px-5 py-2 text-sm font-medium text-white hover:bg-[#0B4654] disabled:opacity-40"
              >
                {importSummary.valid} Öğrenciyi İçe Aktar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
