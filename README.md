# Sınıf360 — Sınıfın bütün ihtiyaçları tek bir ekranda.

**Sınıf360**, Türkiye'deki ilkokul, ortaokul ve lise öğretmenlerinin sınıfa girdiği andan dersin bitimine kadar ihtiyaç duyduğu sınıf yönetimi, ders akışı, yoklama, oturma planı, etkileşimli tahta araçları ve ders günlüğü süreçlerini tek bir çevrim dışı (offline-first) platformda birleştiren modüler eğitim yazılımıdır.

---

## 1. Yazılım Mimarisi

- **Çevrim Dışı Öncelikli (Offline-First) & PWA:** İlk yüklemeden sonra internet bağlantısı olmadan tüm temel modüller çalışır. Yazı tipleri (`Plus Jakarta Sans`, `DM Sans`, `JetBrains Mono`), ikonlar (`Lucide`) ve PDF Türkçe fontları (`DejaVuSans.ttf`) yerel olarak paketlenmiştir; çalışma anında zorunlu CDN bağımlılığı yoktur.
- **Yerel İlişkisel Veri Tabanı:** `IndexedDB` üzerinde `Dexie.js` (sürüm geçişli şema). Tüm 24 temel varlık tablosu tanımlanmıştır; silme ve öğrenci nakil işlemleri ilişkisel bütünlük içinde yürütülür.
- **Durum Yönetimi ve İkinci Ekran Senkronizasyonu:** `Zustand` + duvar saati tabanlı (wall-clock) kalıcı zamanlayıcı motoru + `BroadcastChannel` (`?display=classroom`) ile öğretmen ekranı ve etkileşimli tahta/sınıf projeksiyonu arasında anlık senkronizasyon.
- **KVKK ve Gizlilik Tasarımı:** Varsayılan olarak harici sunucuya veri aktarımı yapılmaz. Kamera ve mikrofon yalnızca ilgili araç açıkken kullanılır ve kapatıldığında donanım akışları anında serbest bırakılır. Ses veya görüntü kaydı tutulmaz. Öğretmen Modu / Sınıf Modu ayrımıyla kişisel veriler etkileşimli tahtada gizlenir.

### Klasör Yapısı

```text
public/
  fonts/DejaVuSans.ttf & DejaVuSans-Bold.ttf   # Çevrim dışı Türkçe PDF fontları
  icon.svg, pwa-192x192.png, pwa-512x512.png, pwa-maskable-512x512.png, apple-touch-icon.png
src/
  components/layout/   # PWAInstallButton, OfflineIndicator, ScreenLockModal, SecondScreenView
  db/                  # database.ts (24 tablo Dexie şeması), demoSeed.ts (izole örnek veriler)
  hooks/               # usePWAInstall.ts, useOnlineStatus.ts
  modules/
    dashboard/         # Ana Kontrol Paneli
    classes/           # Sınıf & Öğrenci Yönetimi + Excel İçe/Dışa Aktarma Sihirbazı
    timetable/         # Haftalık Ders Programı
    seating/           # Sürükle-Bırak Etkileşimli Oturma Planı & 7'li Hızlı İşlem Menüsü
    attendance/        # Akıllı Yoklama + Geçmiş Kayıtlar + Excel/PDF Raporları
    picker/            # Adil Söz Hakkı & Öğrenci Seçici + Öğretmen Özel Grafiği
    groups/            # Grup Oluşturucu & Takım Puan Yönetimi
    sound/             # Web Audio API Göreli Sınıf Ses Göstergesi + Manuel Mod
    live/              # Özelleştirilebilir Canlı Ders Ekranı + 10 Hazır Şablon + 16 Araç
    whiteboard/        # Çok Sayfalı Dijital Yazı Tahtası + Ekran Perdesi
    log/               # "Nerede Kalmıştık?" & Ders Günlüğü + PDF Çıktısı
    settings/          # Tema, Kontrast, Yazı Ölçeği, Ekran Kilidi, AES-GCM Şifreli Yedekleme
  services/            # excelService.ts, pdfService.ts, pickerEngine.ts, groupEngine.ts, backupService.ts
  store/               # useAppStore.ts (Zustand + BroadcastChannel + Kalıcı Ders Sayacı)
  types/               # models.ts (24 veri modeli tipi)
  tests/               # sinif360.test.ts (Vitest + fake-indexeddb kabul testleri)
```

