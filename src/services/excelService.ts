import * as XLSX from 'xlsx';
import type {AttendanceRecord, SchoolClass, Student} from '../types/models';
import {ATTENDANCE_LABELS} from '../types/models';

export interface ExcelParsedSheet {
  headers: string[];
  rows: Record<string, string>[];
}

export interface ColumnMapping {
  schoolNumber: string;
  fullName?: string;
  firstName?: string;
  lastName?: string;
}

export interface ValidatedImportRow {
  rowIndex: number; // 1-based Excel row (after header)
  schoolNumber: string;
  firstName: string;
  lastName: string;
  fullName: string;
  status: 'valid' | 'duplicate_existing' | 'duplicate_in_file' | 'error';
  message?: string;
}

export function normalizeTurkish(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase('tr-TR')
    .replace(/\s+/g, ' ');
}

export function parseWorkbookBuffer(buffer: ArrayBuffer): ExcelParsedSheet {
  const wb = XLSX.read(buffer, {type: 'array'});
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) {
    return {headers: [], rows: []};
  }
  const sheet = wb.Sheets[firstSheetName];
  const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (rawMatrix.length === 0) {
    return {headers: [], rows: []};
  }

  const headers = (rawMatrix[0] as unknown[]).map((cell, idx) => {
    const str = String(cell ?? '').trim();
    return str || `Sütun ${idx + 1}`;
  });

  const rows: Record<string, string>[] = [];
  for (let i = 1; i < rawMatrix.length; i++) {
    const rawRow = rawMatrix[i] as unknown[];
    const record: Record<string, string> = {};
    let hasAnyValue = false;
    headers.forEach((h, colIdx) => {
      const val = String(rawRow[colIdx] ?? '').trim();
      if (val) hasAnyValue = true;
      record[h] = val;
    });
    if (hasAnyValue) {
      rows.push(record);
    }
  }

  return {headers, rows};
}

export function guessColumnMapping(headers: string[]): ColumnMapping {
  const findHeader = (patterns: RegExp[]): string => {
    for (const p of patterns) {
      const hit = headers.find((h) => p.test(h.toLocaleLowerCase('tr-TR')));
      if (hit) return hit;
    }
    return '';
  };

  const schoolNumber = findHeader([/okul\s*no/, /öğrenci\s*no/, /^no$/, /numara/, /sıra/]);
  const fullName = findHeader([/ad\s*soyad/, /adı\s*soyadı/, /öğrenci\s*ad/, /isim\s*soyisim/]);
  const firstName = findHeader([/^ad[ıi]?$/, /öğrenci\s*ad[ıi]/, /isim/]);
  const lastName = findHeader([/soyad[ıi]?/, /soyisim/]);

  return {
    schoolNumber: schoolNumber || headers[0] || '',
    fullName: fullName || (!firstName && !lastName ? headers[1] || '' : ''),
    firstName: fullName ? '' : firstName,
    lastName: fullName ? '' : lastName,
  };
}

