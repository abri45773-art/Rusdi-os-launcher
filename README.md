# Rusdi OS Launcher — Space Edition

Launcher Android & iOS ringan bertema luar angkasa. Dibuat dengan HTML, CSS, dan JavaScript murni, sehingga bisa dijalankan langsung di browser, dipasang sebagai PWA, atau dibungkus menjadi APK.

## Fitur

- **Boot screen & lock screen** dengan animasi galaksi dan jam
- **Home screen** dengan grid aplikasi, jam, dan search bar
- **App drawer** untuk semua aplikasi, lengkap dengan pencarian
- **Dock** dan **Control Center** (Wi-Fi, Bluetooth, mode pesawat, senter, Jangan Ganggu, rotasi, kecerahan, volume)
- **Aplikasi bawaan**: Telepon, Pesan, Email, Browser, Kamera, Foto, Musik, Kalender, Jam, Cuaca, Peta, Catatan, Kalkulator, File, Pengaturan, Terminal, Galeri, Game, Tentang, dan lainnya
- **Long-press menu** (sentuh maupun mouse) dan multitasking sederhana (window manager di `js/wm.js`)
- **Offline ready** berkat service worker (`sw.js`) dan manifest PWA
- **Launcher default Android**: APK mendaftarkan intent `HOME`, jadi bisa dipilih sebagai launcher utama dari menu Home

## Struktur Repository

```
.
├── rusdi-jmk48/             # Source code launcher (web app / PWA)
│   ├── index.html           # Halaman utama
│   ├── styles.css           # Tema & animasi
│   ├── manifest.json        # Konfigurasi PWA
│   ├── sw.js                # Service worker (cache offline)
│   └── js/
│       ├── main.js          # Boot, lock screen, home, gesture
│       ├── apps.js          # Definisi semua aplikasi
│       └── wm.js            # Window manager
├── android-shell/           # Pembungkus APK (WebView native)
│   ├── AndroidManifest.xml  # Intent LAUNCHER + HOME, izin, versi
│   ├── src/…/MainActivity.java # Activity WebView (fullscreen, tombol back)
│   └── res/                 # Ikon adaptive + tema + label
├── scripts/
│   ├── fetch-toolchain.mjs  # Unduh JDK/aapt2/android.jar/d8/apksigner dari npm
│   ├── build-apk.mjs        # Build APK tanpa Gradle
│   └── prepare-android.mjs  # Helper bila memakai jalur Capacitor
├── resources/icon.png       # Ikon sumber (1024×1024)
├── capacitor.config.json    # Konfigurasi alternatif (Capacitor/Gradle)
├── package.json             # Skrip build & dependensi Capacitor
├── LICENSE
└── README.md
```

## Menjalankan di Browser

Tidak perlu instalasi. Cukup buka `rusdi-jmk48/index.html` di browser, atau jalankan server statis dari folder `rusdi-jmk48`:

```bash
cd rusdi-jmk48
python3 -m http.server 8080
```

Lalu buka `http://localhost:8080`. Bisa juga lewat npm: `npm run serve`.

## Memasang di HP

### Android (APK)

1. Buka halaman [Releases](../../releases).
2. Unduh file **`Rusdi-os-launcher.apk`** dari release terbaru (tautan unduh langsung tertulis di catatan rilis; salinannya juga ada di [`releases/Rusdi-os-launcher.apk`](releases/Rusdi-os-launcher.apk)).
3. Buka file tersebut di HP, lalu izinkan **Install dari sumber tidak dikenal** jika diminta.
4. Setelah terpasang, tekan tombol Home dan pilih **Rusdi OS Launcher** sebagai launcher default jika ingin.

APK sudah ditandatangani (v1 + v2 + v3), jadi bisa langsung dipasang di Android 6.0 (API 23) ke atas.

### iOS (PWA)

1. Buka alamat launcher di Safari.
2. Tekan tombol **Bagikan**, lalu pilih **Tambahkan ke Layar Utama**.

## Membuat APK Sendiri

APK dibangun dari source `rusdi-jmk48/` plus shell WebView di `android-shell/`, **tanpa perlu Android Studio, Gradle, atau Android SDK**. Cukup Node.js 22+, `zip`, dan `unzip`:

```bash
npm run apk
```

Hasilnya: `dist/Rusdi-os-launcher.apk` (beserta `dist/Rusdi-os-launcher.apk.sha256`).

Apa yang dilakukan skrip:

1. `scripts/fetch-toolchain.mjs` mengunduh toolchain dari npm ke `~/.cache/rusdi-os-toolchain` (JDK 17, `aapt2`, `android.jar`, `d8`, `apksigner`, debug keystore). Sekali saja, lalu dipakai ulang.
2. `aapt2` mengompilasi resource dan me-link `AndroidManifest.xml` + aset web ke APK dasar.
3. `javac` mengompilasi `MainActivity.java` (WebView fullscreen + tombol back + navigasi Home).
4. `d8` membuat `classes.dex`; APK disusun ulang sehingga `resources.arsc` tidak dikompres dan selaras 4 byte (syarat Android 11+).
5. `apksigner` menandatangani APK dengan debug keystore, lalu skrip memverifikasi tanda tangan dan isi APK.

### Mengunggah APK ke halaman Release

```bash
gh release create v2.0.0 dist/Rusdi-os-launcher.apk \
  --title "Rusdi OS Launcher v2.0.0" \
  --notes "APK Space Edition siap dipasang."
```

Atau unggah manual: buka halaman Releases → **Draft a new release** → lampirkan `dist/Rusdi-os-launcher.apk` dengan nama file apa adanya.

### Alternatif: build lewat Capacitor + Gradle

Kalau kamu punya JDK 21 + Android SDK terpasang:

```bash
npm install
npx cap add android     # hanya sekali
npm run android:build   # prepare + sync + ./gradlew assembleDebug
```

Hasilnya `android/app/build/outputs/apk/debug/app-debug.apk`. Perlu diingat jalur ini butuh Android SDK, sedangkan `npm run apk` tidak.

## Lisensi

Lihat file [LICENSE](LICENSE).