---

## 2. Veri Modelleri (24 İlişkisel Tablo)

`src/types/models.ts` ve `src/db/database.ts` içinde tanımlı tablolar:

1. `teacherSettings` — Öğretmen profili, tema, yüksek kontrast, yazı boyutu, PIN özeti, favori araçlar
2. `academicYears` — Eğitim-öğretim yılları ve arşiv durumu
3. `classes` — Sınıflar, şubeler, branşlar, derslikler ve arşiv durumu
4. `students` — Yalnızca gerekli öğrenci bilgileri, okul numarası, cevap kartı numarası, destek notu
5. `enrollments` — Öğrenci-sınıf kayıt ve nakil geçmişi
6. `seatingPlans` — Satır/sütun, sıra düzeni, sabit oturma kilitleri ve kayıtlı oturma planları
7. `attendanceRecords` — Tarih ve ders saati bazlı yoklama kayıtları
8. `lessonSessions` — "Nerede Kalmıştık?" ders günlüğü oturumları ve tahta çizim kayıtları
9. `lessonPlans` — Özelleştirilebilir ders aşamaları ve plan şablonları
10. `timetable` — Pazartesi–Cuma haftalık ders programı
11. `participationRecords` — Söz hakkı, aktif katılım ve ödev kontrolü kayıtları
12. `assignments` — Ödev ve sınıf görevleri
13. `assignmentSubmissions` — Öğrenci bazlı ödev durumları
14. `questionBank` — Soru bankası varlık modeli (Aşama 2 altyapısı)
15. `assessmentSessions` — Hızlı ölçme-değerlendirme oturumları (Aşama 2 altyapısı)
16. `assessmentResponses` — Öğrenci/kart yanıtları (Aşama 2 altyapısı)
17. `answerCards` — ArUco / işaret tabanlı cevap kartı eşleştirmeleri (Aşama 2 altyapısı)
18. `learningOutcomes` — Türkiye Yüzyılı Maarif Modeli öğrenme çıktıları (Aşama 3 altyapısı)
19. `learningEvidence` — Somut öğrenme kanıtları (Aşama 3 altyapısı)
20. `teacherNotes` — Yalnızca Öğretmen Modunda görünen gözlem ve destek notları
21. `reviewSchedules` — Aralıklı tekrar planlayıcısı (Aşama 3 altyapısı)
22. `resources` — Ders materyali kütüphanesi (Aşama 3 altyapısı)
23. `boardLayouts` — Kaydedilmiş özel Canlı Ders Ekranı şablonları
24. `reminders` — Ödev kontrolü, yaklaşan sınavlar ve öğretmen hatırlatmaları

---

## 3. Ekran Haritası

| Ekran | Kısayol | Açıklama | Sınıf Modu Davranışı |
| :--- | :--- | :--- | :--- |
| **Ana Ekran** | `Alt + 1` | Tarih/saat, bugünkü program, sıradaki ders, sınıflar, Dersimi Başlat, Nerede Kalmıştık, hatırlatmalar | Yoklama sayıları ve özel hatırlatmalar gizlenir |
| **Canlı Ders Ekranı** | `Alt + 2` | 10 hazır şablon, 16 sürükle-bırak araç, özel şablon kaydetme, tam ekran | Öğrencilere gösterilmek üzere tam erişilebilir |
| **Sınıflar & Excel** | — | Sınıf ekleme/arşivleme, öğrenci ekleme/taşıma, sütun eşleştirmeli Excel içe/dışa aktarma | Kişisel liste gizlenir |
| **Ders Programı** | — | 5 gün × 8 saatlik haftalık program düzenleyici | Genel ders saatleri görünür |
| **Oturma Planı** | `Alt + 4` | Sürükle-bırak düzen, sabit oturma kilidi, rastgele yer değiştirme, 7'li hızlı menü | Yoklama ve öğretmen notları gizlenir |
| **Akıllı Yoklama** | `Alt + 3` | 5 durumlu tek dokunuşla yoklama, geçmiş düzenleme, Türkçe Excel & PDF çıktısı | Tamamen gizlenir |
| **Öğrenci Seçici** | `Alt + 5` | 5 adil seçim yöntemi, devamsızları otomatik hariç tutma, erteleme | Haftalık dağılım grafiği gizlenir |
| **Gruplar** | — | 4 yöntemle dengeli grup oluşturma, sürükle-bırak taşıma, takım puan tablosu | Öğrencilerle paylaşılabilir |
| **Ses Göstergesi** | — | Web Audio API göreli ses ölçümü, 5 çalışma modu, sürekli aşım uyarısı, manuel mod | Öğrencilerle paylaşılabilir |
| **Yazı Tahtası** | — | Kalem, fosforlu, silgi, şekiller, ok, metin, kareli/çizgili zemin, ekran perdesi, PNG & günlük kaydı | Öğrencilerle paylaşılabilir |
| **Ders Günlüğü** | — | Nerede Kalmıştık özeti, yeni ders kaydı, PDF dışa aktarma | Öğretmen özel notları gizlenir |
| **Ayarlar & Yedekleme** | — | Açık/koyu tema, yüksek kontrast, tahta yazı ölçeği, PIN kilidi, AES-GCM şifreli yedek | Öğretmen yapılandırması |
| **İkinci Ekran** | `?display=classroom` | BroadcastChannel ile senkronize saf sınıf projeksiyon ekranı | Yalnızca sayaç ve söz hakkı alanı |

