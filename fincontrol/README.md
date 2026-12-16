# FINCONTROL — universitet moliyasini aqlli boshqarish tizimi

Ochiq sayt (GitHub Pages): https://kuaf2507-hckthon.github.io/fincontrol/
Kod: https://github.com/kuaf2507-hckthon/fincontrol
Bulutli versiya (claude.ai artifact, ulashilganlarga ochiq): https://claude.ai/artifact/PqnkReNxEQdDS61VJthdTp
Testlar sahifasi (nashr ichida): `tests.html`

## Fayllar

| Fayl | Vazifasi |
|---|---|
| `index.html` | Ilovaning o‘zi: interfeys, sinxronlash, formalar, grafiklar, eksport |
| `engine.js` | Hisob-kitob yadrosi: sof funksiyalar (validatsiya, xavflar, tahlil, prognoz, simulyatsiya, hisobotlar, demo ma'lumotlar) |
| `tests.html` | `engine.js` uchun 89 ta avtomatik test, brauzerda ishlaydi |
| `serve.ps1` | Lokal server va fayl bazasi (`/api/state`), Windows PowerShell |
| `FINCONTROL.bat` | Bir bosishda ishga tushirish |
| `vendor/` | Chart.js, SheetJS, jsPDF, jspdf-autotable va Inter/Sora shriftlari (internetsiz ishlash uchun) |
| `data/` | Lokal ma'lumotlar fayli (birinchi ishga tushishda yaratiladi) |

## Taqdimot uchun lokal ishga tushirish (internetsiz)

1. Papkani taqdimot kompyuteriga to‘liq nusxalang (`vendor` papkasi bilan birga).
2. **`FINCONTROL.bat`** ni ikki marta bosing. Qora oyna ochiladi (uni yopmang) va brauzerda `http://localhost:8765/` avtomatik ochiladi.
3. Taqdimot tugagach qora oynani yoping.

- Internet kerak emas: grafik, Excel va PDF kutubxonalari hamda shriftlar `vendor/` ichida.
- Ma'lumotlar `data\fincontrol-data.json` faylida saqlanadi. Har saqlashda oldingi holat `data\fincontrol-data.bak.json` ga o‘tadi. Sahifani yangilash yoki kompyuterni o‘chirib yoqish ma'lumotni o‘chirmaydi.
- Birinchi ishga tushishda demo ma'lumotlar va 3 ta kutilayotgan xodim so‘rovi avtomatik yaratiladi.
- Taqdimotdan oldin: **Sozlamalar → «Demo holatga qaytarish»** — repetitsiyada kiritilganlar tozalanadi.
- Rahbar ↔ xodim ko‘rinishi: yuqoridagi «Rahbariyat» belgisini bosing.
- Port band bo‘lsa: `powershell -ExecutionPolicy Bypass -File serve.ps1 -Port 8780`.
- `index.html` ni server**siz** ikki marta bosib ochsangiz ham ishlaydi, lekin ma'lumotlar faylga emas, shu brauzer xotirasiga saqlanadi (ekranda shunday yoziladi).
- Testlar: server ishlab turganda `http://localhost:8765/tests.html`.
- Talab: Windows 10/11 (PowerShell o‘rnatilgan bo‘ladi). Node yoki Python kerak emas.

Lokal rejimda Claude AI tahlili ishlamaydi (qoidalarga asoslangan tahlil to‘liq ishlaydi), bulutli sinxronlash ham yo‘q. Rollar lokal rejimda faqat namoyish uchun almashtiriladi — haqiqiy ruxsat cheklovi bulutli versiyada.

## Texnologiyalar

- HTML, CSS, oddiy JavaScript (framework yo‘q, build bosqichi yo‘q)
- Chart.js 4.4.1 — grafiklar
- SheetJS (xlsx) 0.18.5 — Excel fayl (talab qilinganda yuklanadi)
- jsPDF 2.5.1 + jspdf-autotable 3.8.2 — PDF hisobot (talab qilinganda yuklanadi)
- Google Fonts: Sora, Inter
- Claude artifact imkoniyatlari: `db` (bulutli baza), `user` (yozish huquqi), `downloads` (fayl yuklab olish), `sample` (ixtiyoriy Claude tahlili)

## Ma'lumotlar bazasi va sinxronlash

- Ma'lumotlar Claude artifact'ining umumiy bulutli bazasida, 5 ta to‘plamda: `sources`, `incomes`, `budgets`, `expenses`, `settings/main`.
- Har bir yozuv alohida hujjat. Jami summalar (daromad, qoldiq, ijro) **saqlanmaydi** — har safar yozuvlardan qayta hisoblanadi. Shu sabab ikki marta hisoblash yoki bir vaqtdagi tahrirlar summani buzmaydi.
- Har bir to‘plamga `onSnapshot` obunasi: telefonda kiritilgan yozuv kompyuterda avtomatik paydo bo‘ladi, sahifa yangilanganda yo‘qolmaydi.
- Holat belgisi: «Ulanmoqda», «Bulut bilan sinxron», «Saqlanmoqda», «Sinxron xatosi» (qayta ulanish tugmasi bilan), «Lokal demo». 10 soniyada javob bo‘lmasa ogohlantirish chiqadi.
- Yozuv identifikatori forma ochilganda yaratiladi, saqlash tugmasi bosilganda o‘chiriladi — ikki marta bosish yoki qayta urinish ikkinchi yozuv yaratmaydi.
- Ruxsatlar: artifact egasi va Contributor/Editor yozadi; Viewer faqat ko‘radi (interfeysda tugmalar yashiriladi). `localStorage` ishlatilmaydi. Hech qanday maxfiy kalit kodda yo‘q, Supabase ulanmagan.
- **Cheklov:** budjet ajratmasi tekshiruvi foydalanuvchi qurilmasida bajariladi. Ikki kishi aynan bir soniyada bir manbadan oxirgi mablag‘ni ajratsa, ikkalasi ham o‘tib ketishi mumkin. Bunday holat yuz bersa, «Xavflar» bo‘limi darhol «manbada kamomad» (kritik) xavfini ko‘rsatadi.

## Rollar va rahbariyat tasdig‘i

| Rol | Kim (Share menyusida) | Nima qila oladi |
|---|---|---|
| Rahbariyat | Artifact egasi, Editor | Hammasini to‘g‘ridan-to‘g‘ri o‘zgartiradi, so‘rovlarni tasdiqlaydi/rad etadi, budjetni tasdiqlaydi, muzlatadi, mablag‘ ko‘chiradi. «Rahbar paneli» faqat unga ko‘rinadi |
| Xodim | Contributor | Daromad, budjet, xarajat, o‘chirish va ko‘chirish uchun faqat **so‘rov** yuboradi. So‘rov tasdiqlanmaguncha hech bir raqam o‘zgarmaydi |
| Kuzatuvchi | Viewer | Faqat ko‘radi |

Cheklov interfeysda emas, **bazaning ruxsat qoidalarida** o‘rnatilgan:
- asosiy ma'lumotlar (`sources`, `incomes`, `budgets`, `expenses`, `decisions`, `audit`, `settings`) — o‘qish hammaga, yozish faqat `admin` (rahbariyat);
- `requests/<foydalanuvchi id>` — har bir xodim faqat o‘z so‘rovlarini yozadi va ko‘radi; rahbariyat hammasini ko‘radi.

Tasdiqlangan so‘rov bir xil identifikator bilan qo‘llanadi — ikki rahbar bir vaqtda tasdiqlasa ham summa ikkilanmaydi. Har bir tasdiq, rad etish va rahbar amali `audit` jurnaliga yoziladi.

Rahbar paneli: kutilayotgan so‘rovlar (har biri uchun kassa, taqsimlanmagan mablag‘ va budjet ijrosiga ta'siri oldindan hisoblanadi), budjetlarni boshqarish (ko‘chirish, muzlatish, faollashtirish, limit), asosiy xavflar, qarorlar jurnali. Sinash uchun rahbar yuqoridagi «Rahbariyat» belgisini bosib, xodim ko‘rinishiga o‘tishi mumkin.

**Cheklov:** mablag‘ ko‘chirish ikki budjet hujjatini ketma-ket yozadi; ikkinchi yozuv xatoga uchrasa, xabar chiqadi va qayta urinish kerak bo‘ladi.

## Demo ma'lumotlar (universitet)

Kontrakt to‘lovlari 700 mln · Qo‘shimcha ta'lim xizmatlari 50 mln · Ijara 20 mln = **770 mln**.
Budjet «Sun'iy intellekt laboratoriyasi loyihasi» 30 mln (kontraktdan), xarajatlar 14 + 6 + 5 = **25 mln**, qoldiq **5 mln**, taqsimlanmagan 740 mln.

## Testlar

**Rahbariyat oqimi (brauzerda, lokal demo):** tushum so‘rovini tasdiqlash (770 → 774 mln), budjet so‘rovini sababsiz rad etish bloklandi va sabab bilan rad etildi, limitdan oshgan xarajatni tasdiqlash (25 → 33 mln), xodim rejimida «So‘rov yuborish» va raqamlar o‘zgarmasligi, xodimga holat tugmalari ko‘rinmasligi, rahbar tasdig‘idan keyin qo‘llanishi, budjetni muzlatish va undan xarajat bloklanishi, jurnal yozuvlari. Bulutli bazada: xodim (`interact`) darajasida asosiy ma'lumotni yozish rad etildi va boshqalarning so‘rovlari unga ko‘rinmadi.

**Haqiqiy avtomatik testlar (89 ta, 89 ta o‘tdi)** — `tests.html`: demo raqamlar, daromad/budjet/xarajat validatsiyasi, limit nazorati, ikki marta hisoblashdan himoya, 8 turdagi xavf, tahlil, prognoz, simulyatsiya (asl ma'lumot o‘zgarmasligi), hisobotlar, formatlash.

**Brauzerda qo‘lda bajarilgan tekshiruvlar (lokal demo rejimida):** limitdan oshgan xarajat ruxsatsiz bloklandi, ruxsat + sabab bilan saqlandi va xavf paydo bo‘ldi; xarajati bor budjetni o‘chirish bloklandi; daromad qo‘shish va tasdiq bilan o‘chirish; manba filtri; manbadan ortiq ajratma rad etildi. 360, 390, 768, 1024, 1440 px kengliklarda 8 ta sahifaning hech birida gorizontal toshib chiqish yo‘q.

**Bulutli baza:** demo ma'lumotlar bazaga yozildi va «faqat ko‘rish» darajasida qayta o‘qildi.

**Tekshirilmagan:** haqiqiy Contributor akkaunti orqali so‘rov yuborish (qoidaga ko‘ra ruxsat etilgan, lekin ikkinchi akkaunt bilan sinalmagan); ikki real qurilma o‘rtasidagi jonli sinxronlash; Excel/PDF faylni artifact ichida yuklab olish; Claude tahlili (birinchi bosishda ruxsat so‘raydi). Bular nashr qilingan sahifada qo‘lda sinab ko‘rilishi kerak.
