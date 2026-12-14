<div align="center">

<img src="icons/icon.svg" width="88" alt="Langit logo">

# Langit

**Dashboard cuaca & kualitas udara real-time untuk kota mana pun di dunia.**
*A real-time weather & air quality dashboard for any city in the world.*

Tanpa framework · Tanpa build step · Tanpa API key

[Demo](#-demo) · [Fitur](#-fitur) · [Menjalankan](#-menjalankan-secara-lokal) · [Deploy](#-deploy)

</div>

---

![Screenshot Langit](docs/screenshot.png)

## 🌐 Demo

**👉 [audhyno.github.io/langit](https://audhyno.github.io/langit/)**

## ✨ Fitur

**Cuaca**
- Kondisi saat ini: suhu, terasa seperti, suhu tertinggi/terendah, dan ringkasan hari ini
- Grafik **24 jam** (kurva suhu, ikon cuaca, peluang hujan) yang bisa digeser
- Prakiraan **7 hari** dengan bar rentang suhu berwarna; klik sebuah hari untuk melihat detailnya
- 8 detail: kelembapan + titik embun, angin + kompas arah, indeks UV, peluang hujan, curah hujan, tekanan, jarak pandang, dan tutupan awan
- Lintasan matahari: terbit, terbenam, panjang hari, dan sisa waktu siang

**Kualitas udara**
- Gauge AQI dengan skala **US AQI** atau **European AQI** (bisa diganti)
- PM2.5, PM10, O₃, NO₂, SO₂, dan CO, dibandingkan dengan **pedoman WHO 2021**
- Saran kesehatan sesuai kategori AQI
- Prakiraan AQI 24 jam ke depan

**Pengalaman pengguna**
- 🔎 Pencarian kota dengan autocomplete dan navigasi keyboard (`/` untuk fokus, `↑` `↓` `Enter`)
- 📍 Deteksi lokasi via Geolocation API (koordinat dibulatkan ±1 km)
- ⭐ Kota favorit dengan suhu live (satu request untuk semua kota)
- 🎨 Latar langit dinamis sesuai cuaca dan siang/malam, plus efek hujan, salju, dan bintang
- 🌗 Tema terang / gelap / ikuti sistem
- 🌡️ Satuan metrik ↔ imperial (°C/°F, km/j/mph, mm/in, km/mi, hPa/inHg)
- 🇮🇩 🇬🇧 Dua bahasa: Indonesia & English
- 🔗 URL bisa dibagikan (`?lat=…&lon=…&name=…`)
- 📴 PWA: bisa di-install, dengan cache offline untuk data terakhir
- ♿ Aksesibel: ARIA combobox, skip link, fokus terlihat, dan `prefers-reduced-motion`
- 🔄 Data diperbarui otomatis setiap 10 menit

## 🧱 Tech stack

| Bagian | Teknologi |
| --- | --- |
| UI | HTML, CSS modern (`@property`, container queries, `color-mix`, backdrop-filter) |
| Logika | JavaScript ES Modules (vanilla) |
| Grafik | SVG buatan sendiri, tanpa library |
| Data | [Open-Meteo](https://open-meteo.com/) Forecast, Air Quality & Geocoding API |
| Offline | Service Worker + localStorage |

## 📁 Struktur

```
langit/
├── index.html
├── css/style.css        # desain, tema, palet langit, responsif
├── js/
│   ├── app.js           # state, render, event, pencarian
│   ├── api.js           # client Open-Meteo
│   ├── charts.js        # grafik SVG: per jam, gauge AQI, lintasan matahari
│   ├── weather.js       # kode cuaca WMO → ikon, deskripsi, tema langit
│   └── i18n.js          # teks Indonesia & English
├── icons/icon.svg
├── manifest.webmanifest
└── sw.js                # service worker (cache app shell)
```

## 🚀 Menjalankan secara lokal

ES Modules perlu dijalankan lewat server HTTP, bukan dengan membuka file langsung.

```bash
git clone https://github.com/audhyno/langit.git
cd langit

# pilih salah satu
python -m http.server 5173
npx serve .
```

Lalu buka `http://localhost:5173`.

## ☁️ Deploy

Karena ini situs statis, cukup upload foldernya:

- **GitHub Pages**: Settings → Pages → Deploy from branch → `main` / root
- **Vercel**: `npx vercel` (tanpa konfigurasi)
- **Netlify**: drag & drop folder ke [app.netlify.com/drop](https://app.netlify.com/drop)

## 🗺️ Ide pengembangan

- [ ] Peta radar hujan (RainViewer)
- [ ] Notifikasi peringatan cuaca ekstrem
- [ ] Perbandingan dua kota berdampingan
- [ ] Grafik historis 30 hari

## 🙏 Kredit

- Data cuaca & kualitas udara: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0)
- Font: [Bricolage Grotesque](https://fonts.google.com/specimen/Bricolage+Grotesque) & [Inter](https://rsms.me/inter/)

## 📄 Lisensi

[MIT](LICENSE)