---

## 4. Geliştirme Durumu (Tamamlanan ve Planlanan Aşamalar)

### Tamamlanan Özellikler — Aşama 1 (Çalışan ve Test Edilmiş Temel Sürüm)
- Ana kontrol paneli, canlı tarih/saat, sıradaki ders ve tek dokunuşla **Dersimi Başlat** akışı
- Sınıf oluşturma, arşivleme, öğrenci ekleme, sınıflar arası nakil ve **sütun eşleştirmeli Excel (.xlsx) içe/dışa aktarma** (hata ve mükerrer kontrolü dahil)
- Haftalık ders programı düzenleyici
- Sürükle-bırak etkileşimli oturma planı, sabit oturma kilidi, geçmiş düzen kayıtları ve 7'li hızlı işlem menüsü
- 5 durumlu akıllı yoklama sistemi, geçmiş yoklama düzenleme, Türkçe karakter destekli **Excel ve PDF** raporları
- Adil söz hakkı ve öğrenci seçici (5 yöntem, devamsız hariç tutma, öğretmen özel haftalık grafik)
- Grup oluşturucu ve takım puan yönetimi (sürükle-bırak destekli)
- Akıllı ders akışı ve duvar saati tabanlı kalıcı zamanlayıcı (sayfa değişiminde bozulmaz)
- Web Audio API mikrofon destekli göreli sınıf ses göstergesi + donanımsız manuel mod
- Özelleştirilebilir canlı ders ekranı (10 hazır şablon, 16 çalışan araç, özel şablon kaydetme)
- Çok sayfalı dijital yazı tahtası (çizim araçları, şekiller, ekran perdesi, PNG dışa aktarma, günlüğe kayıt)
- "Nerede Kalmıştık?" ve ders günlüğü + PDF dışa aktarma
- Öğretmen Modu / Sınıf Modu (`F2`), ikinci ekran senkronizasyonu (`?display=classroom`), PIN ekran kilidi
- JSON ve **AES-GCM (PBKDF2-SHA256) şifreli yedekleme ve geri yükleme**
- İzole örnek veri yükleme / tek tuşla temizleme ve KVKK tam veri silme
- Çevrim dışı PWA (`vite-plugin-pwa`, Service Worker, uygulama içi yükleme düğmesi)

### Sonraki Aşamalar (Planlanan — Şema Altyapısı Hazır, Arayüz Geliştirilecek)
- **Aşama 2 — Ölçme ve Değerlendirme:** Sınıf360 Scan (kamera + ArUco cevap kartı okuma ve PDF kart üretici), soru bankası, hızlı değerlendirme/çıkış bileti, optik form okuma (OpenCV.js) ve genişletilmiş raporlama.
- **Aşama 3 — Öğretim ve Öğrenme Modülleri:** Materyal kütüphanesi, ödev/görev çizelgesi, Türkiye Yüzyılı Maarif Modeli Öğrenme Radarı, aralıklı tekrar planlayıcı ve oyunlaştırılmış öğrenme motoru.
- **Aşama 4 — Gelişmiş Özellikler:** İsteğe bağlı yapay zekâ öğretmen asistanı, yerel ağ üzerinden telefon kamerası tarama bağlantısı ve kurulum paketleri.

