import type {BoardWidgetInstance} from '../../types/models';

export interface BuiltInBoardTemplate {
  key: string;
  name: string;
  description: string;
  widgets: Omit<BoardWidgetInstance, 'id'>[];
}

export const BUILTIN_BOARD_TEMPLATES: BuiltInBoardTemplate[] = [
  {
    key: 'normal_lesson',
    name: 'Normal Ders',
    description: 'Ders akışı zamanlayıcısı, ders hedefleri, saat ve rastgele öğrenci seçici',
    widgets: [
      {type: 'timer', title: 'Ders Sayacı', x: 1, y: 1, w: 4, h: 4, zIndex: 1, config: {}},
      {type: 'goals', title: 'Ders Hedefleri', x: 5, y: 1, w: 4, h: 4, zIndex: 2, config: {}},
      {type: 'picker', title: 'Adil Öğrenci Seçici', x: 9, y: 1, w: 4, h: 4, zIndex: 3, config: {}},
      {type: 'lesson_flow', title: 'Akıllı Ders Akışı', x: 1, y: 5, w: 6, h: 4, zIndex: 4, config: {}},
      {type: 'work_symbols', title: 'Çalışma Biçimi', x: 7, y: 5, w: 6, h: 4, zIndex: 5, config: {activeSymbol: 'normal'}},
    ],
  },
  {
    key: 'silent_reading',
    name: 'Sessiz Okuma',
    description: 'Görsel geri sayım, sessiz çalışma sembolü ve ses seviyesi göstergesi',
    widgets: [
      {type: 'work_symbols', title: 'Çalışma Biçimi', x: 1, y: 1, w: 4, h: 4, zIndex: 1, config: {activeSymbol: 'silent'}},
      {type: 'timer', title: 'Okuma Süresi', x: 5, y: 1, w: 4, h: 4, zIndex: 2, config: {}},
      {type: 'sound_meter', title: 'Sınıf Ses Göstergesi', x: 9, y: 1, w: 4, h: 4, zIndex: 3, config: {}},
      {type: 'text', title: 'Okuma Yönergesi', x: 1, y: 5, w: 12, h: 3, zIndex: 4, config: {content: 'Kitaplarımızı açalım. Süre boyunca sessizce okuyalım ve önemli bir cümleyi not alalım.'}},
    ],
  },
  {
    key: 'group_work',
    name: 'Grup Çalışması',
    description: 'Takım puan tablosu, süre sayacı, görev listesi ve ses göstergesi',
    widgets: [
      {type: 'timer', title: 'Etkinlik Süresi', x: 1, y: 1, w: 4, h: 4, zIndex: 1, config: {}},
      {type: 'scoreboard', title: 'Takım Puan Tablosu', x: 5, y: 1, w: 4, h: 4, zIndex: 2, config: {}},
      {type: 'sound_meter', title: 'Ses Seviyesi', x: 9, y: 1, w: 4, h: 4, zIndex: 3, config: {}},
      {type: 'tasks', title: 'Grup Görevleri', x: 1, y: 5, w: 6, h: 4, zIndex: 4, config: {}},
      {type: 'work_symbols', title: 'Çalışma Biçimi', x: 7, y: 5, w: 6, h: 4, zIndex: 5, config: {activeSymbol: 'group'}},
    ],
  },
  {
    key: 'individual_work',
    name: 'Bireysel Çalışma',
    description: 'Saat, geri sayım, trafik ışığı ve çalışma yönergesi',
    widgets: [
      {type: 'clock', title: 'Saat', x: 1, y: 1, w: 4, h: 4, zIndex: 1, config: {}},
      {type: 'timer', title: 'Çalışma Süresi', x: 5, y: 1, w: 4, h: 4, zIndex: 2, config: {}},
      {type: 'traffic_light', title: 'Trafik Işığı', x: 9, y: 1, w: 4, h: 4, zIndex: 3, config: {}},
      {type: 'tasks', title: 'Günlük Görevler', x: 1, y: 5, w: 12, h: 4, zIndex: 4, config: {}},
    ],
  },
  {
    key: 'exam',
    name: 'Sınav',
    description: 'Büyük dijital saat, sınav geri sayımı ve sınav kuralları metni',
    widgets: [
      {type: 'clock', title: 'Sınav Saati', x: 1, y: 1, w: 6, h: 4, zIndex: 1, config: {}},
      {type: 'timer', title: 'Kalan Süre', x: 7, y: 1, w: 6, h: 4, zIndex: 2, config: {}},
      {type: 'text', title: 'Sınav Bilgilendirmesi', x: 1, y: 5, w: 12, h: 3, zIndex: 3, config: {content: 'Sınav süresi 40 dakikadır. Adınızı, soyadınızı ve okul numaranızı yazmayı unutmayın. Başarılar dileriz.'}},
    ],
  },
  {
    key: 'presentation',
    name: 'Sunum',
    description: 'Sunum süresi sayacı, sıradaki öğrenci seçici ve ders hedefleri',
    widgets: [
      {type: 'timer', title: 'Sunum Süresi', x: 1, y: 1, w: 4, h: 4, zIndex: 1, config: {}},
      {type: 'picker', title: 'Sunum Sırası', x: 5, y: 1, w: 4, h: 4, zIndex: 2, config: {}},
      {type: 'goals', title: 'Sunum Ölçütleri', x: 9, y: 1, w: 4, h: 4, zIndex: 3, config: {}},
    ],
  },
  {
    key: 'discussion',
    name: 'Tartışma',
    description: 'Konuşma süresi, trafik ışığı, öğrenci seçici ve tartışma sorusu',
    widgets: [
      {type: 'text', title: 'Tartışma Sorusu', x: 1, y: 1, w: 8, h: 3, zIndex: 1, config: {content: 'Bugünkü tartışma sorumuz: Yenilenebilir enerji kaynakları günlük yaşamımızı nasıl dönüştürüyor?'}},
      {type: 'traffic_light', title: 'Söz Akışı', x: 9, y: 1, w: 4, h: 4, zIndex: 2, config: {}},
      {type: 'timer', title: 'Konuşma Süresi', x: 1, y: 4, w: 4, h: 4, zIndex: 3, config: {}},
      {type: 'picker', title: 'Söz Hakkı', x: 5, y: 4, w: 4, h: 4, zIndex: 4, config: {}},
    ],
  },
  {
    key: 'quiz_game',
    name: 'Bilgi Yarışması',
    description: 'Rastgele soru çarkı, takım puan tablosu, dijital zar ve geri sayım',
    widgets: [
      {type: 'wheel', title: 'Rastgele Soru Çarkı', x: 1, y: 1, w: 5, h: 5, zIndex: 1, config: {}},
      {type: 'scoreboard', title: 'Takım Puan Tablosu', x: 6, y: 1, w: 4, h: 5, zIndex: 2, config: {}},
      {type: 'dice', title: 'Dijital Zar', x: 10, y: 1, w: 3, h: 5, zIndex: 3, config: {}},
    ],
  },
  {
    key: 'think_pair_share',
    name: 'Düşün–Eşleş–Paylaş',
    description: 'Aşamalı çalışma biçimi, zamanlayıcı, yönerge ve öğrenci seçici',
    widgets: [
      {type: 'work_symbols', title: 'Aşama Sembolü', x: 1, y: 1, w: 4, h: 4, zIndex: 1, config: {activeSymbol: 'pair'}},
      {type: 'timer', title: 'Aşama Sayacı', x: 5, y: 1, w: 4, h: 4, zIndex: 2, config: {}},
      {type: 'picker', title: 'Paylaşım Seçici', x: 9, y: 1, w: 4, h: 4, zIndex: 3, config: {}},
      {type: 'text', title: 'Yönerge', x: 1, y: 5, w: 12, h: 3, zIndex: 4, config: {content: '1. Düşün (2 dk): Soruyu bireysel yanıtla. · 2. Eşleş (3 dk): Sıra arkadaşınla karşılaştır. · 3. Paylaş (5 dk): Sınıfla paylaş.'}},
    ],
  },
  {
    key: 'lesson_closing',
    name: 'Ders Sonu Değerlendirme',
    description: 'Çıkış sorusu metni, QR kod paylaşımı ve ders kapanış sayacı',
    widgets: [
      {type: 'text', title: 'Ders Sonu Çıkış Sorusu', x: 1, y: 1, w: 6, h: 4, zIndex: 1, config: {content: 'Bugün öğrendiğimiz en önemli 1 kavramı ve hala merak ettiğin 1 soruyu defterine kısaca yaz.'}},
      {type: 'qr_code', title: 'Kaynak QR Kodu', x: 7, y: 1, w: 3, h: 4, zIndex: 2, config: {}},
      {type: 'timer', title: 'Kapanış Süresi', x: 10, y: 1, w: 3, h: 4, zIndex: 3, config: {}},
    ],
  },
];
