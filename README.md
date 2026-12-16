# FINCONTROL — universitet moliyasini aqlli boshqarish tizimi

Daromad manbalari, budjetlar va xarajatlarni nazorat qiluvchi, xavflarni aniqlaydigan, tahlil va what-if simulyatsiya qiladigan, rahbariyat tasdig‘i bilan ishlaydigan veb-platforma.

## 🔗 Saytni ochish

**https://kuaf2507-hckthon.github.io/fincontrol/**

Hech narsa o‘rnatmasdan brauzerda ochiladi (kompyuter va telefon). Demo ma'lumotlar bilan boshlanadi; kiritilgan o‘zgarishlar faqat shu brauzerda saqlanadi. Rahbar ↔ xodim ko‘rinishi yuqoridagi «Rahbariyat» belgisi orqali almashtiriladi.

Testlar: https://kuaf2507-hckthon.github.io/fincontrol/fincontrol/tests.html

## Tez ishga tushirish (Windows, internetsiz)

1. Repozitoriyni yuklab oling (**Code → Download ZIP**) va oching.
2. `fincontrol\FINCONTROL.bat` ni ikki marta bosing — brauzerda `http://localhost:8765/` ochiladi.

Node, Python yoki boshqa dastur o‘rnatish shart emas. Ma'lumotlar `fincontrol\data\fincontrol-data.json` faylida saqlanadi.

## Imkoniyatlar

- Boshqaruv paneli: 7 ta asosiy ko‘rsatkich, 4 ta grafik, ogohlantirishlar, oxirgi operatsiyalar
- Daromadlar, budjetlar, xarajatlar: qo‘shish, tahrirlash, o‘chirish, filtrlash, limit nazorati
- Rahbar paneli: xodim so‘rovlarini ta'sirini ko‘rib tasdiqlash/rad etish, mablag‘ ko‘chirish, budjetni muzlatish, qarorlar jurnali
- 8 turdagi moliyaviy xavfni aniqlash, qoidalarga asoslangan tahlil va 3 oylik prognoz
- What-if simulyatsiya (haqiqiy ma'lumotni o‘zgartirmaydi)
- Hisobotlar: Excel (.xlsx), PDF, CSV, nusxalash
- Mobil va kompyuter uchun moslashuvchan dizayn

Batafsil: [fincontrol/README.md](fincontrol/README.md) — fayllar tuzilishi, texnologiyalar, ma'lumotlar bazasi, rollar va test natijalari.

## Testlar

[Onlayn testlar sahifasi](https://kuaf2507-hckthon.github.io/fincontrol/fincontrol/tests.html) yoki lokal server ishlab turganda `http://localhost:8765/tests.html` — hisob-kitob yadrosi uchun 89 ta avtomatik test.

## Texnologiyalar

HTML, CSS, JavaScript (frameworksiz) · Chart.js · SheetJS · jsPDF · Windows PowerShell (lokal server va fayl bazasi)