---

## 5. Kurulum ve Çalıştırma Komutları

Gereksinimler: Node.js 20+ ve güncel Chromium tabanlı tarayıcı (Windows / Pardus).

```bash
# 1. Bağımlılıkları yükleyin
npm install

# 2. Geliştirme sunucusunu başlatın (http://localhost:3000)
npm run dev

# 3. Otomatik işlevsellik ve kabul testlerini çalıştırın
npm test

# 4. TypeScript tip denetimi
npm run lint

# 5. Üretim derlemesi (PWA Service Worker ve yerel varlıklar dahil)
npm run build

# 6. GitHub Pages ve Tek Dosya HTML derlemesi (docs/index.html)
npm run build:html
```

---

## 5.1. GitHub Pages ve HTML Olarak Yayınlama

Proje, GitHub Pages alt yollarında (`https://kullanici.github.io/sinif360/`) ve doğrudan statik HTML olarak sorunsuz çalışacak biçimde yapılandırılmıştır:

1. **En Hızlı Yol (Hazır `/docs` Klasörü — Tek Dosya HTML):**
   - Projeyi GitHub deponuza yükleyin.
   - GitHub deposunda **Settings → Pages → Build and deployment** bölümünden **Deploy from a branch** seçin.
   - Branch olarak **`main`**, klasör olarak **`/docs`** seçip **Save** düğmesine basın.
   - `docs/index.html` tüm JavaScript, CSS ve yazı tiplerini tek HTML dosyasında gömülü olarak barındırır; `docs/.nojekyll` sayesinde yol hatası olmadan anında yayına girer.
2. **Otomatik Güncelleme (GitHub Actions + Tam PWA):**
   - **Settings → Pages → Source** bölümünden **GitHub Actions** seçin.
   - `.github/workflows/deploy-pages.yml` iş akışı her `main` güncellemesinde testleri çalıştırır ve PWA destekli sürümü otomatik yayınlar.
3. **Doğrudan Tek HTML Dosyası Olarak Kullanım:**
   - `docs/index.html` dosyasını bilgisayarınıza indirip Chromium/Edge/Firefox tarayıcısında açarak da kullanabilirsiniz (mikrofon erişimi için tarayıcı gereği HTTPS veya `localhost` gerekir).

---

## 6. Manuel Donanım Test Yönergesi

Otomatik test ortamında fiziksel donanım erişimi bulunmadığından aşağıdaki senaryoları gerçek sınıfta veya test cihazında doğrulayın:

1. **Mikrofon Testi (`Ses Göstergesi`):** HTTPS veya `localhost` üzerinde **Mikrofonu Başlat** düğmesine basın. İzin verildiğinde konuşma yoğunluğuyla göreli çubuğun yükseldiğini, **Mikrofonu Kapat** veya başka ekrana geçildiğinde tarayıcı sekmesindeki mikrofon simgesinin anında kapandığını doğrulayın.
2. **Mikrofon İzni Reddi:** Tarayıcı izin istemini reddedin; uygulamanın hata vermeden otomatik **Manuel Mod** sürgüsüne geçtiğini doğrulayın.
3. **Dokunmatik Etkileşimli Tahta Testi (1920×1080 ve 1366×768):** `Ayarlar` bölümünden **Tahta** yazı boyutunu ve gerekirse **Yüksek Kontrast** seçeneğini açıp `Dijital Yazı Tahtası` ve `Oturma Planı` ekranlarında parmak/kalem ile çizim ve yerleştirme yapın.
4. **Çevrim Dışı Çalışma:** Uygulama bir kez yüklendikten sonra ağ bağlantısını kesin; ekranın sol altında çevrim dışı bildirimini görürken yoklama, oturma planı ve canlı ders araçlarının kesintisiz çalıştığını doğrulayın.
5. **İkinci Ekran Senkronizasyonu:** Tarayıcıda ikinci bir sekmede `/?display=classroom` adresini açıp ikinci monitöre/etkileşimli tahtaya taşıyın; öğretmen ekranında zamanlayıcıyı başlattığınızda ve öğrenci seçtiğinizde projeksiyon ekranının canlı güncellendiğini doğrulayın.
