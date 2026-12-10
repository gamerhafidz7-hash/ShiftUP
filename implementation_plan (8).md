# Coucou — Edisi Pribadi (Windows Tauri 2 & Android Advance)

Cetak biru arsitektur lengkap untuk memodifikasi fork resmi **Coucou (Windows Tauri 2 + Android Companion)** menjadi asisten notch harian pribadi yang berpusat pada **Antigravity**, **Gemini API**, utilitas produktivitas harian (Home Dashboard, Cuaca, Jadwal, Salat, Notes, PC Monitor, Clipboard lintas perangkat), dan **Android Dynamic Island** dengan sinkronisasi Wi-Fi lokal (LAN) tanpa cloud.

---

## Keputusan Terkonfirmasi & Catatan Penting

> [!IMPORTANT]
> Rencana ini disusun sebagai **panduan arsitektur eksekusi lokal di Antigravity** (tanpa membangun atau mengubah versi web preview) dengan seluruh preferensi utamamu sudah dikunci di bawah ini.

- **Fokus Pekerjaan**: Rencana arsitektur dan roadmap implementasi lengkap untuk dieksekusi langsung pada codebase lokal di Antigravity; tidak membuat atau mengubah prototipe web preview.
- **Basis Kode Desktop Windows**: Mem-fork modul desktop **Tauri 2 (Rust + TypeScript)** bawaan Coucou, mempertahankan fondasi hook relay (`coucou-hook`), mesin karakter Mochi, dan infrastruktur keamanan lokal yang sudah teruji.
- **Arsitektur Sinkronisasi PC ↔ Android**: **100% Wi-Fi lokal (LAN)** menggunakan TLS self-signed dengan *certificate pinning*, QR pairing, dan mDNS discovery (`_coucou._tcp`)—tanpa server cloud eksternal, diperluas secara aditif dari protokol `AndroidLink v1`.
- **Pilihan Rekomendasi Bawaan *(dapat disesuaikan saat eksekusi)***:
  - **Metode Perhitungan Jadwal Salat**: Menggunakan perhitungan astronomis offline (metode **Kemenag RI** sebagai default, dengan opsi MWL/ISNA/Umm al-Qura) berbasis koordinat lokal agar bekerja 100% tanpa API key dan tanpa ketergantungan internet.
  - **Sumber Cuaca**: Menggunakan **Open-Meteo** (gratis, tanpa API key, tanpa akun) dengan cache lokal 30 menit agar tetap selaras dengan prinsip *Private by Design*.
  - **Kontrol YouTube Music**: Menggunakan **Windows Global System Media Transport Controls (SMTC)** sebagai jalur utama (otomatis mendukung YouTube Music PWA, Chrome/Edge, maupun aplikasi desktop tanpa login OAuth tambahan), dengan deteksi progres/seek via jembatan ekstensi opsional jika dibutuhkan seek presisi.

---

## 1. Gambaran Umum & Konsep Inti

### Apa yang Dibangun
**Coucou Edisi Pribadi** berevolusi dari sekadar pemantau agen coding menjadi **pusat kendali harian di tepi atas layar (Windows Notch/Island) dan di kamera cutout HP Android**. Mochi tetap menjadi representasi visual hidup dari status sistem—tetapi kini tidak hanya bereaksi saat **Antigravity**, **DeepSeek**, **OpenCode**, atau **Hermes** bekerja atau meminta izin, melainkan juga mengingatkan jadwal harian, waktu salat, menampilkan cuaca, mengontrol **YouTube Music**, memantau performa CPU/RAM/GPU PC, mencatat rapat tanpa bot via **Gemini API**, hingga menyinkronkan clipboard dan catatan secara instan antara PC dan HP Android.

### Persona & Konteks Penggunaan
Dirancang khusus untuk **penggunaan pribadi harian** (*single-user, private by design*) di ekosistem **Windows 10/11 + Android 11+**. Tidak ada sistem akun publik, tidak ada telemetri, dan seluruh kredensial (Gemini API, DeepSeek, layanan dev/produktivitas) dikunci di **Windows Credential Manager** dan **Android Keystore**.

