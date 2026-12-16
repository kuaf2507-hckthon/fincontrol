/* FINCONTROL — hisob-kitob yadrosi (sof funksiyalar, DOM'siz).
   Brauzerda window.FC sifatida, Node'da module.exports sifatida ishlaydi.
   Barcha summalar butun so'mda. Sanalar 'YYYY-MM-DD' ko'rinishida.
   Muhim tamoyil: jami summalar hech qachon alohida saqlanmaydi — har safar
   yozuvlardan qayta hisoblanadi. Shu sababli ikki marta hisoblash yoki
   bir vaqtdagi tahrirlar natijasida "yig'ilib qolgan" xato yuzaga kelmaydi. */
(function (root) {
  'use strict';

  var MONTHS = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyn', 'Iyl', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'];
  var MONTHS_FULL = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];

  var BUDGET_TYPES = ['Ilmiy-innovatsion', 'Ta‘lim jarayoni', 'Infratuzilma', 'Talabalar faoliyati', 'Kadrlar malakasi', 'Ma‘muriy', 'Boshqa'];
  var EXPENSE_CATEGORIES = ['Uskunalar', 'Dasturiy ta‘minot', 'Xizmatlar', 'Ish haqi va mukofot', 'Ta‘mirlash', 'Kommunal', 'Tadbirlar', 'Xizmat safari', 'Rejadan tashqari', 'Boshqa'];
  var SOURCE_TYPES = ['Asosiy faoliyat', 'Qo‘shimcha xizmat', 'Ijara', 'Grant', 'Homiylik', 'Boshqa'];
  var STATUSES = { draft: 'Qoralama', approved: 'Tasdiqlangan', review: 'Qayta ko‘rib chiqishda', frozen: 'Muzlatilgan' };
  var KIND_LABEL = { sources: 'Daromad manbasi', incomes: 'Tushum', budgets: 'Budjet', expenses: 'Xarajat', transfer: 'Mablag‘ ko‘chirish' };
  var OP_LABEL = { create: 'Yangi', update: 'Tahrirlash', delete: 'O‘chirish', apply: 'Ko‘chirish' };

  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function sum(arr, f) { var s = 0; for (var i = 0; i < arr.length; i++) s += num(f ? f(arr[i]) : arr[i]); return s; }
  function round1(x) { return Math.round(x * 10) / 10; }
  function pct(a, b) { return b > 0 ? (a / b) * 100 : 0; }

  function fmt(n) {
    n = Math.round(num(n));
    var neg = n < 0; n = Math.abs(n);
    var s = String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return (neg ? '−' : '') + s + ' so‘m';
  }
  function fmtShort(n) {
    n = num(n);
    var a = Math.abs(n), neg = n < 0 ? '−' : '';
    if (a >= 1e9) return neg + round1(a / 1e9).toString().replace('.', ',') + ' mlrd';
    if (a >= 1e6) return neg + round1(a / 1e6).toString().replace('.', ',') + ' mln';
    if (a >= 1e3) return neg + Math.round(a / 1e3) + ' ming';
    return neg + Math.round(a);
  }
  function fmtPct(p) { return round1(num(p)).toString().replace('.', ',') + '%'; }
  function monthKey(d) { return String(d || '').slice(0, 7); }
  function monthLabel(k) { var p = k.split('-'); return MONTHS[Number(p[1]) - 1] + ' ' + p[0].slice(2); }
  function monthLabelFull(k) { var p = k.split('-'); return MONTHS_FULL[Number(p[1]) - 1] + ' ' + p[0]; }
  function addMonths(k, n) {
    var p = k.split('-'); var y = Number(p[0]), m = Number(p[1]) - 1 + n;
    y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    return y + '-' + String(m + 1).padStart(2, '0');
  }
  function monthRange(a, b) { var out = []; var k = a; var guard = 0; while (k <= b && guard++ < 240) { out.push(k); k = addMonths(k, 1); } return out; }
  function daysBetween(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000); }
  function todayStr(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function isDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !isNaN(Date.parse(s)); }

  function emptyState() { return { sources: [], incomes: [], budgets: [], expenses: [], settings: {} }; }

  /* ---------- Asosiy hisob-kitob ---------- */
  function sourceIncome(state, sourceId) { return sum(state.incomes.filter(function (i) { return i.sourceId === sourceId; }), function (i) { return i.amount; }); }
  function sourceAllocated(state, sourceId, excludeBudgetId) {
    return sum(state.budgets.filter(function (b) { return b.sourceId === sourceId && b.id !== excludeBudgetId; }), function (b) { return b.amount; });
  }
  function availableForSource(state, sourceId, excludeBudgetId) { return sourceIncome(state, sourceId) - sourceAllocated(state, sourceId, excludeBudgetId); }
  function budgetSpent(state, budgetId, excludeExpenseId) {
    return sum(state.expenses.filter(function (e) { return e.budgetId === budgetId && e.id !== excludeExpenseId; }), function (e) { return e.amount; });
  }

  function compute(state, today) {
    today = today || todayStr();
    var totalIncome = sum(state.incomes, function (i) { return i.amount; });
    var totalExpense = sum(state.expenses, function (e) { return e.amount; });
    var totalBudget = sum(state.budgets, function (b) { return b.amount; });
    var spent = sum(state.expenses.filter(function (e) { return state.budgets.some(function (b) { return b.id === e.budgetId; }); }), function (e) { return e.amount; });
    var remaining = totalBudget - spent;
    var unallocated = totalIncome - totalBudget;
    var cash = totalIncome - totalExpense;

    var bySource = state.sources.map(function (s) {
      var inc = sourceIncome(state, s.id), alloc = sourceAllocated(state, s.id);
      return { id: s.id, name: s.name, type: s.type, color: s.color, income: inc, allocated: alloc, available: inc - alloc, share: pct(inc, totalIncome), count: state.incomes.filter(function (i) { return i.sourceId === s.id; }).length };
    }).sort(function (a, b) { return b.income - a.income; });

    var byBudget = state.budgets.map(function (b) {
      var sp = budgetSpent(state, b.id);
      var p = pct(sp, b.amount);
      var warn = num(b.warnPct) || 80;
      var level = sp > b.amount ? 'over' : p >= warn ? 'near' : 'ok';
      var src = state.sources.find(function (s) { return s.id === b.sourceId; });
      var totalDays = (isDate(b.start) && isDate(b.end)) ? Math.max(1, daysBetween(b.start, b.end)) : 0;
      var elapsed = totalDays ? Math.min(totalDays, Math.max(0, daysBetween(b.start, today))) : 0;
      return { id: b.id, name: b.name, type: b.type, status: b.status || 'draft', sourceId: b.sourceId, sourceName: src ? src.name : '—', amount: num(b.amount), spent: sp, remaining: num(b.amount) - sp, pct: p, warnPct: warn, level: level, start: b.start, end: b.end, timePct: totalDays ? pct(elapsed, totalDays) : 0, daysLeft: totalDays ? Math.max(0, daysBetween(today, b.end)) : 0, count: state.expenses.filter(function (e) { return e.budgetId === b.id; }).length };
    }).sort(function (a, b) { return b.amount - a.amount; });

    var catMap = {};
    state.expenses.forEach(function (e) { var c = e.category || 'Boshqa'; catMap[c] = (catMap[c] || 0) + num(e.amount); });
    var byCategory = Object.keys(catMap).map(function (k) { return { name: k, amount: catMap[k], share: pct(catMap[k], totalExpense) }; }).sort(function (a, b) { return b.amount - a.amount; });

    var monthly = monthlySeries(state);

    var overLimit = state.expenses.filter(function (e) { return e.overLimit; });
    return {
      totalIncome: totalIncome, totalExpense: totalExpense, totalBudget: totalBudget, spent: spent, remaining: remaining,
      execPct: pct(spent, totalBudget), unallocated: unallocated, cash: cash,
      allocPct: pct(totalBudget, totalIncome), costRatio: pct(totalExpense, totalIncome),
      bySource: bySource, byBudget: byBudget, byCategory: byCategory, monthly: monthly,
      overLimitCount: overLimit.length, overLimitSum: sum(overLimit, function (e) { return e.amount; }),
      counts: { sources: state.sources.length, incomes: state.incomes.length, budgets: state.budgets.length, expenses: state.expenses.length }
    };
  }

  function monthlySeries(state) {
    var keys = [];
    state.incomes.forEach(function (i) { if (isDate(i.date)) keys.push(monthKey(i.date)); });
    state.expenses.forEach(function (e) { if (isDate(e.date)) keys.push(monthKey(e.date)); });
    if (!keys.length) return [];
    keys.sort();
    var range = monthRange(keys[0], keys[keys.length - 1]);
    var bal = 0;
    return range.map(function (k) {
      var inc = sum(state.incomes.filter(function (i) { return monthKey(i.date) === k; }), function (i) { return i.amount; });
      var exp = sum(state.expenses.filter(function (e) { return monthKey(e.date) === k; }), function (e) { return e.amount; });
      bal += inc - exp;
      return { month: k, label: monthLabel(k), income: inc, expense: exp, net: inc - exp, balance: bal };
    });
  }

  /* ---------- Validatsiya ---------- */
  function validateSource(state, s, editingId) {
    var errors = {};
    var name = String(s.name || '').trim();
    if (name.length < 2) errors.name = 'Manba nomi kamida 2 ta belgidan iborat bo‘lsin.';
    else if (state.sources.some(function (x) { return x.id !== editingId && x.name.trim().toLowerCase() === name.toLowerCase(); })) errors.name = 'Bunday nomli manba allaqachon mavjud.';
    if (!s.type) errors.type = 'Manba turini tanlang.';
    return errors;
  }

  function validateIncome(state, inc, editingId) {
    var errors = {};
    var amount = num(inc.amount);
    if (!state.sources.some(function (s) { return s.id === inc.sourceId; })) errors.sourceId = 'Daromad manbasini tanlang.';
    if (!(amount > 0)) errors.amount = 'Summa 0 dan katta bo‘lishi kerak.';
    else if (amount > 1e13) errors.amount = 'Summa juda katta.';
    if (!isDate(inc.date)) errors.date = 'Sanani kiriting.';
    // Tahrirlash/o'zgartirish manba bo'yicha ajratilgan budjetdan pastga tushirmasligi kerak
    if (!errors.sourceId && !errors.amount) {
      var old = editingId ? state.incomes.find(function (i) { return i.id === editingId; }) : null;
      if (old) {
        var affected = [old.sourceId];
        if (inc.sourceId !== old.sourceId) affected.push(inc.sourceId);
        affected.forEach(function (sid) {
          var after = sourceIncome(state, sid) - (old.sourceId === sid ? num(old.amount) : 0) + (inc.sourceId === sid ? amount : 0);
          var alloc = sourceAllocated(state, sid);
          if (after < alloc) errors.amount = 'Bu o‘zgarishdan keyin manba tushumi (' + fmt(after) + ') unga bog‘langan budjetlardan (' + fmt(alloc) + ') kam bo‘lib qoladi.';
        });
      }
    }
    return errors;
  }

  function canDeleteIncome(state, id) {
    var inc = state.incomes.find(function (i) { return i.id === id; });
    if (!inc) return { ok: false, reason: 'Yozuv topilmadi.' };
    var after = sourceIncome(state, inc.sourceId) - num(inc.amount);
    var alloc = sourceAllocated(state, inc.sourceId);
    if (after < alloc) return { ok: false, reason: 'O‘chirilsa, manba tushumi (' + fmt(after) + ') budjet ajratmalaridan (' + fmt(alloc) + ') kam bo‘lib qoladi. Avval budjetni kamaytiring.' };
    return { ok: true };
  }
  function canDeleteSource(state, id) {
    var n1 = state.incomes.filter(function (i) { return i.sourceId === id; }).length;
    var n2 = state.budgets.filter(function (b) { return b.sourceId === id; }).length;
    if (n1 || n2) return { ok: false, reason: 'Bu manbaga ' + n1 + ' ta tushum va ' + n2 + ' ta budjet bog‘langan. Avval ularni o‘chiring yoki boshqa manbaga o‘tkazing.' };
    return { ok: true };
  }
  function canDeleteBudget(state, id) {
    var n = state.expenses.filter(function (e) { return e.budgetId === id; }).length;
    if (n) return { ok: false, reason: 'Bu budjetda ' + n + ' ta xarajat bor. Xarajatlar tarixi yo‘qolmasligi uchun avval ularni o‘chiring yoki boshqa budjetga o‘tkazing.' };
    return { ok: true };
  }

  function validateBudget(state, b, editingId) {
    var errors = {};
    var amount = num(b.amount);
    if (String(b.name || '').trim().length < 3) errors.name = 'Budjet nomi kamida 3 ta belgidan iborat bo‘lsin.';
    if (!b.type) errors.type = 'Budjet turini tanlang.';
    if (!state.sources.some(function (s) { return s.id === b.sourceId; })) errors.sourceId = 'Moliyalashtirish manbasini tanlang.';
    if (!(amount > 0)) errors.amount = 'Ajratma summasi 0 dan katta bo‘lishi kerak.';
    if (!isDate(b.start)) errors.start = 'Boshlanish sanasini kiriting.';
    if (!isDate(b.end)) errors.end = 'Tugash sanasini kiriting.';
    else if (isDate(b.start) && b.end < b.start) errors.end = 'Tugash sanasi boshlanishdan oldin bo‘lishi mumkin emas.';
    var w = num(b.warnPct);
    if (!(w >= 50 && w <= 100)) errors.warnPct = 'Ogohlantirish chegarasi 50–100% oralig‘ida bo‘lsin.';
    if (!errors.sourceId && !errors.amount) {
      var avail = availableForSource(state, b.sourceId, editingId);
      if (amount > avail) errors.amount = 'Manbada yetarli mablag‘ yo‘q. Bo‘sh qoldiq: ' + fmt(Math.max(0, avail)) + '.';
    }
    if (editingId && !errors.amount) {
      var sp = budgetSpent(state, editingId);
      if (amount < sp) errors.amount = 'Budjetdan allaqachon ' + fmt(sp) + ' sarflangan. Ajratma bundan kam bo‘lishi mumkin emas.';
    }
    return errors;
  }

  function validateExpense(state, e, editingId) {
    var errors = {};
    var amount = num(e.amount);
    var b = state.budgets.find(function (x) { return x.id === e.budgetId; });
    if (!b) errors.budgetId = 'Budjetni tanlang.';
    else if ((b.status || 'draft') !== 'approved') errors.budgetId = 'Xarajat faqat tasdiqlangan budjetdan qilinadi. Bu budjet holati: ' + STATUSES[b.status || 'draft'] + '.';
    if (!(amount > 0)) errors.amount = 'Summa 0 dan katta bo‘lishi kerak.';
    if (!isDate(e.date)) errors.date = 'Sanani kiriting.';
    if (!e.category) errors.category = 'Kategoriyani tanlang.';
    if (String(e.note || '').trim().length < 3) errors.note = 'Xarajat mazmunini yozing (kamida 3 belgi).';
    var remaining = b ? num(b.amount) - budgetSpent(state, b.id, editingId) : 0;
    var excess = b ? Math.max(0, amount - remaining) : 0;
    var overLimit = !!b && amount > 0 && excess > 0;
    if (overLimit) {
      if (!e.allowOver) errors.amount = 'Budjet qoldig‘i ' + fmt(Math.max(0, remaining)) + '. Limitdan ' + fmt(excess) + ' oshadi — ruxsat belgisini qo‘ying va sababini yozing.';
      else if (String(e.reason || '').trim().length < 10) errors.reason = 'Limitdan oshish sababini batafsil yozing (kamida 10 belgi).';
    }
    return { errors: errors, overLimit: overLimit, excess: excess, remaining: remaining };
  }

  function hasErrors(o) { return Object.keys(o).length > 0; }

  /* ---------- Prognoz ---------- */
  // Usul: oxirgi (ko'pi bilan) 3 oyning o'rtachasi + yarim kuchdagi chiziqli trend, manfiy bo'lmaydi.
  function forecast(state, months) {
    months = months || 3;
    var m = monthlySeries(state);
    if (!m.length) return { method: 'Ma‘lumot yo‘q', points: [] };
    var last = m.slice(-3);
    var avgI = sum(last, function (x) { return x.income; }) / last.length;
    var avgE = sum(last, function (x) { return x.expense; }) / last.length;
    var slopeI = last.length > 1 ? (last[last.length - 1].income - last[0].income) / (last.length - 1) : 0;
    var slopeE = last.length > 1 ? (last[last.length - 1].expense - last[0].expense) / (last.length - 1) : 0;
    var bal = m[m.length - 1].balance;
    var lastKey = m[m.length - 1].month;
    var pts = [];
    for (var k = 1; k <= months; k++) {
      var inc = Math.max(0, Math.round(avgI + 0.5 * slopeI * k));
      var exp = Math.max(0, Math.round(avgE + 0.5 * slopeE * k));
      bal += inc - exp;
      var key = addMonths(lastKey, k);
      pts.push({ month: key, label: monthLabel(key), income: inc, expense: exp, net: inc - exp, balance: bal });
    }
    return { method: 'Oxirgi ' + last.length + ' oy o‘rtachasi + 50% kuchdagi trend', avgIncome: avgI, avgExpense: avgE, points: pts };
  }

  /* ---------- Xavflarni aniqlash ---------- */
  var LEVEL_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };
  var LEVEL_LABEL = { critical: 'Kritik', high: 'Yuqori', medium: 'O‘rta', low: 'Past' };

  function detectRisks(state, today) {
    today = today || todayStr();
    var c = compute(state, today);
    var risks = [];

    c.byBudget.forEach(function (b) {
      if (b.level === 'over') {
        risks.push({ id: 'over-' + b.id, type: 'Limitdan oshish', level: 'critical', title: '«' + b.name + '» budjeti limitdan oshdi',
          reason: 'Sarflangan mablag‘ ajratilgan limitdan ko‘p.',
          evidence: [['Limit', fmt(b.amount)], ['Sarflangan', fmt(b.spent)], ['Oshgan qism', fmt(b.spent - b.amount)], ['Ijro', fmtPct(b.pct)]],
          impact: fmt(b.spent - b.amount) + ' rejalashtirilmagan mablag‘ boshqa manbalar hisobidan qoplanadi.',
          recommendation: 'Budjetni qayta ko‘rib chiqish holatiga o‘tkazing va kamida ' + fmt(b.spent - b.amount) + ' qo‘shimcha ajratma tasdiqlang yoki keyingi xarajatlarni to‘xtating.' });
      } else if (b.level === 'near') {
        var daily = b.daysLeft > 0 ? b.remaining / b.daysLeft : b.remaining;
        risks.push({ id: 'near-' + b.id, type: 'Limitga yaqinlashish', level: b.pct >= 90 ? 'high' : 'medium', title: '«' + b.name + '» limitga yaqin',
          reason: 'Ijro ' + fmtPct(b.pct) + ' — ogohlantirish chegarasi ' + b.warnPct + '%. Muddatning ' + fmtPct(b.timePct) + ' qismi o‘tgan.',
          evidence: [['Limit', fmt(b.amount)], ['Sarflangan', fmt(b.spent)], ['Qoldiq', fmt(b.remaining)], ['Muddat tugashiga', b.daysLeft + ' kun']],
          impact: 'Hozirgi sur‘atda budjet muddatidan oldin tugashi mumkin.',
          recommendation: 'Qolgan ' + b.daysLeft + ' kunda kuniga o‘rtacha ' + fmt(Math.round(daily)) + ' dan oshmasin. Yirik xarajatlarni oldindan tasdiqlash tartibiga o‘tkazing.' });
      }
      if (b.status === 'approved' && b.level === 'ok' && b.timePct >= 50 && b.pct < 25) {
        risks.push({ id: 'idle-' + b.id, type: 'Ishlatilmayotgan mablag‘', level: 'low', title: '«' + b.name + '» sust ijro etilmoqda',
          reason: 'Muddatning ' + fmtPct(b.timePct) + ' qismi o‘tgan, ijro esa atigi ' + fmtPct(b.pct) + '.',
          evidence: [['Ajratilgan', fmt(b.amount)], ['Sarflangan', fmt(b.spent)], ['Ishlatilmagan', fmt(b.remaining)]],
          impact: fmt(b.remaining) + ' muzlab qolgan.', recommendation: 'Mas‘ul bilan ijro rejasini aniqlashtiring yoki ' + fmt(Math.round(b.remaining * 0.5)) + ' (50%) ni zarur budjetlarga ko‘chirishni ko‘rib chiqing.' });
      }
    });

    c.bySource.forEach(function (s) {
      if (s.available < 0) risks.push({ id: 'short-src-' + s.id, type: 'Mablag‘ yetishmovchiligi', level: 'critical', title: '«' + s.name + '» manbasida kamomad',
        reason: 'Manbadan ajratilgan budjetlar uning tushumidan ko‘p.', evidence: [['Tushum', fmt(s.income)], ['Ajratilgan', fmt(s.allocated)], ['Kamomad', fmt(-s.available)]],
        impact: fmt(-s.available) + ' miqdoridagi budjet real pul bilan ta‘minlanmagan.', recommendation: 'Budjetlarni ' + fmt(-s.available) + ' ga qisqartiring yoki qo‘shimcha tushumni rasmiylashtiring.' });
    });

    if (c.totalIncome > 0 && c.bySource.length) {
      var top = c.bySource[0];
      if (top.share > 50) risks.push({ id: 'conc', type: 'Bir manbaga bog‘liqlik', level: top.share > 75 ? 'high' : 'medium', title: 'Daromadning ' + fmtPct(top.share) + ' qismi bitta manbadan',
        reason: '«' + top.name + '» ulushi xavfsiz chegara (50%) dan yuqori.', evidence: [['Manba tushumi', fmt(top.income)], ['Jami daromad', fmt(c.totalIncome)], ['Ulush', fmtPct(top.share)]],
        impact: 'Bu manba 15% kamaysa, jami daromad ' + fmt(Math.round(top.income * 0.15)) + ' ga qisqaradi.',
        recommendation: 'Boshqa manbalar ulushini oshiring: qo‘shimcha ta‘lim kurslari, grantlar, homiylik. Maqsad — 3 yil ichida asosiy manba ulushini 75% dan pastga tushirish.' });
    }

    var m = c.monthly;
    var withIncome = m.filter(function (x) { return x.income > 0; });
    if (withIncome.length >= 2) {
      var a = withIncome[withIncome.length - 2], b2 = withIncome[withIncome.length - 1];
      var ch = pct(b2.income - a.income, a.income);
      if (ch <= -15) risks.push({ id: 'decline', type: 'Daromad kamayishi', level: ch <= -30 ? 'high' : 'medium', title: 'Daromad ' + fmtPct(-ch) + ' kamaydi',
        reason: monthLabelFull(b2.month) + ' tushumi ' + monthLabelFull(a.month) + 'ga nisbatan pasaygan.', evidence: [[monthLabelFull(a.month), fmt(a.income)], [monthLabelFull(b2.month), fmt(b2.income)], ['O‘zgarish', fmtPct(ch)]],
        impact: 'Oylik tushum ' + fmt(a.income - b2.income) + ' ga kam. Joriy oy hali tugamagan bo‘lsa, raqam yakuniy emas.',
        recommendation: 'Kontrakt to‘lovlari bo‘yicha qarzdorlik ro‘yxatini tekshiring va to‘lov jadvalini eslatma bilan nazorat qiling.' });
    }
    var withExp = m.filter(function (x) { return x.expense > 0; });
    if (withExp.length >= 3) {
      var lastE = withExp[withExp.length - 1];
      var prior = withExp.slice(0, -1);
      var avgPrior = sum(prior, function (x) { return x.expense; }) / prior.length;
      if (lastE.expense > avgPrior * 1.5) risks.push({ id: 'spike', type: 'Xarajat keskin oshishi', level: lastE.expense > avgPrior * 2 ? 'high' : 'medium', title: 'Xarajatlar keskin oshdi',
        reason: monthLabelFull(lastE.month) + ' xarajati oldingi oylar o‘rtachasidan ' + fmtPct(pct(lastE.expense - avgPrior, avgPrior)) + ' yuqori.',
        evidence: [['Oxirgi oy', fmt(lastE.expense)], ['Oldingi o‘rtacha', fmt(Math.round(avgPrior))]],
        impact: 'Farq: ' + fmt(Math.round(lastE.expense - avgPrior)) + '.', recommendation: 'Shu oyning eng yirik xarajatlarini tekshiring va bir martalik ekanini tasdiqlang.' });
    }

    if (c.cash < 0) risks.push({ id: 'cash', type: 'Mablag‘ yetishmovchiligi', level: 'critical', title: 'Kassa qoldig‘i manfiy', reason: 'Jami xarajat jami daromaddan ko‘p.',
      evidence: [['Daromad', fmt(c.totalIncome)], ['Xarajat', fmt(c.totalExpense)], ['Farq', fmt(c.cash)]], impact: fmt(-c.cash) + ' qoplanmagan.', recommendation: 'Yangi xarajatlarni to‘xtating va tushumlarni tezlashtiring.' });
    else {
      var fc = forecast(state, 3);
      var neg = fc.points.find(function (p) { return p.balance < 0; });
      if (neg) risks.push({ id: 'fc-short', type: 'Mablag‘ yetishmovchiligi', level: 'high', title: neg.label + ' oyida mablag‘ tugashi mumkin', reason: 'Prognozga ko‘ra qoldiq manfiyga o‘tadi.',
        evidence: [['Prognoz qoldiq', fmt(neg.balance)], ['Usul', fc.method]], impact: fmt(-neg.balance) + ' kamomad kutilmoqda.', recommendation: 'Xarajatlar rejasini qayta ko‘rib chiqing va tushumlarni oldinga suring.' });
    }

    if (c.totalIncome > 0) {
      var idleShare = pct(c.unallocated, c.totalIncome);
      if (idleShare > 50) risks.push({ id: 'idle', type: 'Ishlatilmayotgan mablag‘', level: idleShare > 80 ? 'medium' : 'low', title: 'Daromadning ' + fmtPct(idleShare) + ' qismi budjetlarga taqsimlanmagan',
        reason: 'Taqsimlanmagan mablag‘ rejalashtirish nazoratidan tashqarida qolmoqda.', evidence: [['Jami daromad', fmt(c.totalIncome)], ['Budjetlarga ajratilgan', fmt(c.totalBudget)], ['Taqsimlanmagan', fmt(c.unallocated)]],
        impact: 'Rejasiz mablag‘ vaqt o‘tishi bilan qiymatini yo‘qotadi va nazoratsiz sarflanishi mumkin.',
        recommendation: 'Kamida ' + fmt(Math.round(c.totalIncome * 0.1)) + ' (daromadning 10%) ni zaxira fondiga, qolganini ish haqi, infratuzilma va ilmiy loyihalar budjetlariga rasmiy ajrating.' });
    }

    if (c.overLimitCount > 0) risks.push({ id: 'unplanned', type: 'Rejadan tashqari xarajat', level: 'high', title: c.overLimitCount + ' ta xarajat limitdan oshib qilingan',
      reason: 'Bu xarajatlar ruxsat bilan, budjet qoldig‘idan ortiq kiritilgan.', evidence: [['Soni', String(c.overLimitCount)], ['Jami summa', fmt(c.overLimitSum)]],
      impact: 'Budjet intizomi buziladi va boshqa yo‘nalishlar mablag‘i kamayadi.', recommendation: 'Har bir holat sababini rektorat bilan ko‘rib chiqing va tegishli budjetlarga tuzatish ajratmasini kiriting.' });
    var unpl = state.expenses.filter(function (e) { return e.category === 'Rejadan tashqari' && !e.overLimit; });
    if (unpl.length) risks.push({ id: 'unpl-cat', type: 'Rejadan tashqari xarajat', level: 'medium', title: unpl.length + ' ta rejadan tashqari xarajat', reason: '«Rejadan tashqari» kategoriyasidagi xarajatlar.',
      evidence: [['Jami summa', fmt(sum(unpl, function (e) { return e.amount; }))]], impact: 'Rejalashtirish aniqligi pasayadi.', recommendation: 'Bunday xarajatlar uchun alohida zaxira budjeti oching.' });

    risks.sort(function (x, y) { return LEVEL_ORDER[x.level] - LEVEL_ORDER[y.level]; });
    return risks;
  }

  /* ---------- Qoidalarga asoslangan tahlil ---------- */
  function analyze(state, today) {
    var c = compute(state, today);
    var risks = detectRisks(state, today);
    var fc = forecast(state, 3);
    var out = { metrics: c, risks: risks, forecast: fc, insights: [], savings: [], recommendations: [], score: 0 };
    if (!c.totalIncome && !c.totalExpense) return out;

    // Moliyaviy salomatlik balli (0-100): oddiy, tushuntiriladigan formula
    var score = 100;
    risks.forEach(function (r) { score -= { critical: 25, high: 12, medium: 6, low: 2 }[r.level]; });
    out.score = Math.max(0, Math.min(100, Math.round(score)));

    var top = c.bySource[0];
    if (top) out.insights.push({ k: 'Eng katta daromad manbasi', v: top.name, d: fmt(top.income) + ' — jami daromadning ' + fmtPct(top.share) + ' qismi.' });
    var topCat = c.byCategory[0];
    if (topCat) out.insights.push({ k: 'Eng ko‘p xarajat yo‘nalishi', v: topCat.name, d: fmt(topCat.amount) + ' — barcha xarajatlarning ' + fmtPct(topCat.share) + ' qismi.' });
    var topB = c.byBudget.slice().sort(function (a, b) { return b.spent - a.spent; })[0];
    if (topB && topB.spent > 0) out.insights.push({ k: 'Eng faol budjet', v: topB.name, d: fmt(topB.spent) + ' sarflangan, ijro ' + fmtPct(topB.pct) + '.' });
    out.insights.push({ k: 'Xarajat / daromad nisbati', v: fmtPct(c.costRatio), d: '100 so‘m daromadning ' + round1(c.costRatio).toString().replace('.', ',') + ' so‘mi sarflangan.' });

    if (topCat && topCat.amount > 0) out.savings.push({ title: '«' + topCat.name + '» xarajatlarini 10% optimallashtirish', amount: Math.round(topCat.amount * 0.1), how: 'Ochiq tanlov (kamida 3 ta taklif) va ulgurji xarid orqali.' });
    var lic = c.byCategory.find(function (x) { return x.name === 'Dasturiy ta‘minot'; });
    if (lic) out.savings.push({ title: 'Dasturiy litsenziyalar uchun ta‘lim chegirmasi', amount: Math.round(lic.amount * 0.3), how: 'Ko‘plab ishlab chiqaruvchilar oliy ta‘lim muassasalariga 30–50% chegirma beradi; ochiq kodli muqobillarni ham ko‘rib chiqing.' });
    c.byBudget.filter(function (b) { return b.status === 'approved' && b.remaining > 0 && b.timePct >= 50 && b.pct < 25; }).forEach(function (b) {
      out.savings.push({ title: '«' + b.name + '» dagi ishlatilmagan qoldiq', amount: b.remaining, how: 'Ijro rejasi bo‘lmasa, boshqa budjetga ko‘chiring.' });
    });

    if (c.unallocated > 0) out.recommendations.push({ title: 'Zaxira fondini shakllantiring', text: 'Taqsimlanmagan ' + fmt(c.unallocated) + ' dan ' + fmt(Math.round(c.totalIncome * 0.1)) + ' (daromadning 10%) ni kutilmagan xarajatlar uchun zaxiraga ajrating.' });
    if (top && top.share > 75) out.recommendations.push({ title: 'Daromad manbalarini diversifikatsiya qiling', text: '«' + top.name + '» ulushi ' + fmtPct(top.share) + '. Boshqa manbalarni ' + fmt(Math.round(c.totalIncome * 0.1)) + ' ga oshirish ulushni ' + fmtPct(pct(top.income, c.totalIncome * 1.1)) + ' gacha tushiradi.' });
    c.byBudget.filter(function (b) { return b.level !== 'ok'; }).forEach(function (b) {
      out.recommendations.push({ title: '«' + b.name + '» budjetini nazoratga oling', text: 'Qoldiq ' + fmt(b.remaining) + ', ijro ' + fmtPct(b.pct) + '. Keyingi xarajatlarni moliya bo‘limi oldindan tasdiqlasin.' });
    });
    if (fc.points.length) {
      var lastP = fc.points[fc.points.length - 1];
      out.recommendations.push({ title: '3 oylik prognoz', text: lastP.label + ' oxirida kutilayotgan qoldiq: ' + fmt(lastP.balance) + ' (' + fc.method + ').' });
    }
    return out;
  }

  /* ---------- What-if simulyatsiya (asl holatni o'zgartirmaydi) ---------- */
  function clone(state) { return JSON.parse(JSON.stringify(state)); }
  function simulate(state, sc) {
    var s = clone(state);
    var notes = [];
    var incPct = num(sc.incomePct), expPct = num(sc.expensePct);
    if (incPct) { s.incomes.forEach(function (i) { i.amount = Math.round(num(i.amount) * (1 + incPct / 100)); }); notes.push('Daromad ' + (incPct > 0 ? '+' : '') + incPct + '%'); }
    if (expPct) { s.expenses.forEach(function (e) { e.amount = Math.round(num(e.amount) * (1 + expPct / 100)); }); notes.push('Xarajat ' + (expPct > 0 ? '+' : '') + expPct + '%'); }
    if (num(sc.newProject) > 0) {
      var src = sc.newProjectSource || (s.sources[0] && s.sources[0].id);
      s.budgets.push({ id: '__sim_new', name: sc.newProjectName || 'Yangi loyiha', type: 'Ilmiy-innovatsion', sourceId: src, amount: num(sc.newProject), status: 'approved', warnPct: 80, start: todayStr(), end: todayStr() });
      notes.push('Yangi loyiha: ' + fmt(sc.newProject));
    }
    var moved = 0;
    if (num(sc.transferAmount) > 0 && sc.transferFrom && sc.transferTo && sc.transferFrom !== sc.transferTo) {
      var from = s.budgets.find(function (b) { return b.id === sc.transferFrom; });
      var to = s.budgets.find(function (b) { return b.id === sc.transferTo; });
      if (from && to) { moved = num(sc.transferAmount); from.amount = num(from.amount) - moved; to.amount = num(to.amount) + moved; notes.push('Ko‘chirish: ' + fmt(moved)); }
    }
    var before = compute(state), after = compute(s);
    var problems = [];
    after.bySource.forEach(function (x) { if (x.available < 0) problems.push('«' + x.name + '» manbasida ' + fmt(-x.available) + ' kamomad yuzaga keladi.'); });
    after.byBudget.forEach(function (b) {
      if (b.level === 'over') problems.push('«' + b.name + '» limitdan ' + fmt(-b.remaining) + ' ga oshadi.');
      else if (b.level === 'near') problems.push('«' + b.name + '» ijrosi ' + fmtPct(b.pct) + ' — limitga yaqin.');
    });
    if (after.cash < 0) problems.push('Kassa qoldig‘i manfiy: ' + fmt(after.cash) + '.');
    return { state: s, before: before, after: after, notes: notes, problems: problems, risksAfter: detectRisks(s) };
  }

  /* ---------- Hisobotlar ---------- */
  function inRange(d, from, to) { return (!from || d >= from) && (!to || d <= to); }
  function filterByDate(state, from, to) {
    return { sources: state.sources, budgets: state.budgets, settings: state.settings,
      incomes: state.incomes.filter(function (i) { return inRange(i.date, from, to); }),
      expenses: state.expenses.filter(function (e) { return inRange(e.date, from, to); }) };
  }
  function nameOf(list, id) { var x = list.find(function (y) { return y.id === id; }); return x ? x.name : '—'; }
  function reportTables(state, from, to) {
    var f = filterByDate(state, from, to);
    var c = compute(f);
    return {
      period: (from || 'boshidan') + ' — ' + (to || 'bugungacha'),
      metrics: c,
      incomes: { title: 'Daromadlar', head: ['Sana', 'Manba', 'Izoh', 'Summa'], rows: f.incomes.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).map(function (i) { return [i.date, nameOf(f.sources, i.sourceId), i.note || '', num(i.amount)]; }), total: c.totalIncome },
      expenses: { title: 'Xarajatlar', head: ['Sana', 'Budjet', 'Kategoriya', 'Mazmuni', 'Summa'], rows: f.expenses.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).map(function (e) { return [e.date, nameOf(f.budgets, e.budgetId), e.category, (e.note || '') + (e.overLimit ? ' [limitdan oshgan: ' + (e.reason || '') + ']' : ''), num(e.amount)]; }), total: c.totalExpense },
      execution: { title: 'Budjet ijrosi', head: ['Budjet', 'Manba', 'Holat', 'Ajratilgan', 'Sarflangan', 'Ijro %'], rows: c.byBudget.map(function (b) { return [b.name, b.sourceName, STATUSES[b.status], b.amount, b.spent, round1(b.pct)]; }) },
      balances: { title: 'Qolgan mablag‘lar', head: ['Ko‘rsatkich', 'Summa'], rows: [['Jami daromad', c.totalIncome], ['Jami xarajat', c.totalExpense], ['Kassa qoldig‘i', c.cash], ['Budjetlarga ajratilgan', c.totalBudget], ['Budjetlarda qolgan', c.remaining], ['Taqsimlanmagan', c.unallocated]].concat(c.bySource.map(function (s) { return ['Manba bo‘sh qoldig‘i: ' + s.name, s.available]; })) },
      efficiency: { title: 'Moliyaviy samaradorlik', head: ['Ko‘rsatkich', 'Qiymat', 'Izoh'], rows: [
        ['Budjet ijrosi', fmtPct(c.execPct), 'Sarflangan / ajratilgan'],
        ['Xarajat / daromad', fmtPct(c.costRatio), 'Har 100 so‘m daromadga xarajat'],
        ['Taqsimlash darajasi', fmtPct(c.allocPct), 'Budjetlarga ajratilgan / daromad'],
        ['Limitdan oshgan xarajatlar', String(c.overLimitCount), fmt(c.overLimitSum)],
        ['O‘rtacha oylik xarajat', fmt(c.monthly.length ? Math.round(c.totalExpense / c.monthly.length) : 0), c.monthly.length + ' oy bo‘yicha']] }
    };
  }

  /* ---------- Demo ma'lumotlar (universitet) ---------- */
  function demoData() {
    var S = { contract: 'src-kontrakt', extra: 'src-qoshimcha', rent: 'src-ijara' };
    var sources = [
      { id: S.contract, name: 'Kontrakt to‘lovlari', type: 'Asosiy faoliyat', color: '#D4AF37', note: 'Talabalarning to‘lov-kontrakt mablag‘lari' },
      { id: S.extra, name: 'Qo‘shimcha ta‘lim xizmatlari', type: 'Qo‘shimcha xizmat', color: '#2FA36B', note: 'Malaka oshirish va tayyorlov kurslari' },
      { id: S.rent, name: 'Ijara daromadi', type: 'Ijara', color: '#F5D76E', note: 'Bo‘sh auditoriya va maydonlar ijarasi' }
    ];
    var incomes = [];
    function inc(id, src, date, amount, note) { incomes.push({ id: id, sourceId: src, date: date, amount: amount, note: note }); }
    inc('inc-k-09', S.contract, '2026-09-15', 280000000, 'Kuzgi semestr, 1-to‘lov');
    inc('inc-k-10', S.contract, '2026-10-15', 180000000, 'Kuzgi semestr, 2-to‘lov');
    inc('inc-k-11', S.contract, '2026-11-15', 140000000, 'Qarzdorlik bo‘yicha tushum');
    inc('inc-k-12', S.contract, '2026-12-10', 100000000, 'Bahorgi semestr avansi');
    inc('inc-q-09', S.extra, '2026-09-20', 20000000, 'IT kurslari, sentabr guruhi');
    inc('inc-q-10', S.extra, '2026-10-20', 12000000, 'Ingliz tili kurslari');
    inc('inc-q-11', S.extra, '2026-11-20', 10000000, 'Malaka oshirish kursi');
    inc('inc-q-12', S.extra, '2026-12-08', 8000000, 'Tayyorlov kurslari');
    inc('inc-i-09', S.rent, '2026-09-05', 5000000, 'Konferens-zal ijarasi');
    inc('inc-i-10', S.rent, '2026-10-05', 5000000, 'Konferens-zal ijarasi');
    inc('inc-i-11', S.rent, '2026-11-05', 5000000, 'Konferens-zal ijarasi');
    inc('inc-i-12', S.rent, '2026-12-05', 5000000, 'Konferens-zal ijarasi');
    var budgets = [
      { id: 'bud-ai-lab', name: 'Sun‘iy intellekt laboratoriyasi loyihasi', type: 'Ilmiy-innovatsion', sourceId: S.contract, amount: 30000000, start: '2026-10-01', end: '2027-01-31', status: 'approved', warnPct: 80, owner: 'Ilmiy ishlar bo‘yicha prorektor' }
    ];
    var expenses = [
      { id: 'exp-1', budgetId: 'bud-ai-lab', date: '2026-10-20', amount: 14000000, category: 'Uskunalar', note: 'GPU ishchi stansiyalari (2 dona)', overLimit: false },
      { id: 'exp-2', budgetId: 'bud-ai-lab', date: '2026-11-12', amount: 6000000, category: 'Dasturiy ta‘minot', note: 'Tahlil dasturlari litsenziyasi (1 yil)', overLimit: false },
      { id: 'exp-3', budgetId: 'bud-ai-lab', date: '2026-12-05', amount: 5000000, category: 'Xizmatlar', note: 'O‘qituvchilar uchun amaliy trening', overLimit: false }
    ];
    return { sources: sources, incomes: incomes, budgets: budgets, expenses: expenses, settings: { orgName: 'Namuna Universiteti', year: '2026–2027 o‘quv yili' } };
  }

  /* ---------- Rahbariyat tasdig'i: o'zgarishlar (change) ----------
     change = { kind: 'sources'|'incomes'|'budgets'|'expenses'|'transfer', op: 'create'|'update'|'delete'|'apply',
                targetId, data }   (transfer: data = {from, to, amount, reason}) */
  function validateTransfer(state, t) {
    var errors = {};
    var amount = num(t.amount);
    var from = state.budgets.find(function (b) { return b.id === t.from; });
    var to = state.budgets.find(function (b) { return b.id === t.to; });
    if (!from) errors.from = 'Qaysi budjetdan ko‘chirilishini tanlang.';
    if (!to) errors.to = 'Qaysi budjetga ko‘chirilishini tanlang.';
    if (from && to && from.id === to.id) errors.to = 'Bir xil budjetni tanlab bo‘lmaydi.';
    if (!(amount > 0)) errors.amount = 'Summa 0 dan katta bo‘lishi kerak.';
    if (String(t.reason || '').trim().length < 5) errors.reason = 'Ko‘chirish sababini yozing (kamida 5 belgi).';
    if (!errors.from && !errors.amount) {
      var free = num(from.amount) - budgetSpent(state, from.id);
      if (amount > free) errors.amount = '«' + from.name + '» da sarflanmagan qoldiq ' + fmt(Math.max(0, free)) + '. Bundan ko‘p ko‘chirib bo‘lmaydi.';
    }
    if (!errors.from && !errors.to && !errors.amount && to.sourceId !== from.sourceId) {
      var avail = availableForSource(state, to.sourceId);
      if (amount > avail) errors.amount = 'Budjetlar turli manbadan. «' + to.name + '» manbasida bo‘sh mablag‘ ' + fmt(Math.max(0, avail)) + '.';
    }
    return errors;
  }

  function applyChange(state, ch) {
    var s = clone(state);
    if (ch.kind === 'transfer') {
      var f = s.budgets.find(function (b) { return b.id === ch.data.from; });
      var t = s.budgets.find(function (b) { return b.id === ch.data.to; });
      if (f && t) { f.amount = num(f.amount) - num(ch.data.amount); t.amount = num(t.amount) + num(ch.data.amount); }
      return s;
    }
    var arr = s[ch.kind];
    if (!arr) return s;
    if (ch.op === 'delete') { s[ch.kind] = arr.filter(function (x) { return x.id !== ch.targetId; }); return s; }
    var doc = Object.assign({}, ch.data, { id: ch.targetId });
    var i = arr.findIndex(function (x) { return x.id === ch.targetId; });
    if (i >= 0) arr[i] = doc; else arr.push(doc);
    return s;
  }

  function validateChange(state, ch, opts) {
    opts = opts || {};
    var arr = state[ch.kind] || [];
    var exists = arr.some(function (x) { return x.id === ch.targetId; });
    if ((ch.op === 'update' || ch.op === 'delete') && !exists) return { _: 'Yozuv topilmadi — u allaqachon o‘chirilgan bo‘lishi mumkin.' };
    var editId = exists ? ch.targetId : undefined; // create qayta qo'llansa o'zini ikki marta hisoblamaydi
    var d = ch.data || {};
    var r;
    switch (ch.kind) {
      case 'transfer': return validateTransfer(state, d);
      case 'sources':
        if (ch.op === 'delete') { r = canDeleteSource(state, ch.targetId); return r.ok ? {} : { _: r.reason }; }
        return validateSource(state, d, editId);
      case 'incomes':
        if (ch.op === 'delete') { r = canDeleteIncome(state, ch.targetId); return r.ok ? {} : { _: r.reason }; }
        return validateIncome(state, d, editId);
      case 'budgets':
        if (ch.op === 'delete') { r = canDeleteBudget(state, ch.targetId); return r.ok ? {} : { _: r.reason }; }
        return validateBudget(state, d, editId);
      case 'expenses':
        if (ch.op === 'delete') return {};
        var e = Object.assign({}, d);
        if (opts.leader) { e.allowOver = true; if (String(e.reason || '').trim().length < 10) e.reason = 'Rahbariyat ruxsati bilan tasdiqlandi'; }
        else { e.allowOver = !!(d.allowOver || d.overLimit); }
        return validateExpense(state, e, editId).errors;
    }
    return { _: 'Noma‘lum amal turi.' };
  }

  function nameIn(list, id) { var x = (list || []).find(function (y) { return y.id === id; }); return x ? x.name : '—'; }
  function describeChange(state, ch) {
    var d = ch.data || {};
    var old = (state[ch.kind] || []).find(function (x) { return x.id === ch.targetId; }) || {};
    switch (ch.kind) {
      case 'transfer': return fmt(d.amount) + ': «' + nameIn(state.budgets, d.from) + '» → «' + nameIn(state.budgets, d.to) + '»';
      case 'sources': return ch.op === 'delete' ? '«' + old.name + '» manbasini o‘chirish' : '«' + d.name + '» (' + (d.type || '') + ')';
      case 'incomes': { var x = ch.op === 'delete' ? old : d; return fmt(x.amount) + ' — ' + nameIn(state.sources, x.sourceId) + (x.date ? ', ' + x.date : '') + (x.note ? ' (' + x.note + ')' : ''); }
      case 'budgets': { var b = ch.op === 'delete' ? old : d; return '«' + b.name + '» — ' + fmt(b.amount) + ', manba: ' + nameIn(state.sources, b.sourceId); }
      case 'expenses': { var e = ch.op === 'delete' ? old : d; return fmt(e.amount) + ' — ' + (e.note || '') + ' (' + nameIn(state.budgets, e.budgetId) + ')'; }
    }
    return '';
  }

  function changeImpact(state, ch) {
    var before = compute(state), after = compute(applyChange(state, ch));
    var budIds = [];
    if (ch.kind === 'budgets') budIds.push(ch.targetId);
    if (ch.kind === 'expenses') { budIds.push((ch.data || {}).budgetId); var old = state.expenses.find(function (e) { return e.id === ch.targetId; }); if (old) budIds.push(old.budgetId); }
    if (ch.kind === 'transfer') { budIds.push(ch.data.from, ch.data.to); }
    var budgets = budIds.filter(function (id, i, a) { return id && a.indexOf(id) === i; }).map(function (id) {
      var b0 = before.byBudget.find(function (b) { return b.id === id; }), b1 = after.byBudget.find(function (b) { return b.id === id; });
      return { id: id, name: (b1 || b0 || {}).name, beforePct: b0 ? b0.pct : 0, afterPct: b1 ? b1.pct : 0, afterRemaining: b1 ? b1.remaining : 0, afterLevel: b1 ? b1.level : 'ok' };
    });
    return { before: before, after: after, budgets: budgets };
  }

  // So'rovlar: requests = [{id: <foydalanuvchi id>, items:[{id, change, note, at}]}], decisions = [{id: <so'rov id>, status, ...}]
  function flattenRequests(requests, decisions) {
    var dec = {};
    (decisions || []).forEach(function (d) { dec[d.id] = d; });
    var out = [];
    (requests || []).forEach(function (doc) {
      (doc.items || []).forEach(function (it) { out.push(Object.assign({}, it, { requester: doc.id, decision: dec[it.id] || null, status: dec[it.id] ? dec[it.id].status : 'pending' })); });
    });
    out.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    return out;
  }

  function demoRequests() {
    return [{ id: 'demo-xodim', items: [
      { id: 'req-demo-1', at: '2026-12-15T10:20:00.000Z', note: 'Laboratoriya serveri uchun zarur',
        change: { kind: 'expenses', op: 'create', targetId: 'exp-req-1', data: { budgetId: 'bud-ai-lab', amount: 8000000, date: '2026-12-15', category: 'Uskunalar', note: 'Server uchun xotira modullari', overLimit: true, excess: 3000000, reason: 'Laboratoriya serveri yangi modellar uchun yetarli emas, grant hisoboti yanvarda topshiriladi' } } },
      { id: 'req-demo-2', at: '2026-12-15T14:05:00.000Z', note: 'Yoshlar bilan ishlash bo‘limi taklifi',
        change: { kind: 'budgets', op: 'create', targetId: 'bud-req-sport', data: { name: 'Talabalar sport musobaqasi', type: 'Talabalar faoliyati', sourceId: 'src-qoshimcha', amount: 15000000, start: '2027-01-10', end: '2027-03-31', warnPct: 80, owner: 'Yoshlar bilan ishlash bo‘limi', status: 'approved' } } },
      { id: 'req-demo-3', at: '2026-12-16T08:40:00.000Z', note: 'Buxgalteriya hujjati keldi',
        change: { kind: 'incomes', op: 'create', targetId: 'inc-req-sport', data: { sourceId: 'src-ijara', amount: 4000000, date: '2026-12-15', note: 'Sport zali ijarasi (dekabr)' } } }
    ] }];
  }

  var FC = {
    KIND_LABEL: KIND_LABEL, OP_LABEL: OP_LABEL,
    validateTransfer: validateTransfer, applyChange: applyChange, validateChange: validateChange, describeChange: describeChange, changeImpact: changeImpact, flattenRequests: flattenRequests, demoRequests: demoRequests,
    MONTHS: MONTHS, BUDGET_TYPES: BUDGET_TYPES, EXPENSE_CATEGORIES: EXPENSE_CATEGORIES, SOURCE_TYPES: SOURCE_TYPES, STATUSES: STATUSES,
    LEVEL_LABEL: LEVEL_LABEL, LEVEL_ORDER: LEVEL_ORDER,
    num: num, sum: sum, pct: pct, fmt: fmt, fmtShort: fmtShort, fmtPct: fmtPct, monthKey: monthKey, monthLabel: monthLabel, monthLabelFull: monthLabelFull,
    addMonths: addMonths, todayStr: todayStr, isDate: isDate, emptyState: emptyState,
    sourceIncome: sourceIncome, sourceAllocated: sourceAllocated, availableForSource: availableForSource, budgetSpent: budgetSpent,
    compute: compute, monthlySeries: monthlySeries,
    validateSource: validateSource, validateIncome: validateIncome, validateBudget: validateBudget, validateExpense: validateExpense, hasErrors: hasErrors,
    canDeleteIncome: canDeleteIncome, canDeleteSource: canDeleteSource, canDeleteBudget: canDeleteBudget,
    forecast: forecast, detectRisks: detectRisks, analyze: analyze, simulate: simulate, filterByDate: filterByDate, reportTables: reportTables, demoData: demoData, clone: clone
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = FC;
  root.FC = FC;
})(typeof window !== 'undefined' ? window : globalThis);
