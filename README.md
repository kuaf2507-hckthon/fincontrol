# FINCONTROL — universitet moliyasini aqlli boshqarish tizimi

Daromad manbalari, budjetlar va xarajatlarni nazorat qiluvchi, moliyaviy xavflarni aniqlaydigan, tahlil va what-if simulyatsiya qiladigan, rahbariyat tasdig‘i bilan ishlaydigan veb-platforma.

## 🔗 Havolalar

| | |
|---|---|
| **Sayt (GitHub Pages)** | https://kuaf2507-hckthon.github.io/fincontrol/ |
| Rahbar paneli | https://kuaf2507-hckthon.github.io/fincontrol/admin.html |
| Avtomatik testlar | https://kuaf2507-hckthon.github.io/fincontrol/tests.html |
| Kod | https://github.com/kuaf2507-hckthon/fincontrol |
| Taqdimot (PowerPoint) | [FINCONTROL-taqdimot.pptx](https://github.com/kuaf2507-hckthon/fincontrol/raw/main/FINCONTROL-taqdimot.pptx) — 13 slayd, so‘zlovchi izohlari bilan |

Sayt hech narsa o‘rnatmasdan kompyuter va telefonda ochiladi va demo ma'lumotlar bilan boshlanadi.

## Imkoniyatlar

- **Boshqaruv paneli** — kassa qoldig‘i, moliyaviy salomatlik balli, 7 ta ko‘rsatkich (jami daromad, jami xarajat, umumiy budjet, sarflangan, qolgan, ijro %, taqsimlanmagan), 4 ta grafik, oxirgi operatsiyalar, ogohlantirishlar, tezkor amallar.
- **Rahbar paneli** — xodim so‘rovlarini ta'sirini oldindan ko‘rib tasdiqlash yoki sabab bilan rad etish, mablag‘ ko‘chirish, budjetni tasdiqlash/muzlatish/qayta ko‘rib chiqish, qarorlar jurnali.
- **Daromadlar** — manbalar (qo‘shish, tahrirlash, o‘chirish), tushumlar, qidiruv, manba va sana bo‘yicha filtr, manbalar grafigi.
- **Budjetlar** — manbaga bog‘lash, mavjud bo‘lmagan mablag‘ni ajratishni taqiqlash, ijro foizi, limitga yaqinlashish ogohlantirishi, xarajatlar tarixi.
- **Xarajatlar** — faqat tasdiqlangan budjetdan; limitdan oshish faqat ruxsat va sabab bilan; qidiruv, budjet/kategoriya/sana filtrlari.
- **Xavflar** — 8 tur: limitdan oshish, limitga yaqinlashish, daromad kamayishi, bitta manbaga bog‘liqlik, xarajat keskin oshishi, mablag‘ yetishmovchiligi, ishlatilmayotgan mablag‘, rejadan tashqari xarajat. Har birida daraja, sabab, raqamlar, ta'sir va tavsiya.
- **Moliyaviy tahlil** — qoidalarga asoslangan avtomatik tahlil, tejash imkoniyatlari, tavsiyalar, 3 oylik prognoz.
- **What-if simulyatsiya** — daromad −15%, xarajat +20%, yangi loyiha 50 mln, mablag‘ ko‘chirish (haqiqiy ma'lumotni o‘zgartirmaydi).
- **Hisobotlar** — sana oralig‘i, Excel (.xlsx), PDF, CSV, jadvalni nusxalash.
- **Moslashuvchan dizayn** — kompyuterda sidebar, telefonda pastki navigatsiya, jadvallar kartalarga aylanadi (360–1440 px tekshirilgan).

## Papkalar tuzilishi

```
fincontrol/                    ← repozitoriy ildizi (GitHub Pages shu yerdan ishlaydi)
├── index.html                 ← ilovaning asosiy sahifasi (HTML belgilash, ikonlar)
├── style.css                  ← barcha uslublar: ranglar, shriftlar, moslashuvchan dizayn
├── app.js                     ← ilova mantiqi: ma'lumotlar, rollar, sahifalar, formalar, grafiklar, eksport
├── engine.js                  ← hisob-kitob yadrosi: validatsiya, xavflar, tahlil, prognoz, simulyatsiya
├── admin.html                 ← rahbar paneliga to‘g‘ridan-to‘g‘ri kirish (index.html#rahbar)
├── tests.html                 ← 89 ta avtomatik test (brauzerda ishlaydi)
├── assets/
│   ├── logo.svg               ← logotip
│   └── favicon.svg            ← brauzer yorlig‘i ikonkasi
├── vendor/                    ← internetsiz ishlash uchun kutubxonalar
│   ├── chart.umd.min.js       ← Chart.js 4.4.1 (grafiklar)
│   ├── xlsx.full.min.js       ← SheetJS 0.18.5 (Excel)
│   ├── jspdf.umd.min.js       ← jsPDF 2.5.1 (PDF)
│   ├── jspdf.plugin.autotable.min.js ← jsPDF-AutoTable 3.8.2
│   ├── fonts.css
│   └── fonts/                 ← Inter va Sora shriftlari (woff2)
├── serve.ps1                  ← lokal server va fayl bazasi (Windows, ixtiyoriy)
├── FINCONTROL.bat             ← lokal ishga tushirish (ikki marta bosish)
├── fincontrol/index.html      ← eski havola uchun yo‘naltiruvchi
├── .nojekyll                  ← GitHub Pages fayllarni o‘zgartirmasdan berishi uchun
├── .gitignore
└── README.md
```

**Nega `admin.css` / `admin.js` yo‘q:** rahbar paneli alohida ilova emas, `index.html` ichidagi bo‘lim. U xuddi shu ma'lumotlar, `style.css` va `app.js` bilan ishlaydi, shuning uchun alohida fayllar kerak emas. `admin.html` faqat unga to‘g‘ridan-to‘g‘ri kiradigan havola.

**Nega ikonlar `assets/` da emas:** menyu va tugmalardagi ikonlar `index.html` ichidagi SVG to‘plamida turadi — shunda ular `index.html` faylni to‘g‘ridan-to‘g‘ri ochganda ham (serversiz) ishlaydi.

## Ma'lumotlar qayerda saqlanadi — qaysi versiyada nima ishlaydi

Loyiha uch xil muhitda ishlaydi va ilova qaysi muhitda ekanini o‘zi aniqlaydi (yuqoridagi holat belgisida ko‘rinadi):

| Imkoniyat | GitHub Pages (ochiq sayt) | Lokal (`FINCONTROL.bat`) | Claude artifact (claude.ai) |
|---|---|---|---|
| Barcha bo‘limlar, grafiklar, filtrlar, CRUD | ✅ | ✅ | ✅ |
| Excel / PDF / CSV / nusxalash | ✅ | ✅ (internetsiz) | ✅ |
| Qoidalarga asoslangan tahlil va prognoz | ✅ | ✅ | ✅ |
| Ma'lumot saqlash | Shu brauzerda (`localStorage`) | `data/fincontrol-data.json` fayli | Umumiy bulutli baza |
| Qurilmalar o‘rtasida sinxronlash | ❌ | ❌ | ✅ |
| Rahbar/xodim rollari | Namoyish uchun almashtiriladi | Namoyish uchun almashtiriladi | Haqiqiy ruxsatlar (baza qoidalari) |
| Claude AI bilan chuqur tahlil | ❌ | ❌ | ✅ (ixtiyoriy) |

**Muhim:** bulutli baza, haqiqiy rollar va Claude AI tahlili Claude platformasining artifact imkoniyatlari (`db`, `user`, `sample`) orqali ishlaydi. GitHub Pages faqat statik fayllarni beradi — unda server ham, umumiy baza ham yo‘q. Shuning uchun Pages'da:
- har bir foydalanuvchi o‘z brauzerida alohida nusxada ishlaydi (sayt tepasida «Onlayn demo» deb yozilgan);
- rol almashtirish ko‘rsatish uchun, xodimni haqiqatan cheklamaydi;
- «Claude bilan chuqur tahlil» bo‘limi «ulanmagan» deb ko‘rsatiladi (yashirilmaydi va ishlayotgandek ko‘rsatilmaydi).

Kod bu imkoniyatlarni o‘chirmagan: ular claude.ai'dagi versiyada ishlaydi. GitHub Pages'da ham umumiy baza va haqiqiy rollar kerak bo‘lsa, tashqi backend (masalan Supabase yoki Firebase: autentifikatsiya + baza + ruxsat qoidalari) ulash kerak. Bu loyihaga hozircha ulanmagan va hech qanday maxfiy kalit kodda yo‘q.

## GitHub'ga yuklash tartibi

### A. Brauzer orqali (dasturlarsiz)
1. https://github.com/new — repozitoriy nomi (masalan `fincontrol`), **Public**, README qo‘shmang → **Create repository**.
2. Ochilgan sahifada **uploading an existing file** havolasini bosing.
3. ZIP arxivni oching va ichidagi **barcha fayl va papkalarni** (`index.html`, `style.css`, `app.js`, `engine.js`, `assets`, `vendor`, ...) sahifaga sudrab tashlang. `.nojekyll` faylini ham qo‘shing (yashirin fayl — Windows'da «Fayl nomi kengaytmalarini ko‘rsatish»ni yoqing).
4. **Commit changes**.

### B. Git orqali
```powershell
cd fincontrol
git init -b main
git add -A
git commit -m "FINCONTROL"
git remote add origin https://github.com/<akkaunt>/fincontrol.git
git push -u origin main
```

## GitHub Pages orqali saytni ishga tushirish

1. Repozitoriyda **Settings → Pages**.
2. **Source:** *Deploy from a branch*; **Branch:** `main`, papka `/ (root)` → **Save**.
3. 1–2 daqiqadan keyin sayt `https://<akkaunt>.github.io/fincontrol/` manzilida ochiladi.
4. Ixtiyoriy: repozitoriy bosh sahifasida **About → ⚙ → Use your GitHub Pages website** — havola repozitoriyda ko‘rinadi.

Keyingi har bir `git push` dan keyin sayt 1–2 daqiqada o‘zi yangilanadi.

Barcha yo‘llar nisbiy (`style.css`, `vendor/...`, `assets/...`), shuning uchun sayt `/fincontrol/` kabi ichki manzilda ham to‘g‘ri ishlaydi.

## Lokal ishga tushirish (taqdimot, internetsiz)

1. Papkani kompyuterga oching.
2. **`FINCONTROL.bat`** ni ikki marta bosing — brauzerda `http://localhost:8765/` ochiladi. Qora oynani taqdimot davomida yopmang.
3. Ma'lumotlar `data\fincontrol-data.json` da saqlanadi (oldingi holat `fincontrol-data.bak.json` da).
4. Taqdimotdan oldin: **Sozlamalar → «Demo holatga qaytarish»**.

Talab: Windows 10/11. Node yoki Python kerak emas. Port band bo‘lsa: `powershell -ExecutionPolicy Bypass -File serve.ps1 -Port 8780`.
`index.html` ni serversiz ochish ham mumkin — unda ma'lumotlar brauzer xotirasida saqlanadi.

## Demo ma'lumotlar

Kontrakt to‘lovlari 700 mln · Qo‘shimcha ta'lim xizmatlari 50 mln · Ijara 20 mln = **770 mln**.
«Sun'iy intellekt laboratoriyasi» budjeti 30 mln, xarajatlar 25 mln, qoldiq 5 mln, taqsimlanmagan 740 mln.
Rahbar panelida 3 ta kutilayotgan xodim so‘rovi: limitdan oshgan 8 mln xarajat, 15 mln sport budjeti, 4 mln ijara tushumi.

## Testlar

`tests.html` — `engine.js` uchun 89 ta avtomatik test (demo raqamlar, validatsiya, limit nazorati, ikki marta hisoblashdan himoya, xavflar, tahlil, prognoz, simulyatsiya, hisobotlar, tasdiqlash oqimi, mablag‘ ko‘chirish). Natija sahifa ochilganda hisoblanadi.

## Texnologiyalar

HTML5, CSS3, JavaScript (ES2017, frameworksiz) · Chart.js · SheetJS · jsPDF + AutoTable · Google Fonts (Inter, Sora — `vendor/` da nusxasi bor) · Windows PowerShell (lokal server) · Claude artifact imkoniyatlari (bulutli versiyada).