### Nilai Utama
- **Satu Permukaan Tanpa Pindah Jendela**: Seluruh alur kerja coding (approval izin, diff file, pertanyaan agen, terminal jump), komunikasi (Outlook, WhatsApp), suara (Flow Dictation, Notetaker, OK Coucou), dan kebutuhan harian (jam, cuaca, jadwal, salat, notes, utilitas) hadir dalam satu gestur hover/hotkey di notch.
- **Kedaulatan Data & Privasi Penuh**: Seluruh penyimpanan historis berada di SQLite lokal terenkripsi; sinkronisasi PC ↔ Android hanya melewati jaringan Wi-Fi lokal terpinning; audio rapat dihapus otomatis segera setelah transkrip Gemini selesai.
- **Konsistensi Kontrak Coucou**: Seluruh fitur bawaan Coucou yang tidak diganti tetap berjalan utuh (Mochi Canvas engine, 11+ kostum musiman, 28 efek suara kustom, Coucoudoro, Mochi's Room, Mochi on Desktop, Corner Mode, Weekly Recap, Demo Mode, 16 bahasa).

---

## 2. Pengalaman Pengguna & Desain Visual

### Alur Pengguna Utama (Key User Flows)
1. **Layar Idle → Home Dashboard**: Saat tenang, notch dapat berada dalam mode *compact bar* (menampilkan jam, tanggal + suhu cuaca singkat, hitung mundur waktu salat berikutnya, indikator CPU/RAM ringkas, dan mini-bar YouTube Music saat memutar) atau *Invisible when idle* yang muncul halus saat kursor menyentuh tepi atas layar. Klik atau tekan hotkey global membuka **Home Dashboard** terpadu.
2. **Siklus AI Agent (Antigravity / DeepSeek / OpenCode / Hermes)**: Saat agen mulai bekerja, Mochi berubah warna sesuai identitas agen dan ticker menampilkan langkah baca/edit/run secara live. Perubahan kode muncul sebagai tautan diff (`+N −M`) yang bisa diklik. Jika Antigravity (di luar aturan izin bawaannya) atau OpenCode/Hermes meminta izin atau bertanya (`AskUserQuestion`), kartu konfirmasi naik langsung di notch PC **dan** secara bersamaan di layar HP Android (dengan gerbang sidik jari untuk *Allow*).
3. **Suara & Dikte Cloud Gemini**:
   - *Flow Dictation*: Tahan pintasan di aplikasi Windows mana pun → *Floating Pill* 9 titik bereaksi terhadap amplitudo mikrofon → lepas tombol → audio dikirim ke Gemini untuk transkripsi + perapian gaya per aplikasi (*as said / natural / polished*) + ekspansi snippet/kamus → teks ditempel di kursor sambil memulihkan isi clipboard sebelumnya.
   - *Notetaker*: Klik rekam panggilan di Floating Pill / Notch → rekam audio sistem (WASAPI loopback) + mikrofon tanpa bot → setelah berhenti, Gemini menyusun transkrip per pembicara, ringkasan, poin penting, dan daftar tugas ke halaman Notes → buffer audio langsung dimusnahkan.
   - *« OK Coucou »*: Panggil suara / hotkey → sesi suara real-time Gemini Live membuka jalur percakapan dua arah dengan tool-calling non-blocking (cek jadwal/salat, kendali YouTube Music, cek Stripe/GitHub/Notion, ganti pill, siapkan draft Outlook yang baru terkirim setelah klik manual).
4. **Harian & Sinkronisasi Lintas Perangkat**: Copy teks di Windows → langsung muncul di riwayat Clipboard PC dan otomatis tersinkron ke HP Android (dengan opsi filter item sensitif). Edit jadwal atau catatan di HP Android → otomatis memperbarui SQLite PC saat terhubung di Wi-Fi yang sama; Mochi di desktop maupun di Android Dynamic Island ikut memicu pengingat.

### Identitas Visual & Tema
- **Arah Estetika**: *Tactile Dark Obsidian Utility* — mempertahankan karakter ikonik notch Coucou (permukaan hitam pekat yang menyatu dengan bezel layar dan telinga kurva terbalik halus) sambil menerapkan disiplin desain dashboard presisi untuk Home Dashboard, Notes, dan System Monitor agar tetap padat informasi tanpa terasa penuh sesak.
- **Palet Warna & Proporsi (60-30-10)**:
  - **60% Kanvas Netral Gelap**: `--surface-notch` (`#0A0B0E`), `--surface-canvas` (`#111318`) dengan dukungan mode terang opsional pada jendela penuh Notes/Settings dan aplikasi Android (`--surface-light: #F8FAFC`).
  - **30% Permukaan Struktural**: `--surface-panel` (`#171A21`), garis pemisah tipis `1px` (`rgba(255, 255, 255, 0.08)`), kontras teks WCAG AA (`#F4F6FA` primer, `#9CA3AF` sekunder).
  - **10% Aksen Semantik Terkontrol**: Warna hanya menandakan status hidup atau identitas agen/layanan—**Biru** (`#3B82F6`) bekerja, **Amber** (`#F59E0B`) menunggu izin/peringatan, **Hijau Emerald** (`#10B981`) selesai/normal/waktu salat tenang, **Merah Crimson** (`#EF4444`) error/beban PC tinggi, **Cyan** (`#06B6D4`) pertanyaan agen. Setiap status warna wajib berpasangan dengan label teks atau ikon eksplisit (bukan warna saja).
- **Tipografi & Hierarki (Aturan 2+1 Font)**:
  - *Display & UI Utama*: `Plus Jakarta Sans` (bobot 400 & 600–700, kompensasi optik `+0.01em` di mode gelap) untuk keterbacaan tajam di ukuran 12px–14px pada notch dan Notes.
  - *Data, Jam, Diff & PC Telemetry*: `JetBrains Mono` dengan `font-variant-numeric: tabular-nums` wajib pada jam, hitung mundur salat, persentase CPU/RAM/GPU, kuota agen, harga kripto, dan timer Coucoudoro agar angka tidak bergeser (*zero jitter*).
- **Komposisi Spasial & Disiplin Anti-Clutter**:
  - **Single-Elevation Depth**: Tidak ada kartu berlapis di dalam kartu; modul di Home Dashboard dipisahkan dengan grid bersih, ruang napas terukur, dan garis tipis `1px`.
  - **Zero-Pill untuk Metadata Statis**: Tanggal, suhu cuaca, persentase CPU/RAM, dan stempel waktu ditampilkan sebagai teks bersih terpisah oleh pemisah tipografi (`·` atau `/`). Elemen berbentuk tombol/pill hanya dipakai untuk kontrol interaktif nyata (Active Pills agen & layanan, tab modul, tombol aksi).
  - **Ergonomi Mobile Android**: Target sentuh minimum `48dp × 48dp`, aksi utama (*Allow/Deny*, *Quick Note*, *Clipboard Paste*, navigasi tab) diletakkan di zona ibu jari bawah, sedangkan **Android Dynamic Island** di kamera cutout memanfaatkan ekspansi pegas singkat (`<= 200ms`) yang mematuhi kebijakan *Reduce Motion*.

```text
┌────────────────────────────────────────────────────────────────────────────┐
│  [Home] [Chat] [Notes] [+]    14:25 · Sel 2 Des · 29°C · Ashar -00:48     │
│  [CPU 18% · RAM 46%]          [♪ YTM: Lofi Beats ⏯ ⏭]      [Kuota] [✕]   │
├──────────────────────────────┬─────────────────────────────────────────────┤
│                              │  Jadwal Berikutnya     │  Catatan Cepat     │
│   ╭──────╮   Antigravity     │  15:30 Sync Proyek     │  ☑ Cek PR backend  │
│   │ ◉  ◉ │   my-app          │  19:00 Review UI       │  ☐ Beli kopi       │
│   ╰──────╯   LoginForm +11−5 ├────────────────────────┴────────────────────┤
│   (Mochi)    Menjalankan tes │  [Antigravity] [DeepSeek] [OpenCode] [Hrms] │
│                              │  [YTM] [Outlook] [WA] [Notion] [GitHub] ... │
└──────────────────────────────┴─────────────────────────────────────────────┘
```

### Umpan Balik Interaktif & Gerakan
- Transisi ekspansi notch/island dan perubahan tab menggunakan kurva pegas cepat (`<= 200ms`, animasi khusus properti kompositor `transform`/`opacity`).
- **0% CPU saat tersembunyi**: Loop animasi Canvas Mochi, polling PC Monitor, dan animasi visualizer 9 titik berhenti total saat island tersembunyi atau layar terkunci.
- Seluruh panel data (Notes, Jadwal, Clipboard, Mail, Crypto, Layanan) wajib memiliki 4 status lengkap: terisi, kosong dengan tombol aksi pertama, memuat (*skeleton* tanpa loncatan layout), dan error yang dapat dicoba ulang.

---

## 3. Keputusan Produk & Trade-Off Utama

### Keputusan 1: Fork Tauri 2 Asli vs Membangun Ulang dari Nol
- **Pendekatan Terpilih**: Mem-fork folder `windows/` berbasis **Tauri 2 (Rust + TypeScript)** dan mempertahankan kontrak ID pill serta `coucou-hook.exe`.
- **Alasan**: Menghemat berminggu-minggu pengerjaan ulang pada integrasi Win32 yang paling rumit (named pipe `\\.\pipe\coucou-<SID>`, overlay transparan bebas-fokus di tepi atas layar, `agy_rules` untuk Antigravity, server TLS `phone_link`, dan Classic Outlook COM).
- **Alternatif yang Ditinggalkan**: Electron (konsumsi RAM jauh lebih tinggi saat standby 24 jam di desktop) atau membangun Tauri dari nol (risiko mengulang bug fokus jendela Win32 dan protokol LAN Android).

### Keputusan 2: Full Gemini API untuk Suara, Dikte & Notetaker (Menggantikan Parakeet Lokal)
- **Pendekatan Terpilih**: Memindahkan seluruh pipeline suara—*Flow Dictation Anywhere*, *Dictate in Chat*, *Notetaker*, *AI Cleanup*, dan *« OK Coucou »*—ke **Gemini API** langsung dari proses backend Rust/sidecar lokal (kunci hanya dibaca dari Windows Credential Manager, tidak pernah diekspos ke frontend WebView).
- **Pemetaan Model Gemini yang Presisi**:
  - **Transkripsi Audio Dikte & Rapat**: `gemini-3.5-transcribe` untuk klip push-to-talk dan rekaman rapat (dengan instruksi diarisasi pembicara), atau `gemini-3.5-transcribe-live` untuk transkripsi streaming real-time 16kHz PCM.
  - **AI Cleanup, Kamus, Snippet, Terjemahan & Chat Cepat**: `gemini-4-hydrogen` (`ThinkingLevel.LOW` + JSON `responseSchema`) demi latensi minimal saat menempel teks hasil dikte.
  - **Analisis Kompleks (Screen Capture, File Drop, Ringkasan Rapat Mendalam, Mail Plan)**: `gemini-4-neon`.
  - **« OK Coucou » Voice Assistant (Jarvis)**: `gemini-3.8-live` / `gemini-3.8-live-extended-thinking` via **Gemini Live API** (input 16kHz PCM, output 24kHz PCM, tool calling dengan `Behavior.NON_BLOCKING` agar Mochi tetap responsif sambil mengambil data lokal/layanan), dengan fallback TTS ringan `gemini-3.8-flash-lite-tts`.
- **Alasan**: Menghilangkan kebutuhan unduh model lokal ~650 MB (Parakeet yang hanya dioptimalkan untuk Apple Silicon), memberikan akurasi Bahasa Indonesia + campur Inggris (*code-switching*) jauh lebih unggul, dan menyatukan seluruh pipeline AI di satu ekosistem API.
- **Trade-Off**: Membutuhkan koneksi internet saat dikte/suara; diatasi dengan pesan status offline yang jelas serta antrean coba ulang sementara untuk rekaman Notetaker sebelum dihapus.

### Keputusan 3: Ekstensi Protokol LAN `AndroidLink` (Additive Capabilities) vs Cloud Sync
- **Pendekatan Terpilih**: Mempertahankan protokol `AndroidLink v1` di atas TLS self-signed terpinning + QR pairing + mDNS, lalu menambahkan **capability negotiation** baru (`clipboard`, `schedule`, `notes`, `prayer`, `ytmusic`, `launch_any`) pada jabat tangan `hello` / `welcome`.
- **Alasan**: Klien Android dan desktop tetap 100% kompatibel dengan aturan keamanan ketat Coucou (pinning sertifikat SHA-256, token 192-bit, *BiometricPrompt* untuk setiap *Allow* dan *Launch*, `FLAG_SECURE` pada layar sensitif, tanpa server pihak ketiga).
- **Strategi Konflik Sinkronisasi Offline**: Saat HP keluar dari Wi-Fi rumah, perubahan Notes dan Jadwal disimpan di database lokal Room (Android) dan SQLite (PC) dengan stempel waktu logis (`updated_at_ms` + `device_id` + *tombstone* `deleted_at_ms`). Saat kembali terhubung ke LAN, kedua perangkat bertukar delta sinkronisasi (Last-Write-Wins per field/item untuk Jadwal & Notes; daftar terurut berbasis hash untuk Clipboard agar bebas duplikasi).

### Keputusan 4: Kurasi AI Agent & Provider Chat (Fokus Antigravity)
- **Pendekatan Terpilih**: Menjadikan **Antigravity** sebagai agen dan provider utama, didampingi **DeepSeek**, **OpenCode**, dan **Hermes** untuk pelacakan & chat, serta **Gemini API** untuk chat/suara/multimodal.
- **Alasan**: Menghapus keramaian konfigurasi agen yang tidak dipakai dari tampilan default, namun tetap mempertahankan kompatibilitas field `coucou_agent` sehingga agen eksternal lain tetap bisa masuk bila suatu saat dibutuhkan. Untuk **Hermes** yang hook approval-nya bergantung pada transport upstream, sistem disiapkan dengan deteksi kapabilitas otomatis (mode observer + upgrade otomatis ke kartu *Allow/Deny* begitu transport tersedia).

### Keputusan 5: Utilitas Harian Native (YouTube Music, Salat, Cuaca, PC Monitor, Outlook)
- **YouTube Music**: Mengintegrasikan Windows `SMTC` secara native di Rust agar cover album, judul, artis, play/pause, dan next/prev bekerja instan untuk YouTube Music di browser/PWA maupun klien desktop; kontrol volume dan seek disediakan melalui jembatan kontrol media sistem/ekstensi opsional.
- **Jadwal Salat**: Dihitung secara lokal menggunakan algoritma astronomi standar (mendukung metode Kemenag RI, penyesuaian ikhtiyat per waktu, dan lokasi otomatis/manual) agar akurat, ringan, dan bebas kuota API.
- **PC Usage Monitor**: Diambil langsung di backend Rust (`sysinfo` + Windows PDH/DXGI/NVML opsional untuk GPU & suhu) dengan interval adaptif (1–2 detik saat notch terbuka, pause total saat idle/tersembunyi).
- **Classic Outlook & WhatsApp**: Mempertahankan integrasi Classic Outlook (COM) dengan prinsip *never delete, always Undo, explicit click before send* termasuk untuk *AI Mail Plan* & *PDF mail merge*; WhatsApp dihubungkan lewat gateway lokal 1-klik terisolasi di proses lokal tanpa mengirim pesan ke server pihak ketiga.

---

## 4. Arsitektur Teknis & Strategi Data *(Referensi Teknis untuk Antigravity)*

### Diagram Arsitektur Sistem Terpadu

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                     WINDOWS PC — COUCOU (TAURI 2)                            │
├──────────────────────────────────────────────────────────────────────────────┤
│  FRONTEND LAYER (TypeScript + Canvas 2D Mochi + Notch/Hub/Floating Pill UI)  │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────────────────┐ │
│  │ Notch/Island │ │ Home & Daily │ │ Chat, Voice  │ │ Hub Window (Notes,   │ │
│  │ + Corner UI  │ │ Modules UI   │ │ & Diff Views │ │ Mochi Room,Settings) │ │
│  └──────┬───────┘ └──────┬───────┘ └──────┬───────┘ └──────────┬───────────┘ │
│         └────────────────┴────────────────┴────────────────────┘             │
│                                  │ Tauri IPC (Events & Commands)             │
├──────────────────────────────────┼───────────────────────────────────────────┤
│  RUST CORE & LOCAL SERVICES      ▼                                           │
│  ┌────────────────────┐ ┌────────────────────┐ ┌───────────────────────────┐ │
│  │ Agent Hook Router  │ │ Gemini Cloud Bridge│ │ Daily & System Engines    │ │
│  │ • Named Pipe IPC   │ │ • 3.5-transcribe   │ │ • SQLite (Notes/Schedule/ │ │
│  │ • Antigravity rules│ │ • 3.8-live (Voice) │ │   Clipboard/Stats/Recap)  │ │
│  │ • OpenCode/Hermes  │ │ • 4-hydrogen/neon  │ │ • Prayer Calc & Weather   │ │
│  │ • Diff & Session   │ │ • WASAPI Loopback  │ │ • PC Monitor (CPU/GPU/RAM)│ │
│  │ • Remote SSH relay │ │ • Global Hotkey    │ │ • Windows SMTC (YT Music) │ │
│  └─────────┬──────────┘ └─────────┬──────────┘ │ • Outlook COM & WA Bridge │ │
│            │                      │            │ • CredManager Secrets     │ │
│            └──────────────┬───────┴────────────┴─────────────┬─────────────┘ │
│                           ▼                                  ▼               │
│                 ┌──────────────────┐               ┌───────────────────────┐ │
│                 │ coucou-hook.exe  │               │ LAN PhoneLink Server  │ │
│                 │ (CLI/Remote Pipe)│               │ TLS 1.3 + Pin + mDNS  │ │
│                 └──────────────────┘               └───────────┬───────────┘ │
└────────────────────────────────────────────────────────────────┼─────────────┘
                                                                 │ Wi-Fi LAN
                                                                 │ (Port 47821,
                                                                 │  Pinned Cert,
                                                                 │  NDJSON v1+)
┌────────────────────────────────────────────────────────────────┼─────────────┐
│                    ANDROID COMPANION (KOTLIN + COMPOSE)        ▼             │
│  ┌─────────────────────────────────────────────────────────────────────────┐ │
│  │ LAN Sync Client (Pinned TLS + mDNS + Delta Reconciler + Room Local DB)  │ │
│  └───────┬──────────────────────────┬──────────────────────────┬───────────┘ │
│          ▼                          ▼                          ▼             │
│  ┌────────────────┐      ┌──────────────────────┐     ┌────────────────────┐ │
│  │ Native Dynamic │      │ Biometric Gate &     │     │ Home Widgets +     │ │
│  │ Island Overlay │      │ Daily Companion UI   │     │ Share Intent Hub   │ │
│  │ (Mochi, YTM,   │      │ (Approvals, Q&A,     │     │ (Mochi, Schedule,  │ │
│  │  Salat, Agen,  │      │  Chat via PC, Notes, │     │  Clipboard, Agents,│ │
│  │  Jadwal)       │      │  Schedule, Clipboard)│     │  Share Text/File)  │ │
│  └────────────────┘      └──────────────────────┘     └────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
```

### Model Data & Penyimpanan Lokal

Seluruh data harian dan preferensi disimpan pada **satu database SQLite lokal di PC** (dengan cerminan **Room DB** di Android untuk entitas yang disinkronkan), sedangkan rahasia disimpan terpisah di **Windows Credential Manager** dan **Android Keystore**:

| Entitas | Bidang Utama | Persistensi & Sinkronisasi |
| :--- | :--- | :--- |
| **AgentSession & Diff** | `pillId`, `agentType` (antigravity/deepseek/opencode/hermes), `status`, `steps[]`, `diffs[]`, `pendingApproval`, `pendingQuestion`, `cwd`, `remoteHost` | In-memory real-time; ringkasan sesi masuk ke statistik `WeeklyRecap` lokal; metadata dikirim ke Android via LAN |
| **NoteItem** | `id` (UUID), `title`, `bodyMarkdown`, `checklistItems[]`, `isPinned`, `folderOrTag`, `colorAccent`, `updatedAtMs`, `deletedAtMs`, `originDevice` | SQLite FTS5 (PC) ↔ Room DB (Android); sinkronisasi delta dua arah via capability `notes` |
| **ScheduleEvent** | `id` (UUID), `title`, `startAtMs`, `endAtMs`, `isAllDay`, `isTodo`, `isDone`, `reminderOffsetMin`, `repeatRule`, `updatedAtMs`, `deletedAtMs` | SQLite (PC) ↔ Room DB (Android); sinkronisasi dua arah via capability `schedule`; memicu notifikasi Mochi & alarm lokal Android |
| **ClipboardEntry** | `id`, `contentHash`, `textPreview`, `fullText`, `contentType` (text/link/code), `isPinned`, `sourceDevice`, `createdAtMs` | SQLite lokal (maks. retensi terkonfigurasi, filter aplikasi sensitif seperti password manager); sinkron dua arah via capability `clipboard` |
| **PrayerConfig & Cache** | `latitude`, `longitude`, `cityLabel`, `calculationMethod`, `adjustmentsMin`, `notifyBeforeMin`, `dailyTimes[]` | Konfigurasi di settings lokal; waktu salat dihitung offline dan disinkronkan via capability `prayer` |
| **DictationRecord & Rules** | `transcript`, `cleanedText`, `appName`, `styleMode`, `wordCount`, `wpm`, `createdAtMs`; tabel `DictionaryEntry` & `SnippetRule` | 100% lokal di PC untuk statistik dikte, kamus, dan snippet; audio mentah tidak pernah disimpan permanen |
| **MeetingNote** | `id`, `title`, `startedAtMs`, `durationSec`, `diarizedTranscript`, `summary`, `keyPoints[]`, `todos[]` | Dihasilkan Gemini API, disimpan ke modul Notes lokal; buffer audio langsung dihapus setelah selesai |
| **NotchLayoutConfig** | `topBarModules[]`, `activePills[]`, `pillOrder[]`, `positionMode` (top/corner), `monitorPolicy`, `opacity`, `themeTokens`, `notesLayout`, `shortcuts[]` | Konfigurasi lokal terstruktur + pencarian pengaturan instan |

### Pemetaan Komponen Interaktif & Transisi State

Setiap kelompok fitur pada arsitektur terhubung langsung ke handler nyata tanpa stub:

1. **AI Agent & Session Control (Fitur 1–9)**:
   - *Hook Listener → State Store*: Event JSON dari Antigravity, DeepSeek, OpenCode, dan Hermes dinormalisasi ke skema sesi tunggal. `PreToolUse` Antigravity melewati evaluator aturan izin lokal; jika berstatus `unknown`, membuka kartu *Allow / Deny / Reply in Terminal* (dan *Always* yang menulis aturan secara aman dengan backup bertanggal).
   - *Interaksi Notch*: Klik diff membuka penampil LCS *line-by-line*; klik *New Session* memunculkan pemilih folder proyek + kolom prompt yang memanggil CLI agen terpilih; *Drop File* ke kartu sesi menyisipkan path file ke buffer prompt; tombol *Jump* mencari HWND terminal/workspace yang cocok dan memanggil `SetForegroundWindow`.
   - *Remote Support*: Mendukung penerusan named-pipe / TCP terowongan SSH untuk agen di mesin remote dengan label host pada kartu sesi.
2. **AI Chat, Konteks & Voice Assistant (Fitur 10–16)**:
   - *Router Provider Terkurasi*: Memilih antara **Antigravity CLI**, **OpenCode CLI**, **Hermes CLI**, **Gemini API**, atau **DeepSeek API** dari switcher header chat.
   - *Konteks Visual & File*: Drag file ke Mochi (Mochi berubah bentuk menjadi kotak) memunculkan aksi *Tanya AI* atau *Kirim via Outlook*; drag Mochi ke jendela Windows mana pun membaca metadata/tangkapan jendela lewat Win32/DWM dan melampirkannya sebagai konteks chat; *Screen Capture* memotong area layar dan mengirim gambar ke `gemini-4-neon`.
   - *« OK Coucou » & Dictate in Chat*: Tombol mic di chat memakai `gemini-3.5-transcribe`; mode Jarvis membuka sesi `gemini-3.8-live` dengan deklarasi tool non-blocking (membaca jadwal, salat, status PC, layanan dev, kontrol YouTube Music, pembuatan draft email Outlook yang selalu berhenti di pratinjau kirim).
3. **Flow Dictation & Notetaker (Fitur 17–21)**:
   - *Global Key Hook → Floating Pill*: Tahan pintasan memicu rekam PCM 16kHz + animasi 9 titik; ketuk ganda mengaktifkan *hands-free*; `Esc` membatalkan; lepas mengirim ke `gemini-3.5-transcribe` → pipeline `gemini-4-hydrogen` (kamus + snippet + tone per aplikasi aktif) → simpan clipboard lama → tempel hasil → pulihkan clipboard lama → perbarui statistik WPM & streak.
   - *Notetaker*: Menggabungkan track WASAPI loopback + mic secara lokal, lalu saat berhenti mengirim audio ke Gemini untuk transkrip ber-speaker + ringkasan + poin penting + to-do, menyimpannya sebagai Note baru, dan menimpa/menghapus berkas audio sementara.
4. **Layanan, Komunikasi & YouTube Music (Fitur 22–26)**:
   - *YouTube Music*: Listener SMTC memperbarui cover album, judul, artis, status play/pause, serta memicu animasi Mochi menari di notch bar; tombol kontrol mengirim perintah balik ke sesi media aktif.
   - *Mail & WhatsApp*: Modul Outlook COM menyediakan filter (*Unread, Important, Today*), baca/balas, aturan sortir otomatis + log *Undo*, serta pratinjau *AI Mail Plan* (termasuk *mail merge* PDF) dengan eksekusi hanya setelah klik **Jalankan**. WhatsApp berjalan lewat jembatan lokal 1-klik dalam panel notch.
   - *Layanan Produktivitas, Dev & Crypto*: Poller modular terisolasi dengan backoff untuk Notion, Cal.com, n8n, GitHub, GitLab, Gitea, Vercel, Stripe, Resend, serta *read-only* portfolio Crypto (saldo, sparkline 7 hari, perubahan 24 jam).
5. **Home Dashboard, Harian & Basic Utilities (Fitur 27–35)**:
   - *Bar Atas Kustom*: Jam real-time + tanggal + suhu cuaca Open-Meteo + hitung mundur salat terdekat + ringkasan CPU/RAM + kontrol ringkas YTM, seluruhnya dapat dinyalakan/diurutkan dari Settings.
   - *Home Dashboard*: Grid satu pandangan menampilkan Mochi + agen aktif, jadwal terdekat & pengingat salat, catatan terpin, mini-player YTM, dan tombol cepat Utilities (timer, stopwatch, kalkulator ekspresi instan, slider volume sistem).
   - *Notes Lengkap*: Jendela khusus + laci cepat di notch mendukung markdown ringan, checklist interaktif, pin, pencarian FTS5 real-time, dan kustomisasi kepadatan/tema/layout.
   - *Clipboard Manager*: Listener clipboard Windows (`AddClipboardFormatListener`) merekam riwayat teks secara lokal, menyaring jendela password manager, memungkinkan pencarian/pin cepat, dan langsung mendorong delta ke Android via LAN.
6. **Android Advance & Dynamic Island (Fitur 44–47)**:
   - *Native Dynamic Island*: Memperluas `IslandOverlay` di cutout kamera untuk menampilkan mode kompak (Mochi + agen / musik / hitung mundur salat) dan mode ekspansi tap (kontrol YouTube Music, jadwal berikutnya, status agen, tombol aksi cepat).
   - *Sinkronisasi & Keamanan*: Approval izin Antigravity/OpenCode/Hermes dan *Start New Session* selalu dilindungi *BiometricPrompt*; *Share to Coucou* menerima teks, tautan, atau file (dengan batas ukuran aman melalui chunking LAN) untuk langsung masuk ke chat/clipboard/folder terima di PC; koleksi Home Widgets diperluas dengan widget Jadwal & Clipboard selain widget Mochi & Agen yang sudah ada.

### Alur Kunci: Protokol Sinkronisasi LAN PC ↔ Android

```text
PC Windows (Tauri Rust)                         HP Android (Kotlin)
───────────────────────                         ───────────────────
1. Tampilkan QR Pairing (host, port, fp, token) ──▶ Scan QR (CameraX + ZXing)
                                                    Simpan cert fp + token di Keystore
2. Listener TLS 1.3 (Port 47821) + mDNS ◀────────── Koneksi TLS terpinning
                                                    kirim `hello` + caps:
                                                    [details, answers, diffs, chat,
                                                     services, usage, recap,
                                                     clipboard, schedule, notes,
                                                     prayer, ytmusic]
3. Validasi token (constant-time)
   Kirim `welcome` + caps aktif ──────────────────▶ Negosiasi fitur aktif selesai

4. [Event Real-Time — Dua Arah di Koneksi TLS yang Sama]
   • Agent approval / question ───────────────────▶ Lock-screen sheet + BiometricPrompt
   • `decision` / `answer` (fingerprint cocok) ◀─── Kirim keputusan setelah sidik jari
   • `clipboardSync` (copy baru di PC) ───────────▶ Tampil di riwayat Clipboard Android
   • `scheduleDelta` / `notesDelta` ◀─────────────▶ Sinkron delta LWW + update Widget
   • `prayerSnapshot` & `ytMusicState` ───────────▶ Perbarui Android Dynamic Island
   • `sharePayload` (teks/link/file chunk) ◀─────── Terima dari Android Share Sheet
```

### Roadmap Eksekusi Bertahap di Antigravity Lokal

Untuk memastikan modifikasi fork berjalan stabil tanpa merusak fitur bawaan Coucou, eksekusi lokal di Antigravity direkomendasikan dalam **5 fase berurutan**:

1. **Fase 1 — Fondasi Fork Windows, Kurasi Agen & Kredensial (Fitur A1–9, H48–53)**:
   - Siapkan fork `windows/` (Tauri 2) dan `android/`, pastikan build & tes CI bawaan hijau.
   - Kurasi katalog pill default ke **Antigravity, DeepSeek, OpenCode, Hermes**, layanan pilihan (Notion, Cal.com, n8n, GitHub, GitLab, Gitea, Vercel, Stripe, Resend, Crypto), serta rapikan penyimpanan kunci di Windows Credential Manager dan sistem pengaturan tampilan notch + hotkey global.
2. **Fase 2 — Modul Penggunaan Harian & Home Dashboard (Fitur E27–35, D22)**:
   - Bangun database SQLite lokal + engine **Clock/Date**, **Weather (Open-Meteo)**, **Prayer Times (offline astronomi)**, **Calendar/Schedule**, **Notes FTS5 lengkap**, **PC Usage Monitor (Rust)**, **Basic Utilities**, dan **YouTube Music (Windows SMTC)**.
   - Rakit tampilan **Home Dashboard** terpadu dan konfigurasi slot bar atas notch.
3. **Fase 3 — Integrasi Penuh Gemini API untuk Chat, Dikte, Notetaker & Voice (Fitur B10–16, C17–21)**:
   - Implementasikan bridge backend Gemini (`@google/genai` / REST Rust) untuk multi-provider chat, drop file, window-drag context, screen capture, **Flow Dictation Anywhere** + **Floating Pill** + kamus/snippet/cleanup + statistik, **Notetaker (WASAPI loopback)**, serta **« OK Coucou »** via Gemini Live API.
4. **Fase 4 — Komunikasi & Personalisasi Mochi (Fitur D23–26, F36–43)**:
   - Integrasikan Classic Outlook (filter, aturan sortir + Undo, AI Mail Plan + PDF mail merge), gateway WhatsApp 1-klik, Crypto Portfolio pill, serta pastikan **Mochi on Desktop**, **Mochi's Room** (terhubung ke cuaca/jadwal/approval), **Wardrobe**, **28+ Custom Sounds**, **Coucoudoro**, dan **Weekly Recap** berjalan penuh di Windows.
5. **Fase 5 — Ekstensi LAN Sync & Android Advance (Fitur G44–47, E34)**:
   - Tambahkan negosiasi kapabilitas `clipboard`, `schedule`, `notes`, `prayer`, `ytmusic`, dan *Share file/link* pada server `phone_link` (Rust) dan klien `AndroidLink` (Kotlin).
   - Upgrade **Android Dynamic Island** untuk menampilkan Mochi + jadwal + salat + YouTube Music + status agen, perluas koleksi widget Android, dan jalankan uji keamanan menyeluruh (certificate pinning, biometric gate, `FLAG_SECURE`, dan konsistensi tes protokol).
