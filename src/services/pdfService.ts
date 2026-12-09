import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {AttendanceRecord, LessonSession, SchoolClass, Student} from '../types/models';
import {ATTENDANCE_LABELS} from '../types/models';

let cachedRegularBase64: string | null = null;
let cachedBoldBase64: string | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Loads locally bundled DejaVuSans TTF fonts (/fonts/DejaVuSans.ttf) so Turkish characters
 * (ÇçĞğİıÖöŞşÜü) render cleanly 100% offline with zero CDN requests.
 */
export async function registerTurkishFont(doc: jsPDF): Promise<string> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return 'helvetica';
  }
  try {
    if (!cachedRegularBase64) {
      const regRes = await fetch('./fonts/DejaVuSans.ttf');
      if (regRes.ok) {
        cachedRegularBase64 = arrayBufferToBase64(await regRes.arrayBuffer());
      }
    }
    if (!cachedBoldBase64) {
      const boldRes = await fetch('./fonts/DejaVuSans-Bold.ttf');
      if (boldRes.ok) {
        cachedBoldBase64 = arrayBufferToBase64(await boldRes.arrayBuffer());
      }
    }
    if (cachedRegularBase64) {
      doc.addFileToVFS('DejaVuSans.ttf', cachedRegularBase64);
      doc.addFont('DejaVuSans.ttf', 'DejaVuSans', 'normal');
      if (cachedBoldBase64) {
        doc.addFileToVFS('DejaVuSans-Bold.ttf', cachedBoldBase64);
        doc.addFont('DejaVuSans-Bold.ttf', 'DejaVuSans', 'bold');
      }
      doc.setFont('DejaVuSans', 'normal');
      return 'DejaVuSans';
    }
  } catch {
    // Fallback safely in non-browser environments
  }
  return 'helvetica';
}

export async function generateAttendancePdf(
  schoolClass: SchoolClass,
  students: Student[],
  records: AttendanceRecord[],
  date: string,
  lessonOrder: number
): Promise<jsPDF> {
  const doc = new jsPDF({orientation: 'portrait', unit: 'mm', format: 'a4'});
  const fontName = await registerTurkishFont(doc);

  const statusMap = new Map(records.map((r) => [r.studentId, r]));
  const counts = {present: 0, absent: 0, late: 0, excused: 0, unmarked: 0};
  students.forEach((s) => {
    const st = statusMap.get(s.id)?.status ?? 'unmarked';
    counts[st]++;
  });

  doc.setFont(fontName, 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 92, 110);
  doc.text('Sınıf360 — Akıllı Yoklama Raporu', 14, 18);

  doc.setFont(fontName, 'normal');
  doc.setFontSize(10);
  doc.setTextColor(55, 65, 81);
  doc.text(
    `Sınıf: ${schoolClass.name}  |  Ders: ${schoolClass.subject}  |  Tarih: ${date}  |  ${lessonOrder}. Ders`,
    14,
    26
  );
  doc.text(
    `Özet: Geldi (${counts.present}) · Gelmedi (${counts.absent}) · Geç (${counts.late}) · İzinli (${counts.excused}) · İşaretlenmedi (${counts.unmarked})`,
    14,
    32
  );

  const sortedStudents = students
    .slice()
    .sort((a, b) => Number(a.schoolNumber) - Number(b.schoolNumber) || a.fullName.localeCompare(b.fullName, 'tr-TR'));

  autoTable(doc, {
    startY: 38,
    head: [['Okul No', 'Öğrenci Adı Soyadı', 'Yoklama Durumu', 'Not']],
    body: sortedStudents.map((s) => {
      const rec = statusMap.get(s.id);
      return [
        s.schoolNumber,
        s.fullName,
        rec ? ATTENDANCE_LABELS[rec.status] : ATTENDANCE_LABELS.unmarked,
        rec?.note || '—',
      ];
    }),
    styles: {
      font: fontName,
      fontSize: 9.5,
      cellPadding: 3,
    },
    headStyles: {
      fillColor: [15, 92, 110],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [247, 248, 250],
    },
  });

  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFontSize(8);
  doc.setTextColor(120, 128, 138);
  doc.text(
    'Bu belge öğretmenin kişisel çalışma kaydı olarak Sınıf360 ile çevrim dışı oluşturulmuştur.',
    14,
    pageHeight - 10
  );

  return doc;
}

export async function generateLessonLogPdf(
  schoolClass: SchoolClass,
  sessions: LessonSession[]
): Promise<jsPDF> {
  const doc = new jsPDF({orientation: 'portrait', unit: 'mm', format: 'a4'});
  const fontName = await registerTurkishFont(doc);

  doc.setFont(fontName, 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 92, 110);
  doc.text(`Sınıf360 — Ders Günlüğü (${schoolClass.name})`, 14, 18);

  doc.setFont(fontName, 'normal');
  doc.setFontSize(10);
  doc.setTextColor(55, 65, 81);
  doc.text(`Branş / Ders: ${schoolClass.subject}  |  Toplam Kayıt: ${sessions.length}`, 14, 26);

  autoTable(doc, {
    startY: 32,
    head: [['Tarih', 'İşlenen Konu', 'Kalınan Yer', 'Verilen Ödev', 'Sonraki Tekrar']],
    body: sessions.map((sess) => [
      `${sess.date} (${sess.lessonOrder}. ders)`,
      sess.topic || '—',
      sess.pageOrActivity || '—',
      sess.homeworkGiven || '—',
      sess.nextLessonReview || '—',
    ]),
    styles: {
      font: fontName,
      fontSize: 8.5,
      cellPadding: 2.8,
    },
    headStyles: {
      fillColor: [15, 92, 110],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
  });

  return doc;
}