export function validateStudentImportRows(
  rows: Record<string, string>[],
  mapping: ColumnMapping,
  existingStudents: Student[]
): ValidatedImportRow[] {
  const existingNumbers = new Set(
    existingStudents.map((s) => s.schoolNumber.trim().toLocaleLowerCase('tr-TR'))
  );
  const existingNames = new Set(existingStudents.map((s) => normalizeTurkish(s.fullName)));

  const seenNumbersInFile = new Set<string>();
  const seenNamesInFile = new Set<string>();

  return rows.map((row, idx) => {
    const rowIndex = idx + 2; // Excel row number (header is 1)
    const schoolNumber = (mapping.schoolNumber ? row[mapping.schoolNumber] : '')?.trim() || '';

    let firstName = '';
    let lastName = '';

    if (mapping.fullName && row[mapping.fullName]) {
      const parts = row[mapping.fullName].trim().split(/\s+/);
      if (parts.length === 1) {
        firstName = parts[0];
        lastName = '';
      } else {
        lastName = parts.pop() || '';
        firstName = parts.join(' ');
      }
    } else {
      firstName = (mapping.firstName ? row[mapping.firstName] : '')?.trim() || '';
      lastName = (mapping.lastName ? row[mapping.lastName] : '')?.trim() || '';
    }

    const fullName = [firstName, lastName].filter(Boolean).join(' ').trim();

    if (!fullName) {
      return {
        rowIndex,
        schoolNumber,
        firstName,
        lastName,
        fullName,
        status: 'error',
        message: 'Öğrenci adı boş olamaz.',
      };
    }

    if (!schoolNumber) {
      return {
        rowIndex,
        schoolNumber,
        firstName,
        lastName,
        fullName,
        status: 'error',
        message: 'Okul numarası eksik.',
      };
    }

    const numKey = schoolNumber.toLocaleLowerCase('tr-TR');
    const nameKey = normalizeTurkish(fullName);

    if (existingNumbers.has(numKey)) {
      return {
        rowIndex,
        schoolNumber,
        firstName,
        lastName,
        fullName,
        status: 'duplicate_existing',
        message: `Okul no (${schoolNumber}) bu sınıfta zaten kayıtlı.`,
      };
    }

    if (existingNames.has(nameKey)) {
      return {
        rowIndex,
        schoolNumber,
        firstName,
        lastName,
        fullName,
        status: 'duplicate_existing',
        message: `"${fullName}" bu sınıfta zaten kayıtlı.`,
      };
    }

    if (seenNumbersInFile.has(numKey) || seenNamesInFile.has(nameKey)) {
      return {
        rowIndex,
        schoolNumber,
        firstName,
        lastName,
        fullName,
        status: 'duplicate_in_file',
        message: 'Excel dosyası içinde mükerrer kayıt.',
      };
    }

    seenNumbersInFile.add(numKey);
    seenNamesInFile.add(nameKey);

    return {
      rowIndex,
      schoolNumber,
      firstName,
      lastName,
      fullName,
      status: 'valid',
    };
  });
}

export function buildSampleStudentTemplateBuffer(): Uint8Array {
  const data = [
    ['Okul No', 'Adı', 'Soyadı'],
    ['101', 'Ahmet', 'Yılmaz'],
    ['102', 'Ayşe', 'Şahin'],
    ['103', 'Mehmet', 'Öztürk'],
    ['104', 'Zeynep', 'Çelik'],
    ['105', 'İpek', 'Güneş'],
  ];
  const ws = XLSX.utils.aoa_to_sheet(data);
  ws['!cols'] = [{wch: 12}, {wch: 20}, {wch: 20}];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Öğrenci Listesi');
  return XLSX.write(wb, {type: 'array', bookType: 'xlsx'}) as Uint8Array;
}

export function buildAttendanceExcelBuffer(
  schoolClass: SchoolClass,
  students: Student[],
  records: AttendanceRecord[],
  date: string,
  lessonOrder: number
): Uint8Array {
  const statusMap = new Map(records.map((r) => [r.studentId, r]));
  const rows = [
    ['Sınıf360 — Yoklama Raporu'],
    [`Sınıf: ${schoolClass.name}`, `Ders: ${schoolClass.subject}`, `Tarih: ${date}`, `Ders Saati: ${lessonOrder}. Ders`],
    [],
    ['Okul No', 'Adı Soyadı', 'Durum', 'Not'],
    ...students
      .slice()
      .sort((a, b) => Number(a.schoolNumber) - Number(b.schoolNumber) || a.fullName.localeCompare(b.fullName, 'tr-TR'))
      .map((st) => {
        const rec = statusMap.get(st.id);
        const status = rec ? ATTENDANCE_LABELS[rec.status] : ATTENDANCE_LABELS.unmarked;
        return [st.schoolNumber, st.fullName, status, rec?.note || ''];
      }),
  ];

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{wch: 12}, {wch: 30}, {wch: 18}, {wch: 32}];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `${schoolClass.name} Yoklama`);
  return XLSX.write(wb, {type: 'array', bookType: 'xlsx'}) as Uint8Array;
}

export function buildClassRosterExcelBuffer(schoolClass: SchoolClass, students: Student[]): Uint8Array {
  const rows = [
    ['Okul No', 'Adı', 'Soyadı', 'Adı Soyadı', 'Cevap Kartı No'],
    ...students
      .slice()
      .sort((a, b) => Number(a.schoolNumber) - Number(b.schoolNumber) || a.fullName.localeCompare(b.fullName, 'tr-TR'))
      .map((s) => [s.schoolNumber, s.firstName, s.lastName, s.fullName, String(s.answerCardNumber)]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{wch: 12}, {wch: 18}, {wch: 18}, {wch: 28}, {wch: 16}];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, schoolClass.name);
  return XLSX.write(wb, {type: 'array', bookType: 'xlsx'}) as Uint8Array;
}
