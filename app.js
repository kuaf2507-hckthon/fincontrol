/* FINCONTROL — ilova mantiqi: ma'lumotlar qatlami, rollar, sahifalar, formalar, eksport.
   Hisob-kitoblar engine.js da (window.FC). */
(function(){
'use strict';
const FCx = window.FC;
const $ = (s, r=document) => r.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ico = (id, cls='') => `<svg class="ico ${cls}"><use href="#i-${id}"/></svg>`;
const fmt = FCx.fmt, fmtS = FCx.fmtShort, fmtP = FCx.fmtPct;
const fmtU = n => esc(fmt(n).replace(/ so‘m$/, '')) + '<small>so‘m</small>';
const COLORS = ['#D4AF37','#2FA36B','#F5D76E','#79B8A6','#C9874A','#4E9C7A','#E6C46A','#8DA896'];
const COLS = ['sources','incomes','budgets','expenses'];

/* ================= STATE & DATA LAYER ================= */
const EXTRA = ['requests','decisions','audit'];
let state = Object.assign(FCx.emptyState(), {requests:[], decisions:[], audit:[]});
let mode = 'connecting';          // connecting | slow | online | local | error
let pending = 0, canWrite = true, db = null, unsubs = [], received = {}, lastError = null, localReason = '';
let dlP = null, sampleP = null, userNS = null;
/* Rollar: leader = rahbariyat (artifact egasi yoki Editor) — to'g'ridan-to'g'ri o'zgartiradi va so'rovlarni tasdiqlaydi.
   staff = xodim — har bir o'zgarish so'rov sifatida yuboriladi va rahbar tasdiqlagach kuchga kiradi. viewer = faqat ko'rish. */
let role = 'unknown', uid = null, previewStaff = false;
const isLeader = () => role === 'leader' && !previewStaff;
const isStaff = () => role === 'staff' || (role === 'leader' && previewStaff);
const names = {};
function personName(id){ if (!id) return 'Noma’lum'; if (id === 'demo-xodim') return 'Demo xodim'; if (id === 'demo-rahbar') return 'Demo rahbar'; if (id === uid) return 'Siz'; return names[id] || 'Xodim'; }
async function resolveNames(ids){
  if (!userNS) return; const need = [...new Set(ids)].filter(i => i && !i.startsWith('demo-') && !(i in names)); if (!need.length) return;
  try { const ps = await userNS.profiles(need); let changed = false; need.forEach(i => { names[i] = (ps[i] && ps[i].name) || 'Xodim'; changed = true; }); if (changed) scheduleRender(); } catch(e){}
}
function applyRole(){
  document.body.classList.toggle('is-leader', isLeader());
  document.body.classList.toggle('readonly', role === 'viewer' || role === 'unknown' || !canWrite);
  const chip = $('#role-chip'); chip.hidden = role === 'unknown'; if (role === 'unknown') return;
  if (role === 'viewer'){ chip.className = 'role-chip viewer'; chip.innerHTML = ico('lock','sm') + '<span class="rl">Kuzatuvchi</span>'; chip.title = 'Faqat ko‘rish huquqi'; }
  else if (isLeader()){ chip.className = 'role-chip'; chip.innerHTML = ico('shield','sm') + '<span class="rl">Rahbariyat</span>'; chip.title = mode === 'local' ? 'Demo: xodim rejimiga o‘tish uchun bosing' : 'Xodim ko‘rinishini sinash uchun bosing'; }
  else { chip.className = 'role-chip staff'; chip.innerHTML = ico('uni','sm') + '<span class="rl">' + (previewStaff ? 'Xodim (sinov)' : 'Xodim') + '</span>'; chip.title = previewStaff || mode === 'local' ? 'Rahbariyat rejimiga qaytish uchun bosing' : 'Xodim: o‘zgarishlar rahbariyat tasdig‘idan keyin kuchga kiradi'; }
}

function setSync(){
  const el = $('#sync'); let s = mode, label;
  if ((mode === 'online' || mode === 'local') && pending > 0) s = 'saving';
  else if (mode === 'local' && localErr) s = 'error';
  label = {connecting:'Ulanmoqda…', slow:'Ulanish kutilmoqda', online:'Bulut bilan sinxron', saving:'Saqlanmoqda…', error: mode === 'local' ? 'Faylga saqlanmadi' : 'Sinxron xatosi', local: localKind === 'file' ? 'Saqlandi · lokal fayl' : 'Saqlandi · brauzer'}[s];
  el.dataset.s = s; el.querySelector('.sync-label').textContent = label; el.title = label + (s==='error' ? ' — qayta ulanish uchun bosing' : '');
  $('#side-sync').textContent = {connecting:'Bazaga ulanmoqda…', slow:'Baza hali javob bermadi. Internetni tekshiring.', online: canWrite ? 'Ulandi. O‘zgarishlar barcha qurilmalarda ko‘rinadi.' : 'Ulandi. Sizda faqat ko‘rish huquqi bor.', saving:'O‘zgarishlar saqlanmoqda…', error: mode === 'local' ? 'Lokal server javob bermadi. Nusxa brauzerda saqlandi.' : 'Ulanishda xato. Qayta urinib ko‘ring.', local: localKind === 'file' ? 'Lokal rejim: data\\fincontrol-data.json faylida. Internet shart emas.' : 'Lokal rejim: shu brauzer xotirasida.'}[s];
}

function renderBanner(){
  const b = $('#banner'); let h = '';
  if (mode === 'local' && localKind === 'browser') h = /github\.io$/.test(location.hostname)
    ? `<div class="banner">${ico('info')}<div class="grow"><b>Onlayn demo.</b> Kiritgan ma'lumotlaringiz faqat shu brauzerda saqlanadi va boshqalarga ko‘rinmaydi. Rahbar ↔ xodim ko‘rinishini yuqoridagi belgi orqali almashtiring. Boshlang‘ich holatga qaytish: Sozlamalar → «Demo holatga qaytarish».</div></div>`
    : `<div class="banner">${ico('info')}<div class="grow"><b>Lokal rejim (brauzer xotirasi).</b> Ma'lumotlar faqat shu brauzerda saqlanadi. Faylga saqlash uchun ilovani <b>FINCONTROL.bat</b> orqali oching.</div></div>`;
  else if (mode === 'slow') h = `<div class="banner">${ico('cloud')}<div class="grow"><b>Bulutli baza hali javob bermadi.</b> Internet aloqasini tekshiring. Ma'lumotlar kelishi bilan sahifa o‘zi yangilanadi.</div><button class="btn btn-ghost btn-sm" data-act="go-local">Demo bilan ko‘rish</button></div>`;
  else if (mode === 'error') h = `<div class="banner err">${ico('alert')}<div class="grow"><b>Sinxronlashda xato.</b> ${esc(errText(lastError))}</div><button class="btn btn-ghost btn-sm" data-act="reconnect">${ico('refresh','sm')}Qayta ulanish</button></div>`;
  else if (role === 'viewer' || (mode === 'online' && !canWrite)) h = `<div class="banner">${ico('lock')}<div class="grow"><b>Faqat ko‘rish rejimi.</b> Sizda ma'lumot kiritish huquqi yo‘q. Huquq olish uchun rahbariyatga murojaat qiling.</div></div>`;
  if (isStaff() && mode !== 'error') h += `<div class="banner" style="margin-top:${h ? '10px' : '0'}">${ico('shield')}<div class="grow"><b>Xodim rejimi.</b> Kiritgan, tahrirlagan yoki o‘chirgan har bir yozuvingiz rahbariyatga so‘rov sifatida yuboriladi va faqat tasdiqlangandan keyin hisob-kitoblarga kiradi.${previewStaff ? ' <b>Siz rahbarsiz — bu sinov ko‘rinishi.</b>' : ''}</div><a class="btn btn-ghost btn-sm" href="#sorovlar">So‘rovlarim</a></div>`;
  b.innerHTML = h;
}
function errText(e){
  if (!e) return 'Noma’lum xato.';
  const m = {invalid_argument:'Ma’lumot formati noto‘g‘ri yoki yozish huquqi yo‘q.', resource_exhausted:'So‘rovlar juda ko‘p. Bir oz kutib, qayta urinib ko‘ring.', quota_exceeded:'Baza hajmi to‘ldi. Eski yozuvlarni o‘chiring.', unavailable:'Server vaqtincha javob bermayapti.', revoked:'Bazaga kirish huquqi bekor qilindi.', not_granted:'Bu ko‘rinishda bazaga ruxsat berilmagan.'};
  return m[e.code] || e.message || 'Noma’lum xato.';
}

async function initData(){
  setSync(); renderBanner();
  const hasClaude = !!(window.claude && typeof window.claude.use === 'function');
  if (!hasClaude){ return startLocal('Sahifa Claude artifact muhitidan tashqarida ochilgan'); }
  dlP = window.claude.use('downloads').catch(()=>null);
  sampleP = window.claude.use('sample').catch(()=>null);
  const slowT = setTimeout(()=>{ if (mode === 'connecting'){ mode = 'slow'; setSync(); renderBanner(); } }, 10000);
  try { db = await window.claude.use('db'); } catch(e){ db = null; }
  clearTimeout(slowT);
  if (mode === 'local') return;
  if (!db) return startLocal('Bulutli baza bu ko‘rinishda mavjud emas (tizimga kirmagan yoki ruxsat yo‘q)');
  try {
    userNS = await window.claude.use('user');
    if (userNS){ uid = await userNS.id(); role = (await userNS.canEdit()) ? 'leader' : (uid ? 'staff' : 'viewer'); }
    else role = 'viewer';
  } catch(e){ role = 'viewer'; }
  applyRole(); renderBanner();
  subscribe();
  if (!location.hash && isLeader()) location.hash = 'rahbar'; else route();
}
function subscribe(){
  unsubs.forEach(u => { try{u()}catch(e){} }); unsubs = []; received = {};
  mode = 'connecting'; setSync(); renderBanner();
  const t = setTimeout(()=>{ if (mode === 'connecting'){ mode='slow'; setSync(); renderBanner(); } }, 10000);
  const onErr = e => { clearTimeout(t); lastError = e; mode = 'error'; setSync(); renderBanner(); };
  COLS.forEach(col => {
    unsubs.push(db.collection(col).onSnapshot(snap => {
      state[col] = snap.docs.map(d => Object.assign({}, d.data(), {id: d.id}));
      if (!snap.metadata.fromCache) received[col] = true;
      if (COLS.every(c => received[c]) && received.settings && (mode === 'connecting' || mode === 'slow')){ clearTimeout(t); mode = 'online'; setSync(); renderBanner(); }
      scheduleRender();
    }, onErr));
  });
  unsubs.push(db.doc('settings/main').onSnapshot(snap => {
    state.settings = snap.exists ? Object.assign({}, snap.data()) : {};
    if (!snap.metadata.fromCache) received.settings = true;
    if (COLS.every(c => received[c]) && received.settings && (mode === 'connecting' || mode === 'slow')){ clearTimeout(t); mode = 'online'; setSync(); renderBanner(); }
    applySettings(); scheduleRender();
  }, onErr));
  EXTRA.forEach(col => {
    unsubs.push(db.collection(col).onSnapshot(snap => {
      state[col] = snap.docs.map(d => Object.assign({}, d.data(), {id: d.id}));
      if (col === 'requests') resolveNames(state.requests.map(r => r.id));
      if (col === 'audit') resolveNames(state.audit.map(a => a.by));
      scheduleRender();
    }, e => { if (e && e.code !== 'invalid_argument'){ lastError = e; mode = 'error'; setSync(); renderBanner(); } }));
  });
}
/* ---------- Lokal rejim (taqdimot / internetsiz) ----------
   FINCONTROL.bat orqali ochilsa: ma'lumotlar data\fincontrol-data.json faylida (serve.ps1 /api/state).
   index.html to'g'ridan-to'g'ri ochilsa: brauzer xotirasida (localStorage). */
const LS_KEY = 'fincontrol:local:v1';
const LOCAL_KEYS = ['sources','incomes','budgets','expenses','requests','decisions','audit'];
let localKind = '', localErr = null, saveT = null;
const demoState = () => Object.assign(FCx.demoData(), {requests: FCx.demoRequests(), decisions: [], audit: []});
function normalizeLocal(o){ const s = demoState(); LOCAL_KEYS.forEach(k => { s[k] = Array.isArray(o[k]) ? o[k] : []; }); s.settings = o.settings && typeof o.settings === 'object' ? o.settings : {}; return s; }
function localSnapshot(){ const o = {app:'FINCONTROL', version:1, savedAt:new Date().toISOString(), settings: state.settings || {}}; LOCAL_KEYS.forEach(k => o[k] = state[k] || []); return JSON.stringify(o, null, 1); }
function saveLocal(){ clearTimeout(saveT); pending = 1; setSync(); saveT = setTimeout(flushLocal, 250); }
async function flushLocal(){
  const snap = localSnapshot();
  try { localStorage.setItem(LS_KEY, snap); } catch(e){}
  if (localKind === 'file'){
    try { const r = await fetch('api/state', {method:'PUT', headers:{'Content-Type':'application/json'}, body: snap}); if (!r.ok) throw new Error('HTTP ' + r.status); localErr = null; }
    catch(e){ localErr = e; toast('Faylga saqlanmadi: lokal server to‘xtagan. FINCONTROL.bat ni qayta ishga tushiring. Nusxa brauzerda saqlandi.', 'err', {label:'Qayta urinish', fn: flushLocal}); }
  }
  pending = 0; setSync(); renderBanner();
}
async function startLocal(reason){
  unsubs.forEach(u => { try{u()}catch(e){} }); unsubs = [];
  localReason = reason; mode = 'local'; canWrite = true; localKind = ''; localErr = null;
  let loaded = null;
  // GitHub Pages statik xosting: lokal server (/api/state) u yerda yo'q, shuning uchun so'ralmaydi.
  if (/^https?:$/.test(location.protocol) && !window.claude && !/github\.io$/.test(location.hostname)){
    try { const r = await fetch('api/state', {cache:'no-store'}); const ct = r.headers.get('content-type') || '';
      if (ct.includes('json')){ const j = await r.json(); localKind = 'file'; if (r.ok && j && Array.isArray(j.sources)) loaded = j; } } catch(e){}
  }
  if (!localKind){ localKind = 'browser'; try { const j = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); if (j && Array.isArray(j.sources)) loaded = j; } catch(e){} }
  state = loaded ? normalizeLocal(loaded) : demoState();
  if (!loaded) saveLocal();
  role = 'leader'; previewStaff = false; uid = 'demo-rahbar'; applyRole();
  setSync(); renderBanner(); applySettings();
  if (!location.hash) location.hash = 'rahbar'; else route();
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function withRetry(fn){
  try { return await fn(); }
  catch(e){ if (e && e.code === 'unavailable'){ await sleep(400 + Math.random()*600); return await fn(); } throw e; }
}
function strip(o){ const c = Object.assign({}, o); delete c.id; Object.keys(c).forEach(k => c[k] === undefined && delete c[k]); return c; }
async function put(col, id, data){
  if (mode === 'local'){
    const arr = state[col]; const i = arr.findIndex(x => x.id === id); const doc = Object.assign({}, data, {id});
    if (i >= 0) arr[i] = doc; else arr.push(doc); saveLocal(); scheduleRender(); return;
  }
  if (!db) throw {code:'unavailable', message:'Baza ulanmagan.'};
  pending++; setSync();
  try { await withRetry(() => db.collection(col).doc(id).set(strip(data))); }
  finally { pending--; setSync(); }
}
async function remove(col, id){
  if (mode === 'local'){ state[col] = state[col].filter(x => x.id !== id); saveLocal(); scheduleRender(); return; }
  pending++; setSync();
  try { await withRetry(() => db.collection(col).doc(id).delete()); }
  finally { pending--; setSync(); }
}
async function putSettings(data){
  if (mode === 'local'){ state.settings = Object.assign({}, data); saveLocal(); applySettings(); scheduleRender(); return; }
  pending++; setSync();
  try { await withRetry(() => db.doc('settings/main').set(data)); } finally { pending--; setSync(); }
}
/* ---------- Tasdiqlash oqimi ---------- */
async function addAudit(entry){
  const id = newId('aud');
  try { await put('audit', id, Object.assign({at: new Date().toISOString(), by: uid}, entry)); } catch(e){ /* jurnal yozilmasa asosiy amal bekor qilinmaydi */ }
}
async function applyRemote(ch){
  if (ch.kind === 'transfer'){
    const f = state.budgets.find(b => b.id === ch.data.from), t = state.budgets.find(b => b.id === ch.data.to);
    const now = new Date().toISOString();
    await put('budgets', f.id, Object.assign({}, f, {amount: f.amount - ch.data.amount, updatedAt: now}));
    await put('budgets', t.id, Object.assign({}, t, {amount: t.amount + ch.data.amount, updatedAt: now}));
    return;
  }
  if (ch.op === 'delete') return remove(ch.kind, ch.targetId);
  let data = Object.assign({}, ch.data);
  if (ch.kind === 'expenses'){ const v = FCx.validateExpense(state, Object.assign({}, data, {allowOver:true}), state.expenses.some(e => e.id === ch.targetId) ? ch.targetId : undefined); data.overLimit = v.overLimit; data.excess = v.overLimit ? v.excess : 0; if (v.overLimit && !data.reason) data.reason = 'Rahbariyat ruxsati bilan'; delete data.allowOver; }
  return put(ch.kind, ch.targetId, data);
}
async function appendRequest(item){
  if (mode === 'local'){ let d = state.requests.find(r => r.id === uid); if (!d){ d = {id: uid, items: []}; state.requests.push(d); } if (!d.items.some(x => x.id === item.id)) d.items.push(item); saveLocal(); scheduleRender(); return; }
  if (!db || !uid) throw {code:'not_granted', message:'Foydalanuvchi aniqlanmadi.'};
  pending++; setSync();
  try {
    const ref = db.doc('requests/' + uid);
    const snap = await withRetry(() => ref.get());
    const items = snap.exists ? (snap.data().items || []).slice() : [];
    if (!items.some(x => x.id === item.id)) items.push(item);
    await withRetry(() => ref.set({items: items.slice(-300)}));
  } catch(e){ if (e && e.code === 'invalid_argument'){ role = 'viewer'; applyRole(); renderBanner(); } throw e; }
  finally { pending--; setSync(); }
}
/* Har bir o'zgarish shu yerdan o'tadi: rahbar — darhol qo'llanadi va jurnalga yoziladi; xodim — so'rov bo'lib ketadi. */
async function submitChange(ch, msg){
  if (role === 'viewer') throw {code:'not_granted', message:'Sizda o‘zgartirish huquqi yo‘q.'};
  if (isLeader()){
    const errs = FCx.validateChange(state, ch, {leader:true}); if (FCx.hasErrors(errs)) throw {code:'invalid', message: Object.values(errs)[0]};
    const summary = FCx.describeChange(state, ch);
    await applyRemote(ch);
    await addAudit({kind: ch.kind, op: ch.op, action: 'direct', summary});
    toast(msg || 'Saqlandi'); return 'applied';
  }
  const errs = FCx.validateChange(state, ch, {leader:false}); if (FCx.hasErrors(errs)) throw {code:'invalid', message: Object.values(errs)[0]};
  await appendRequest({id: newId('req'), at: new Date().toISOString(), change: ch, note: (ch.data && ch.data.requestNote) || ''});
  toast('So‘rov rahbariyatga yuborildi. Tasdiqlangach kuchga kiradi.'); return 'requested';
}
async function decide(req, status, note){
  if (!isLeader()) throw {code:'not_granted', message:'Faqat rahbariyat qaror qabul qiladi.'};
  const summary = FCx.describeChange(state, req.change);
  if (status === 'approved'){
    const errs = FCx.validateChange(state, req.change, {leader:true});
    if (FCx.hasErrors(errs)) throw {code:'invalid', message: Object.values(errs)[0]};
    await applyRemote(req.change);
  }
  await put('decisions', req.id, {status, note: note || '', by: uid, at: new Date().toISOString(), requester: req.requester, kind: req.change.kind, op: req.change.op, summary});
  await addAudit({kind: req.change.kind, op: req.change.op, action: status, requester: req.requester, requestId: req.id, summary, note: note || ''});
}
const allRequests = () => FCx.flattenRequests(state.requests, state.decisions);
const pendingRequests = () => allRequests().filter(r => r.status === 'pending');
const myRequests = () => allRequests().filter(r => r.requester === uid);

const newId = p => p + '-' +(crypto.randomUUID ? crypto.randomUUID().slice(0, 13) : Date.now().toString(36) + Math.random().toString(36).slice(2, 8));

function applySettings(){
  const s = state.settings || {};
  $('#page-org').textContent = (s.orgName || 'Universitet') + (s.year ? ' · ' + s.year : '');
  $('#side-org').textContent = s.orgName || 'Universitet moliyasi';
}

/* ================= UI HELPERS ================= */
function toast(msg, type='ok', action){
  const el = document.createElement('div'); el.className = 'toast' + (type === 'err' ? ' err' : '');
  el.innerHTML = `${ico(type === 'err' ? 'alert' : 'check')}<div class="grow"></div>`;
  el.querySelector('.grow').textContent = msg;
  if (action){ const b = document.createElement('button'); b.className = 'btn btn-ghost btn-sm'; b.textContent = action.label; b.onclick = () => { el.remove(); action.fn(); }; el.appendChild(b); }
  $('#toasts').appendChild(el); setTimeout(() => el.remove(), action ? 9000 : 4200);
}
function failToast(e, retry){ toast('Saqlanmadi: ' + errText(e), 'err', retry ? {label:'Qayta urinish', fn: retry} : null); }

let modalClose = null;
function openModal({title, body, foot, size='', onMount}){
  closeModal();
  const root = $('#modal-root');
  root.innerHTML = `<div class="overlay" data-overlay><div class="modal ${size}" role="dialog" aria-modal="true" aria-labelledby="m-title"><div class="modal-h"><h2 id="m-title">${esc(title)}</h2><button class="icon-btn" data-close aria-label="Yopish">${ico('x')}</button></div><div class="modal-b">${body}</div>${foot ? `<div class="modal-f">${foot}</div>` : ''}</div></div>`;
  const ov = root.firstElementChild; const prev = document.activeElement;
  ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-close]')) closeModal(); });
  const onKey = e => { if (e.key === 'Escape') closeModal(); };
  document.addEventListener('keydown', onKey);
  modalClose = () => { document.removeEventListener('keydown', onKey); root.innerHTML = ''; modalClose = null; if (prev && prev.focus) prev.focus(); if (renderPending){ renderPending=false; scheduleRender(); } };
  if (onMount) onMount(ov);
  const f = ov.querySelector('input:not([type=hidden]):not([type=checkbox]):not([type=radio]),select,textarea'); if (f) setTimeout(() => f.focus(), 30);
  return ov;
}
function closeModal(){ if (modalClose) modalClose(); }
function confirmBox(title, text, okLabel, onOk, danger=true){
  openModal({title, size:'sm', body:`<p class="muted">${esc(text)}</p>`, foot:`<button class="btn btn-ghost" data-close>Bekor qilish</button><button class="btn ${danger?'btn-danger':'btn-primary'}" id="cf-ok">${esc(okLabel)}</button>`,
    onMount: ov => { const b = ov.querySelector('#cf-ok'); b.onclick = async () => { b.disabled = true; try { await onOk(); closeModal(); } catch(e){ b.disabled = false; failToast(e); } }; } });
}
function infoBox(title, text){ openModal({title, size:'sm', body:`<div class="info-box bad">${esc(text)}</div>`, foot:`<button class="btn btn-primary" data-close>Tushunarli</button>`}); }

const parseMoney = v => Number(String(v || '').replace(/[^\d]/g, '')) || 0;
const moneyStr = n => n ? String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : '';
function bindMoney(root){ root.querySelectorAll('[data-money]').forEach(inp => inp.addEventListener('input', () => {
  const pos = inp.value.length - inp.selectionStart; inp.value = moneyStr(parseMoney(inp.value)); const p = Math.max(0, inp.value.length - pos); try{ inp.setSelectionRange(p, p); }catch(e){}
})); }
function field(id, label, control, hint=''){ return `<div class="field"><label for="${id}">${label}</label>${control}<div class="err-msg" id="${id}-err" hidden></div>${hint ? `<div class="hint">${hint}</div>` : ''}</div>`; }
const opt = (v, l, sel, dis) => `<option value="${esc(v)}"${sel ? ' selected' : ''}${dis ? ' disabled' : ''}>${esc(l)}</option>`;
function showErrors(root, errors, map){
  root.querySelectorAll('.err-msg').forEach(e => { e.hidden = true; e.textContent = ''; });
  root.querySelectorAll('[aria-invalid]').forEach(e => e.removeAttribute('aria-invalid'));
  let first = null;
  Object.keys(errors).forEach(k => { const id = (map && map[k]) || ('f-' + k); const m = root.querySelector('#' + id + '-err'); const inp = root.querySelector('#' + id);
    if (m){ m.textContent = errors[k]; m.hidden = false; } if (inp){ inp.setAttribute('aria-invalid', 'true'); if (!first) first = inp; } });
  if (first) first.focus();
}
const statusBadge = s => `<span class="badge ${s==='approved'?'b-ok':s==='review'?'b-warn':'b-muted'}"><span class="dot"></span>${esc(FCx.STATUSES[s||'draft'])}</span>`;
const levelBadge = l => `<span class="badge ${l==='critical'?'b-danger':l==='high'?'b-danger':l==='medium'?'b-warn':'b-muted'}">${esc(FCx.LEVEL_LABEL[l])}</span>`;
const progress = (p, level, mark) => `<div class="progress ${level==='over'?'over':level==='near'?'near':''}" role="progressbar" aria-valuenow="${Math.round(p)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.min(100, Math.max(0, p))}%"></i>${mark ? `<span class="mark" style="left:${mark}%"></span>` : ''}</div>`;
const srcColor = (s, i) => (s && s.color) || COLORS[i % COLORS.length];
const byDateDesc = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
const nameOf = (col, id) => { const x = state[col].find(y => y.id === id); return x ? x.name : '—'; };
function emptyBox(icon, title, text, btn){ return `<div class="empty"><div class="em-ico">${ico(icon,'lg')}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${btn || ''}</div>`; }

/* ================= CHARTS ================= */
let charts = [];
function destroyCharts(){ charts.forEach(c => { try{c.destroy()}catch(e){} }); charts = []; }
function chartOk(el){ if (window.Chart) return true; if (el) el.parentElement.innerHTML = '<div class="empty"><p>Grafik kutubxonasi yuklanmadi. Internet aloqasini tekshirib, sahifani yangilang.</p></div>'; return false; }
if (window.Chart){
  Chart.defaults.color = '#A5B3A8'; Chart.defaults.font.family = 'Inter, system-ui, sans-serif'; Chart.defaults.font.size = 12;
  Chart.defaults.borderColor = 'rgba(165,179,168,.10)';
  Chart.defaults.plugins.legend.labels.boxWidth = 10; Chart.defaults.plugins.legend.labels.boxHeight = 10; Chart.defaults.plugins.legend.labels.useBorderRadius = true; Chart.defaults.plugins.legend.labels.borderRadius = 3;
  Chart.defaults.plugins.tooltip.backgroundColor = '#14251A'; Chart.defaults.plugins.tooltip.borderColor = 'rgba(212,175,55,.35)'; Chart.defaults.plugins.tooltip.borderWidth = 1; Chart.defaults.plugins.tooltip.padding = 10;
  Chart.defaults.plugins.tooltip.titleColor = '#F5F5F0'; Chart.defaults.plugins.tooltip.bodyColor = '#E3E8E0';
  Chart.defaults.plugins.tooltip.callbacks.label = ctx => ' ' + (ctx.dataset.label ? ctx.dataset.label + ': ' : (ctx.label ? ctx.label + ': ' : '')) + fmt(ctx.parsed && typeof ctx.parsed === 'object' ? (ctx.chart.options.indexAxis === 'y' ? ctx.parsed.x : ctx.parsed.y) : ctx.parsed);
  Chart.defaults.maintainAspectRatio = false;
  Chart.defaults.animation.duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 700;
}
const moneyTicks = { callback: v => fmtS(v) };
function mkChart(id, cfg){ const el = document.getElementById(id); if (!el || !chartOk(el)) return; charts.push(new Chart(el, cfg)); }
function gradient(ctx, area, c1, c2){ const g = ctx.createLinearGradient(0, area.top, 0, area.bottom); g.addColorStop(0, c1); g.addColorStop(1, c2); return g; }

/* ================= ROUTER & RENDER ================= */
const ALL_VIEWS = [
  {id:'rahbar', label:'Rahbar paneli', short:'Rahbar', icon:'shield', group:'Rahbariyat', only:'leader'},
  {id:'sorovlar', label:'Mening so‘rovlarim', short:'So‘rovlar', icon:'history', group:'Xodim', only:'staff'},
  {id:'dashboard', label:'Boshqaruv paneli', short:'Bosh', icon:'dash', group:'Asosiy'},
  {id:'daromadlar', label:'Daromadlar', short:'Daromad', icon:'in', group:'Asosiy'},
  {id:'budjetlar', label:'Budjetlar', short:'Budjet', icon:'wallet', group:'Asosiy'},
  {id:'xarajatlar', label:'Xarajatlar', short:'Xarajat', icon:'out', group:'Asosiy'},
  {id:'xavflar', label:'Xavflar va nazorat', short:'Xavflar', icon:'alert', group:'Tahlil'},
  {id:'tahlil', label:'Moliyaviy tahlil', short:'Tahlil', icon:'spark', group:'Tahlil'},
  {id:'simulyatsiya', label:'What-if simulyatsiya', short:'Simulyatsiya', icon:'flask', group:'Tahlil'},
  {id:'hisobotlar', label:'Hisobotlar', short:'Hisobot', icon:'file', group:'Tahlil'}
];
let VIEWS = ALL_VIEWS;
const visibleViews = () => ALL_VIEWS.filter(v => !v.only || (v.only === 'leader' ? isLeader() : isStaff()));
let current = 'dashboard';
function route(){ VIEWS = visibleViews(); const h = (location.hash || '').slice(1); current = VIEWS.some(v => v.id === h) ? h : (isLeader() && mode !== 'connecting' ? 'rahbar' : 'dashboard'); render(); const v = $('#view'); if (v) v.focus({preventScroll:true}); window.scrollTo(0, 0); }
function renderNav(){
  VIEWS = visibleViews();
  const risks = FCx.detectRisks(state).filter(r => r.level === 'critical' || r.level === 'high').length;
  const pend = isLeader() ? pendingRequests().length : myRequests().filter(r => r.status === 'pending').length;
  const badgeFor = id => id === 'xavflar' && risks ? `<span class="badge b-danger">${risks}</span>` : (id === 'rahbar' || id === 'sorovlar') && pend ? `<span class="badge">${pend}</span>` : '';
  let h = '', g = '';
  VIEWS.forEach(v => { if (v.group !== g){ g = v.group; h += `<div class="nav-label">${g}</div>`; }
    h += `<a href="#${v.id}" class="${v.id === current ? 'active' : ''}" ${v.id === current ? 'aria-current="page"' : ''}>${ico(v.icon)}<span>${v.label}</span>${badgeFor(v.id)}</a>`; });
  $('#side-nav').innerHTML = h;
  const main = VIEWS.slice(0, 4);
  const moreActive = !main.some(v => v.id === current);
  $('#bottom-nav').innerHTML = main.map(v => `<a href="#${v.id}" class="bn-item ${v.id === current ? 'active' : ''}">${ico(v.icon)}<span>${v.short}</span></a>`).join('') +
    `<button class="bn-item ${moreActive ? 'active' : ''}" data-act="more" aria-label="Boshqa bo‘limlar">${ico('more')}<span>Yana</span></button>`;
}
let renderPending = false;
function scheduleRender(){
  const a = document.activeElement;
  if ($('#modal-root').firstElementChild || (a && $('#view').contains(a) && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName))){ renderPending = true; return; }
  if (scheduleRender.raf) return;
  scheduleRender.raf = requestAnimationFrame(() => { scheduleRender.raf = 0; render(); });
}
document.addEventListener('focusout', e => { if (renderPending && $('#view').contains(e.target)) setTimeout(() => { if (renderPending && !$('#modal-root').firstElementChild){ renderPending = false; scheduleRender(); } }, 120); });

function render(){
  VIEWS = visibleViews();
  if (!VIEWS.some(x => x.id === current)) current = 'dashboard';
  const v = VIEWS.find(x => x.id === current);
  $('#page-title').textContent = v.label; document.title = 'FINCONTROL';
  renderNav(); destroyCharts();
  const V = Views[current];
  $('#view').innerHTML = V.html();
  if (V.mount) V.mount();
}

/* ================= VIEWS ================= */
const Views = {};
const F = { inc:{q:'', src:'', from:'', to:''}, exp:{q:'', bud:'', cat:'', from:'', to:''}, bud:{status:'', q:''}, rep:{from:'', to:'', tab:'incomes'}, sim:{incomePct:-15, expensePct:20, newProject:50000000, newProjectSource:'', transferFrom:'', transferTo:'', transferAmount:0} };

function isEmptyData(){ return !state.sources.length && !state.incomes.length && !state.budgets.length && !state.expenses.length; }
function onboarding(){
  if (mode === 'connecting' || mode === 'slow') return `<div class="card">${emptyBox('cloud', 'Ma’lumotlar yuklanmoqda', 'Bulutli bazaga ulanilmoqda. Bu odatda bir necha soniya davom etadi.')}</div>`;
  return `<div class="card">${emptyBox('uni', 'Universitet moliyasini boshlang', '1) Daromad manbasini qo‘shing (masalan, kontrakt to‘lovlari). 2) Tushumlarni kiriting. 3) Budjet yarating va tasdiqlang. 4) Xarajatlarni budjetga bog‘lab kiriting.',
    canWrite ? `<div class="quick" style="justify-content:center"><button class="btn btn-primary" data-act="add-source">${ico('plus')}Daromad manbasi qo‘shish</button><button class="btn btn-ghost" data-act="load-demo">${ico('down')}Demo ma’lumotlarni yuklash</button></div>` : '')}</div>`;
}

/* ----- Dashboard ----- */
Views.dashboard = {
  html(){
    if (isEmptyData()) return onboarding();
    const c = FCx.compute(state), an = FCx.analyze(state), risks = an.risks;
    const score = an.score, circ = 2 * Math.PI * 52;
    const scoreColor = score >= 75 ? '#43C17F' : score >= 50 ? '#F5D76E' : '#EF6B5E';
    const recent = [...state.incomes.map(i => ({t:'in', d:i.date, a:i.amount, n:nameOf('sources', i.sourceId), s:i.note})), ...state.expenses.map(e => ({t:'out', d:e.date, a:e.amount, n:e.note, s:nameOf('budgets', e.budgetId) + ' · ' + e.category, over:e.overLimit}))]
      .sort((a, b) => a.d < b.d ? 1 : -1).slice(0, 7);
    const kpi = (icon, cls, label, v, s, extra='') => `<div class="card kpi ${extra}"><div class="k-top"><span class="k-ico ${cls}">${ico(icon,'sm')}</span>${label}</div><div class="v num" title="${esc(fmt(v))}">${typeof v === 'number' ? fmtU(v) : v}</div><div class="s">${s}</div></div>`;
    return `
    <section class="hero">
      <div class="hero-in">
        <div style="min-width:0">
          <div class="eyebrow">Kassa qoldig‘i · ${esc((state.settings||{}).year || 'joriy davr')}</div>
          <div class="big num" style="margin-top:8px">${fmt(c.cash)}</div>
          <div class="meta"><span>Daromad <b class="num">${fmtS(c.totalIncome)}</b></span><span>Xarajat <b class="num">${fmtS(c.totalExpense)}</b></span><span>Budjet ijrosi <b>${fmtP(c.execPct)}</b></span><span>Xavflar <b>${risks.length}</b></span></div>
          <div class="quick w">
            <button class="btn btn-primary" data-act="add-income">${ico('in')}Daromad kiritish</button>
            <button class="btn btn-ghost" data-act="add-expense">${ico('out')}Xarajat kiritish</button>
            <button class="btn btn-ghost" data-act="add-budget">${ico('wallet')}Budjet yaratish</button>
            <a class="btn btn-ghost" href="#hisobotlar">${ico('file')}Hisobot</a>
          </div>
        </div>
        <div class="hero-score">
          <div class="ring" title="Moliyaviy salomatlik balli">
            <svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" stroke="rgba(245,245,240,.08)" stroke-width="9" fill="none"/><circle cx="60" cy="60" r="52" stroke="${scoreColor}" stroke-width="9" fill="none" stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="${circ * (1 - score / 100)}" style="transition:stroke-dashoffset 1s"/></svg>
            <div class="rv"><div><b>${score}</b><span>BALL / 100</span></div></div>
          </div>
          <div class="muted" style="font-size:12.5px;max-width:150px;text-align:center;margin-top:6px">Moliyaviy salomatlik: xavflar soni va darajasidan hisoblanadi</div>
        </div>
      </div>
    </section>

    <section class="kpis" aria-label="Asosiy ko‘rsatkichlar">
      ${kpi('in','g','Jami daromad', c.totalIncome, c.counts.incomes + ' ta tushum, ' + c.counts.sources + ' ta manba')}
      ${kpi('out','r','Jami xarajat', c.totalExpense, c.counts.expenses + ' ta xarajat')}
      ${kpi('wallet','','Umumiy budjet', c.totalBudget, c.counts.budgets + ' ta budjet · daromadning ' + fmtP(c.allocPct))}
      ${kpi('trend','r','Sarflangan mablag‘', c.spent, 'Budjetlar hisobidan')}
      ${kpi('check','g','Qolgan mablag‘', c.remaining, 'Budjetlardagi qoldiq')}
      <div class="card kpi"><div class="k-top"><span class="k-ico">${ico('target','sm')}</span>Budjet ijrosi</div><div class="v">${fmtP(c.execPct)}</div>${progress(c.execPct, c.execPct > 100 ? 'over' : c.execPct >= 80 ? 'near' : 'ok')}</div>
      ${kpi('pie','','Taqsimlanmagan mablag‘', c.unallocated, 'Hali budjetga ajratilmagan', 'wide')}
    </section>

    <section class="grid g-main">
      <div class="card"><div class="card-h"><h2>Daromad va xarajatlar dinamikasi</h2><span class="sub">oylar kesimida</span></div><div class="chart-box"><canvas id="ch-dyn" aria-label="Oylik daromad va xarajat grafigi"></canvas></div></div>
      <div class="card"><div class="card-h"><h2>Daromad manbalari ulushi</h2></div><div class="chart-box sm"><canvas id="ch-src" aria-label="Daromad manbalari ulushi"></canvas></div>
        <div class="legend">${c.bySource.map((s, i) => `<div><span class="sw" style="background:${srcColor(state.sources.find(x=>x.id===s.id), i)}"></span><span class="grow">${esc(s.name)}</span><b class="num">${fmtP(s.share)}</b></div>`).join('')}</div></div>
    </section>

    <section class="grid g2">
      <div class="card"><div class="card-h"><h2>Budjetlar bo‘yicha taqsimot</h2><span class="sub">ajratilgan va sarflangan</span></div><div class="chart-box sm"><canvas id="ch-bud" aria-label="Budjetlar taqsimoti"></canvas></div></div>
      <div class="card"><div class="card-h"><h2>Vaqt bo‘yicha moliyaviy o‘zgarish</h2><span class="sub">yig‘ma qoldiq + 3 oylik prognoz</span></div><div class="chart-box sm"><canvas id="ch-bal" aria-label="Yig‘ma qoldiq va prognoz"></canvas></div></div>
    </section>

    <section class="grid g3">
      <div class="card"><div class="card-h"><h2>Budjet holati va ijrosi</h2><span class="spacer"></span><a class="btn btn-ghost btn-sm" href="#budjetlar">Barchasi</a></div>
        ${c.byBudget.length ? c.byBudget.slice(0, 5).map(b => `<div class="bud-row"><div class="top"><b style="font-weight:500">${esc(b.name)}</b><span class="num ${b.level==='over'?'out':''}" style="font-size:13px">${fmtP(b.pct)}</span></div>${progress(b.pct, b.level, b.warnPct)}<div class="kv" style="padding:0"><span>${statusBadge(b.status)}</span><span class="num">${fmtS(b.spent)} / ${fmtS(b.amount)}</span></div></div>`).join('') : emptyBox('wallet','Budjet yo‘q','Birinchi budjetni yarating.')}
      </div>
      <div class="card"><div class="card-h"><h2>Muhim ogohlantirishlar</h2><span class="spacer"></span><a class="btn btn-ghost btn-sm" href="#xavflar">Batafsil</a></div>
        <div class="list">${risks.length ? risks.slice(0, 4).map(r => `<div class="li"><span class="li-ico" style="background:${r.level==='critical'||r.level==='high'?'var(--danger-bg)':r.level==='medium'?'var(--warn-bg)':'rgba(121,184,166,.12)'};color:${r.level==='critical'||r.level==='high'?'var(--danger)':r.level==='medium'?'var(--warn)':'var(--info)'}">${ico('alert','sm')}</span><div class="li-body"><b>${esc(r.title)}</b><small>${esc(r.type)}</small></div>${levelBadge(r.level)}</div>`).join('') : emptyBox('check','Xavf aniqlanmadi','Barcha ko‘rsatkichlar me’yorda.')}</div>
      </div>
      <div class="card"><div class="card-h"><h2>Moliyaviy samaradorlik</h2></div>
        <div class="eff">
          <div><b>${fmtP(c.costRatio)}</b><span>Xarajat / daromad</span></div>
          <div><b>${fmtP(c.allocPct)}</b><span>Taqsimlash darajasi</span></div>
          <div><b>${fmtP(c.execPct)}</b><span>Budjet ijrosi</span></div>
          <div><b>${c.overLimitCount}</b><span>Limitdan oshgan xarajat</span></div>
        </div>
      </div>
    </section>

    <section class="card"><div class="card-h"><h2>Oxirgi operatsiyalar</h2><span class="spacer"></span><a class="btn btn-ghost btn-sm" href="#xarajatlar">Xarajatlar</a><a class="btn btn-ghost btn-sm" href="#daromadlar">Daromadlar</a></div>
      <div class="list">${recent.map(r => `<div class="li"><span class="li-ico" style="background:${r.t==='in'?'var(--ok-bg)':'var(--danger-bg)'};color:${r.t==='in'?'var(--ok)':'var(--danger)'}">${ico(r.t)}</span><div class="li-body"><b>${esc(r.n)}</b><small>${esc(r.d)} · ${esc(r.s || '')}</small></div>${r.over ? '<span class="badge b-danger">Limitdan oshgan</span>' : ''}<span class="amt num ${r.t}">${r.t==='in'?'+':'−'}${fmt(r.a)}</span></div>`).join('')}</div>
    </section>`;
  },
  mount(){
    if (isEmptyData()) return;
    const c = FCx.compute(state), fc = FCx.forecast(state, 3);
    mkChart('ch-dyn', {type:'bar', data:{labels:c.monthly.map(m => m.label), datasets:[
      {label:'Daromad', data:c.monthly.map(m => m.income), backgroundColor:'rgba(67,193,127,.75)', borderRadius:6, maxBarThickness:34},
      {label:'Xarajat', data:c.monthly.map(m => m.expense), backgroundColor:'rgba(239,107,94,.75)', borderRadius:6, maxBarThickness:34},
      {label:'Sof oqim', type:'line', data:c.monthly.map(m => m.net), borderColor:'#F5D76E', backgroundColor:'#F5D76E', tension:.35, pointRadius:4, pointHoverRadius:6, borderWidth:2}
    ]}, options:{scales:{y:{ticks:moneyTicks, grid:{color:'rgba(165,179,168,.08)'}}, x:{grid:{display:false}}}, plugins:{legend:{position:'bottom'}}}});
    mkChart('ch-src', {type:'doughnut', data:{labels:c.bySource.map(s => s.name), datasets:[{data:c.bySource.map(s => s.income), backgroundColor:c.bySource.map((s, i) => srcColor(state.sources.find(x => x.id === s.id), i)), borderColor:'#101812', borderWidth:3, hoverOffset:8}]}, options:{cutout:'68%', plugins:{legend:{display:false}}}});
    mkChart('ch-bud', {type:'bar', data:{labels:c.byBudget.map(b => b.name.length > 26 ? b.name.slice(0, 25) + '…' : b.name), datasets:[
      {label:'Ajratilgan', data:c.byBudget.map(b => b.amount), backgroundColor:'rgba(212,175,55,.35)', borderColor:'#D4AF37', borderWidth:1, borderRadius:6, maxBarThickness:26},
      {label:'Sarflangan', data:c.byBudget.map(b => b.spent), backgroundColor:c.byBudget.map(b => b.level==='over' ? '#EF6B5E' : b.level==='near' ? '#F5D76E' : '#43C17F'), borderRadius:6, maxBarThickness:26}
    ]}, options:{indexAxis:'y', scales:{x:{ticks:moneyTicks, grid:{color:'rgba(165,179,168,.08)'}}, y:{grid:{display:false}}}, plugins:{legend:{position:'bottom'}}}});
    const labels = c.monthly.map(m => m.label).concat(fc.points.map(p => p.label));
    const actual = c.monthly.map(m => m.balance).concat(fc.points.map(() => null));
    const fut = c.monthly.map((m, i) => i === c.monthly.length - 1 ? m.balance : null).concat(fc.points.map(p => p.balance));
    mkChart('ch-bal', {type:'line', data:{labels, datasets:[
      {label:'Haqiqiy qoldiq', data:actual, borderColor:'#D4AF37', borderWidth:2.5, fill:true, tension:.35, pointRadius:3, backgroundColor:ctx => { const {chart} = ctx; return chart.chartArea ? gradient(chart.ctx, chart.chartArea, 'rgba(212,175,55,.32)', 'rgba(212,175,55,0)') : 'transparent'; }},
      {label:'Prognoz', data:fut, borderColor:'#79B8A6', borderDash:[6,5], borderWidth:2, pointRadius:3, tension:.3, fill:false}
    ]}, options:{scales:{y:{ticks:moneyTicks, grid:{color:'rgba(165,179,168,.08)'}}, x:{grid:{display:false}}}, plugins:{legend:{position:'bottom'}}, spanGaps:false}});
  }
};

/* ----- Rahbar paneli ----- */
const KIND_ICON = {sources:'plus', incomes:'in', budgets:'wallet', expenses:'out', transfer:'refresh'};
function reqCard(r, leader){
  const ch = r.change || {};
  const errs = r.status === 'pending' ? FCx.validateChange(state, ch, {leader:true}) : {};
  const bad = FCx.hasErrors(errs);
  let impact = '';
  if (r.status === 'pending' && !bad){
    const im = FCx.changeImpact(state, ch); const b = im.before, a = im.after;
    const chip = (l, x, y) => x === y ? '' : `<div><span>${l}</span><b class="num">${fmtS(x)} → ${fmtS(y)}</b></div>`;
    impact = `<div class="impact">${chip('Jami daromad', b.totalIncome, a.totalIncome)}${chip('Jami xarajat', b.totalExpense, a.totalExpense)}${chip('Kassa', b.cash, a.cash)}${chip('Taqsimlanmagan', b.unallocated, a.unallocated)}${im.budgets.map(x => `<div><span>${esc(x.name || 'Budjet')}</span><b class="num ${x.afterLevel==='over'?'out':''}">${fmtP(x.beforePct)} → ${fmtP(x.afterPct)}</b></div>`).join('')}</div>`;
  }
  const d = ch.data || {};
  const over = ch.kind === 'expenses' && d.overLimit;
  const stBadge = r.status === 'approved' ? '<span class="badge b-ok">Tasdiqlangan</span>' : r.status === 'rejected' ? '<span class="badge b-danger">Rad etilgan</span>' : '<span class="badge b-warn">Kutilmoqda</span>';
  return `<div class="req ${bad ? 'has-err' : ''}">
    <div class="rq-h"><span class="li-ico" style="width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:var(--gold-bg);color:var(--gold)">${ico(KIND_ICON[ch.kind] || 'file','sm')}</span>
      <div class="grow"><div class="rq-t">${esc(FCx.OP_LABEL[ch.op] || '')} · ${esc(FCx.KIND_LABEL[ch.kind] || '')}</div><div>${esc(FCx.describeChange(state, ch))}</div>
      <div class="rq-m">${esc(personName(r.requester))} · ${esc((r.at || '').slice(0, 16).replace('T', ' '))}${r.note ? ' · ' + esc(r.note) : ''}</div></div>${stBadge}</div>
    ${over ? `<div class="info-box warn"><b>Limitdan ${esc(fmt(d.excess || 0))} ga oshadi</b><span>Xodim sababi: ${esc(d.reason || '—')}</span></div>` : ''}
    ${ch.kind === 'transfer' && d.reason ? `<div class="hint">Sabab: ${esc(d.reason)}</div>` : ''}
    ${impact}
    ${bad ? `<div class="info-box bad">Hozirgi holatda qo‘llab bo‘lmaydi: ${esc(Object.values(errs)[0])}</div>` : ''}
    ${r.decision ? `<div class="hint">Qaror: ${esc(personName(r.decision.by))}, ${esc((r.decision.at || '').slice(0, 16).replace('T', ' '))}${r.decision.note ? ' — ' + esc(r.decision.note) : ''}</div>` : ''}
    ${leader && r.status === 'pending' ? `<div class="acts"><button class="btn btn-primary btn-sm" data-act="req-approve" data-id="${esc(r.id)}" ${bad ? 'disabled' : ''}>${ico('check','sm')}Tasdiqlash</button><button class="btn btn-danger btn-sm" data-act="req-reject" data-id="${esc(r.id)}">${ico('x','sm')}Rad etish</button></div>` : ''}
  </div>`;
}
Views.rahbar = {
  html(){
    const c = FCx.compute(state), risks = FCx.detectRisks(state), pend = pendingRequests();
    const audit = state.audit.slice().sort((a, b) => a.at < b.at ? 1 : -1).slice(0, 15);
    const actLabel = {direct:'To‘g‘ridan-to‘g‘ri', approved:'Tasdiqladi', rejected:'Rad etdi', status:'Holatni o‘zgartirdi'};
    return `
    <section class="exec-hero">
      <div class="row">
        <div class="grow"><div class="eyebrow">Rahbariyat boshqaruv paneli</div><h2 style="font-size:clamp(20px,2.6vw,27px);margin-top:6px">Nazorat, tasdiq va budjet boshqaruvi</h2>
          <p class="muted" style="margin-top:6px;max-width:620px">Xodimlar kiritgan har bir daromad, budjet, xarajat va mablag‘ ko‘chirish shu yerda tasdiqlanmaguncha hisob-kitobga kirmaydi.</p></div>
        <div style="text-align:center"><div class="pend-num">${pend.length}</div><div class="muted" style="font-size:12px">qaror kutmoqda</div></div>
      </div>
      <div class="quick"><button class="btn btn-primary" data-act="transfer">${ico('refresh')}Mablag‘ ko‘chirish</button><button class="btn btn-ghost" data-act="add-budget">${ico('wallet')}Budjet ajratish</button><a class="btn btn-ghost" href="#hisobotlar">${ico('file')}Hisobot</a><a class="btn btn-ghost" href="#tahlil">${ico('spark')}Tahlil</a></div>
      <div class="mini-kpis">
        <div><span>Kassa qoldig‘i</span><b class="num">${fmtS(c.cash)}</b></div><div><span>Jami daromad</span><b class="num">${fmtS(c.totalIncome)}</b></div><div><span>Jami xarajat</span><b class="num">${fmtS(c.totalExpense)}</b></div>
        <div><span>Umumiy budjet</span><b class="num">${fmtS(c.totalBudget)}</b></div><div><span>Budjet ijrosi</span><b>${fmtP(c.execPct)}</b></div><div><span>Taqsimlanmagan</span><b class="num">${fmtS(c.unallocated)}</b></div>
      </div>
    </section>
    <section class="grid g-main">
      <div class="card"><div class="card-h"><h2>Qaror kutilmoqda</h2><span class="sub">har biri uchun ta’sir oldindan hisoblangan</span></div>
        ${pend.length ? pend.map(r => reqCard(r, true)).join('') : emptyBox('check','Kutilayotgan so‘rov yo‘q','Xodimlar yuborgan yangi so‘rovlar shu yerda paydo bo‘ladi. Sinab ko‘rish uchun yuqoridagi «Rahbariyat» belgisini bosib, xodim rejimiga o‘ting.')}
      </div>
      <div class="grid" style="align-content:start">
        <div class="card"><div class="card-h"><h2>Budjetlarni boshqarish</h2></div>
          ${c.byBudget.length ? c.byBudget.map(b => `<div class="ctrl-row"><div class="top"><b>${esc(b.name)}</b>${statusBadge(b.status)}</div>${progress(b.pct, b.level, b.warnPct)}
            <div class="kv" style="padding:0"><span class="num">${fmtS(b.spent)} / ${fmtS(b.amount)} · qoldiq ${fmtS(b.remaining)}</span><b>${fmtP(b.pct)}</b></div>
            <div class="acts"><button class="btn btn-ghost btn-sm" data-act="transfer" data-id="${esc(b.id)}">${ico('refresh','sm')}Ko‘chirish</button>
            ${b.status === 'frozen' ? `<button class="btn btn-ghost btn-sm" data-act="bud-approve" data-id="${esc(b.id)}">${ico('check','sm')}Faollashtirish</button>` : b.status === 'approved' ? `<button class="btn btn-ghost btn-sm" data-act="bud-freeze" data-id="${esc(b.id)}">${ico('lock','sm')}Muzlatish</button>` : `<button class="btn btn-primary btn-sm" data-act="bud-approve" data-id="${esc(b.id)}">${ico('check','sm')}Tasdiqlash</button>`}
            <button class="btn btn-ghost btn-sm" data-act="edit-budget" data-id="${esc(b.id)}">${ico('edit','sm')}Limit</button></div></div>`).join('') : emptyBox('wallet','Budjet yo‘q','Budjet ajrating.')}
        </div>
        <div class="card"><div class="card-h"><h2>Asosiy xavflar</h2><span class="spacer"></span><a class="btn btn-ghost btn-sm" href="#xavflar">Barchasi</a></div>
          <div class="list">${risks.slice(0, 3).map(r => `<div class="li"><div class="li-body"><b>${esc(r.title)}</b><small>${esc(r.recommendation)}</small></div>${levelBadge(r.level)}</div>`).join('') || '<p class="muted">Xavf yo‘q.</p>'}</div>
        </div>
      </div>
    </section>
    <section class="card"><div class="card-h"><h2>Qarorlar va amallar jurnali</h2><span class="sub">kim, qachon, nima qildi</span></div>
      ${audit.length ? `<div class="tbl-wrap"><table class="tbl stack"><thead><tr><th>Vaqt</th><th>Kim</th><th>Amal</th><th>Mazmuni</th></tr></thead><tbody>${audit.map(a => `<tr><td data-label="Vaqt" class="num">${esc((a.at || '').slice(0, 16).replace('T', ' '))}</td><td data-label="Kim">${esc(personName(a.by))}</td><td data-label="Amal"><span class="badge ${a.action==='approved'?'b-ok':a.action==='rejected'?'b-danger':'b-muted'}">${esc(actLabel[a.action] || a.action)}</span> ${esc(FCx.KIND_LABEL[a.kind] || '')}</td><td data-label="Mazmuni">${esc(a.summary || '')}${a.requester ? ' <span class="faint">(so‘rovchi: ' + esc(personName(a.requester)) + ')</span>' : ''}${a.note ? ' — ' + esc(a.note) : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Hozircha amal qayd etilmagan. Har bir tasdiq, rad etish va rahbar o‘zgarishi shu yerga yoziladi.</p>'}
    </section>`;
  }
};
Views.sorovlar = {
  html(){
    const mine = myRequests();
    return `<div class="card-h" style="margin:0"><div><h2>Mening so‘rovlarim</h2><div class="sub">Yuborgan o‘zgarishlaringiz va rahbariyat qarori</div></div></div>
    <div class="lv-counts">${[['pending','Kutilmoqda','var(--warn)'],['approved','Tasdiqlangan','var(--ok)'],['rejected','Rad etilgan','var(--danger)']].map(([k, l, c]) => `<div class="card"><span class="muted" style="font-size:12.5px">${l}</span><b style="color:${c}">${mine.filter(r => r.status === k).length}</b></div>`).join('')}</div>
    <div class="card">${mine.length ? mine.map(r => reqCard(r, false)).join('') : emptyBox('history','So‘rov yo‘q','Daromad, budjet yoki xarajat kiritsangiz, u shu yerda «Kutilmoqda» holatida paydo bo‘ladi.', `<button class="btn btn-primary w" data-act="quick-add">${ico('plus')}Yangi so‘rov</button>`)}</div>`;
  }
};
function transferForm(fromId){
  const buds = state.budgets;
  if (buds.length < 2){ infoBox('Ko‘chirish uchun ikkita budjet kerak', 'Hozir ' + buds.length + ' ta budjet bor. Avval yana bir budjet yarating.'); return; }
  const lead = isLeader();
  const ov = openModal({title:'Mablag‘ ko‘chirish', body:`
    <p class="muted">Budjetning sarflanmagan qismini boshqa budjetga o‘tkazadi.${lead ? '' : ' So‘rov rahbariyat tasdig‘idan keyin bajariladi.'}</p>
    <div class="form-row">${field('f-from','Qaysi budjetdan',`<select class="select" id="f-from">${buds.map(b => opt(b.id, b.name, b.id === fromId)).join('')}</select>`)}${field('f-to','Qaysi budjetga',`<select class="select" id="f-to">${buds.map(b => opt(b.id, b.name, fromId ? b.id !== fromId && b === buds.find(x => x.id !== fromId) : b === buds[1])).join('')}</select>`)}</div>
    <div class="info-box" id="f-tinfo"></div>
    ${field('f-amount','Summa (so‘m)',`<input class="input num" id="f-amount" inputmode="numeric" data-money placeholder="0">`)}
    ${field('f-reason','Sabab',`<textarea class="input" id="f-reason" maxlength="300" placeholder="Masalan: laboratoriya loyihasi yakunlandi, qoldiq sport tadbiriga"></textarea>`)}`,
    foot:`<button class="btn btn-ghost" data-close>Bekor qilish</button><button class="btn btn-primary" id="f-save">${ico('check')}${lead ? 'Ko‘chirish' : 'So‘rov yuborish'}</button>`});
  bindMoney(ov);
  const info = () => { const f = state.budgets.find(b => b.id === $('#f-from').value); const free = f ? f.amount - FCx.budgetSpent(state, f.id) : 0; $('#f-tinfo').innerHTML = `<span>Ko‘chirish mumkin bo‘lgan qoldiq: <b class="num">${fmt(Math.max(0, free))}</b></span>`; };
  $('#f-from').addEventListener('change', info); info();
  ov.querySelector('#f-save').onclick = async ev => {
    const btn = ev.currentTarget;
    const data = {from: $('#f-from').value, to: $('#f-to').value, amount: parseMoney($('#f-amount').value), reason: $('#f-reason').value.trim()};
    const errs = FCx.validateTransfer(state, data); if (FCx.hasErrors(errs)) return showErrors(ov, errs);
    btn.disabled = true;
    try { await submitChange({kind:'transfer', op:'apply', targetId: newId('trf'), data}, 'Mablag‘ ko‘chirildi: ' + fmt(data.amount)); closeModal(); } catch(e){ btn.disabled = false; failToast(e); }
  };
}
function rejectForm(req){
  const ov = openModal({title:'So‘rovni rad etish', size:'sm', body:`<p class="muted">${esc(FCx.describeChange(state, req.change))}</p>${field('f-rn','Rad etish sababi (xodimga ko‘rinadi)',`<textarea class="input" id="f-rn" maxlength="300"></textarea>`)}`,
    foot:`<button class="btn btn-ghost" data-close>Bekor qilish</button><button class="btn btn-danger" id="f-ok">Rad etish</button>`});
  ov.querySelector('#f-ok').onclick = async ev => { const note = $('#f-rn').value.trim(); if (note.length < 5) return showErrors(ov, {rn:'Sababni yozing (kamida 5 belgi).'}); const b = ev.currentTarget; b.disabled = true;
    try { await decide(req, 'rejected', note); closeModal(); toast('So‘rov rad etildi'); } catch(e){ b.disabled = false; failToast(e); } };
}

/* ----- Daromadlar ----- */
function filteredIncomes(){ const f = F.inc, q = f.q.trim().toLowerCase();
  return state.incomes.filter(i => (!f.src || i.sourceId === f.src) && (!f.from || i.date >= f.from) && (!f.to || i.date <= f.to) && (!q || (nameOf('sources', i.sourceId) + ' ' + (i.note||'') + ' ' + i.amount).toLowerCase().includes(q))).sort(byDateDesc); }
Views.daromadlar = {
  html(){
    const c = FCx.compute(state);
    return `
    <div class="card-h" style="margin:0"><div><h2>Daromad manbalari</h2><div class="sub">Har bir manba bo‘yicha jami tushum, budjetlarga ajratilgan va bo‘sh qoldiq</div></div><span class="spacer"></span><button class="btn btn-ghost w" data-act="add-source">${ico('plus')}Manba qo‘shish</button><button class="btn btn-primary w" data-act="add-income">${ico('in')}Daromad kiritish</button></div>
    ${state.sources.length ? `<div class="src-grid">${c.bySource.map((s, i) => { const src = state.sources.find(x => x.id === s.id); return `
      <div class="card src"><span class="stripe" style="background:${srcColor(src, i)}"></span>
        <div style="display:flex;gap:8px;align-items:flex-start"><div style="flex:1;min-width:0"><h3>${esc(s.name)}</h3><span class="badge b-muted" style="margin-top:6px">${esc(s.type || '')}</span></div>
          <button class="icon-btn w" data-act="edit-source" data-id="${esc(s.id)}" aria-label="Manbani tahrirlash">${ico('edit','sm')}</button><button class="icon-btn danger w" data-act="del-source" data-id="${esc(s.id)}" aria-label="Manbani o‘chirish">${ico('trash','sm')}</button></div>
        <div class="amt num">${fmt(s.income)}</div>
        ${progress(s.share, 'ok')}
        <div class="kv" style="margin-top:8px"><span>Ulush</span><b>${fmtP(s.share)}</b></div>
        <div class="kv"><span>Tushumlar soni</span><b>${s.count}</b></div>
        <div class="kv"><span>Budjetlarga ajratilgan</span><b class="num">${fmt(s.allocated)}</b></div>
        <div class="kv"><span>Bo‘sh qoldiq</span><b class="num ${s.available < 0 ? 'out' : 'in'}">${fmt(s.available)}</b></div>
      </div>`; }).join('')}</div>` : `<div class="card">${emptyBox('in','Daromad manbasi yo‘q','Kontrakt to‘lovlari, qo‘shimcha ta’lim xizmatlari, ijara yoki grant kabi manbani qo‘shing.', `<button class="btn btn-primary w" data-act="add-source">${ico('plus')}Manba qo‘shish</button>`)}</div>`}
    ${state.sources.length ? `<div class="card"><div class="card-h"><h2>Qaysi manbadan qancha mablag‘ keldi</h2></div><div class="chart-box sm"><canvas id="ch-src-bar"></canvas></div></div>` : ''}
    <div class="card">
      <div class="card-h"><h2>Tushumlar</h2><span class="sub" id="inc-count"></span></div>
      <div class="toolbar" style="margin-bottom:14px">
        <div class="field search"><label for="fi-q">Qidiruv</label><div class="input-wrap">${ico('search','sm')}<input class="input" id="fi-q" placeholder="Manba, izoh yoki summa" value="${esc(F.inc.q)}"></div></div>
        <div class="field"><label for="fi-src">Manba</label><select class="select" id="fi-src"><option value="">Barcha manbalar</option>${state.sources.map(s => opt(s.id, s.name, F.inc.src === s.id)).join('')}</select></div>
        <div class="field"><label for="fi-from">Sanadan</label><input class="input" type="date" id="fi-from" value="${esc(F.inc.from)}"></div>
        <div class="field"><label for="fi-to">Sanagacha</label><input class="input" type="date" id="fi-to" value="${esc(F.inc.to)}"></div>
      </div>
      <div id="inc-list"></div>
    </div>`;
  },
  list(){
    const rows = filteredIncomes(); const total = FCx.sum(rows, r => r.amount);
    $('#inc-count').textContent = rows.length + ' ta yozuv';
    $('#inc-list').innerHTML = rows.length ? `<div class="tbl-wrap"><table class="tbl stack"><thead><tr><th>Sana</th><th>Manba</th><th>Izoh</th><th class="r">Summa</th><th class="act"><span class="w">Amallar</span></th></tr></thead><tbody>
      ${rows.map(i => `<tr><td data-label="Sana" class="num">${esc(i.date)}</td><td data-label="Manba"><span class="cell-main">${esc(nameOf('sources', i.sourceId))}</span></td><td data-label="Izoh" class="muted">${esc(i.note || '—')}</td><td data-label="Summa" class="r num in">+${fmt(i.amount)}</td>
      <td class="act"><button class="icon-btn w" data-act="edit-income" data-id="${esc(i.id)}" aria-label="Tahrirlash">${ico('edit','sm')}</button><button class="icon-btn danger w" data-act="del-income" data-id="${esc(i.id)}" aria-label="O‘chirish">${ico('trash','sm')}</button></td></tr>`).join('')}
      </tbody><tfoot><tr><td data-label="Jami" colspan="3">Filtr bo‘yicha jami</td><td class="r num" data-label="Summa">${fmt(total)}</td><td class="act"></td></tr></tfoot></table></div>`
      : emptyBox('search', state.incomes.length ? 'Mos yozuv topilmadi' : 'Tushum hali kiritilmagan', state.incomes.length ? 'Filtrlarni o‘zgartirib ko‘ring.' : 'Manbani tanlab, birinchi tushumni kiriting.', state.incomes.length ? `<button class="btn btn-ghost" data-act="clear-inc">Filtrlarni tozalash</button>` : `<button class="btn btn-primary w" data-act="add-income">${ico('plus')}Daromad kiritish</button>`);
  },
  mount(){
    this.list();
    const bind = (id, k) => { const el = $('#' + id); el.addEventListener('input', () => { F.inc[k] = el.value; this.list(); }); };
    bind('fi-q','q'); bind('fi-src','src'); bind('fi-from','from'); bind('fi-to','to');
    const c = FCx.compute(state);
    if (state.sources.length) mkChart('ch-src-bar', {type:'bar', data:{labels:c.bySource.map(s => s.name), datasets:[{label:'Tushum', data:c.bySource.map(s => s.income), backgroundColor:c.bySource.map((s, i) => srcColor(state.sources.find(x => x.id === s.id), i)), borderRadius:8, maxBarThickness:30}]},
      options:{indexAxis:'y', plugins:{legend:{display:false}}, scales:{x:{ticks:moneyTicks, grid:{color:'rgba(165,179,168,.08)'}}, y:{grid:{display:false}}}}});
  }
};

/* ----- Budjetlar ----- */
Views.budjetlar = {
  html(){
    const c = FCx.compute(state);
    return `
    <div class="card-h" style="margin:0"><div><h2>Budjetlar</h2><div class="sub">Daromad manbalaridan virtual ajratmalar: limit, ijro va qoldiq</div></div><span class="spacer"></span><button class="btn btn-ghost w" data-act="transfer">${ico('refresh')}Mablag‘ ko‘chirish</button><button class="btn btn-primary w" data-act="add-budget">${ico('plus')}Budjet yaratish</button></div>
    <section class="kpis">
      <div class="card kpi"><div class="k-top"><span class="k-ico">${ico('wallet','sm')}</span>Umumiy budjet</div><div class="v num">${fmtU(c.totalBudget)}</div></div>
      <div class="card kpi"><div class="k-top"><span class="k-ico r">${ico('out','sm')}</span>Sarflangan</div><div class="v num">${fmtU(c.spent)}</div></div>
      <div class="card kpi"><div class="k-top"><span class="k-ico g">${ico('check','sm')}</span>Qolgan</div><div class="v num">${fmtU(c.remaining)}</div></div>
      <div class="card kpi"><div class="k-top"><span class="k-ico">${ico('pie','sm')}</span>Taqsimlanmagan</div><div class="v num">${fmtU(c.unallocated)}</div></div>
    </section>
    <div class="toolbar">
      <div class="field search"><label for="fb-q">Qidiruv</label><div class="input-wrap">${ico('search','sm')}<input class="input" id="fb-q" placeholder="Budjet nomi yoki turi" value="${esc(F.bud.q)}"></div></div>
      <div class="field"><label>Holat</label><div class="seg" role="group" aria-label="Holat bo‘yicha filtr">${[['','Barchasi'],['approved','Tasdiqlangan'],['draft','Qoralama'],['review','Qayta ko‘rib chiqish']].map(([v,l]) => `<button class="chip-btn ${F.bud.status===v?'on':''}" data-act="bud-status-filter" data-v="${v}" aria-pressed="${F.bud.status===v}">${l}</button>`).join('')}</div></div>
    </div>
    <div id="bud-list"></div>`;
  },
  list(){
    const c = FCx.compute(state); const q = F.bud.q.trim().toLowerCase();
    const list = c.byBudget.filter(b => (!F.bud.status || b.status === F.bud.status) && (!q || (b.name + ' ' + b.type + ' ' + b.sourceName).toLowerCase().includes(q)));
    if (!state.sources.length){ $('#bud-list').innerHTML = `<div class="card">${emptyBox('wallet','Avval daromad manbasi kerak','Budjet manbaga bog‘lanadi va undagi mavjud mablag‘dan oshmaydi.', `<a class="btn btn-primary" href="#daromadlar">Daromadlar bo‘limiga o‘tish</a>`)}</div>`; return; }
    $('#bud-list').innerHTML = list.length ? `<div class="bud-grid">${list.map(b => { const raw = state.budgets.find(x => x.id === b.id) || {}; return `
      <article class="card bud">
        <div class="bh"><div class="grow"><h3>${esc(b.name)}</h3><div class="pills">${statusBadge(b.status)}<span class="badge b-muted">${esc(b.type || '')}</span>${b.level==='over'?'<span class="badge b-danger">Limitdan oshgan</span>':b.level==='near'?'<span class="badge b-warn">Limitga yaqin</span>':''}</div></div>
          <div style="text-align:right"><div style="font-family:var(--font-display);font-size:20px" class="${b.level==='over'?'out':''}">${fmtP(b.pct)}</div><div class="faint" style="font-size:11px">ijro</div></div></div>
        <div class="nums"><div><span>Ajratilgan</span><b class="num">${fmtS(b.amount)}</b></div><div><span>Sarflangan</span><b class="num">${fmtS(b.spent)}</b></div><div><span>Qolgan</span><b class="num ${b.remaining<0?'out':'in'}">${fmtS(b.remaining)}</b></div></div>
        ${progress(b.pct, b.level, b.warnPct)}
        <div class="kv" style="margin-top:10px"><span>Manba</span><b>${esc(b.sourceName)}</b></div>
        <div class="kv"><span>Muddat</span><b class="num">${esc(b.start || '—')} — ${esc(b.end || '—')}</b></div>
        ${raw.owner ? `<div class="kv"><span>Mas’ul</span><b>${esc(raw.owner)}</b></div>` : ''}
        <div class="kv"><span>Ogohlantirish chegarasi</span><b>${b.warnPct}%</b></div>
        ${raw.reviewNote && b.status==='review' ? `<div class="info-box warn" style="margin-top:8px"><b>Qayta ko‘rib chiqish sababi</b><span>${esc(raw.reviewNote)}</span></div>` : ''}
        <div class="foot">
          <button class="btn btn-ghost btn-sm" data-act="bud-history" data-id="${esc(b.id)}">${ico('history','sm')}Tarix (${b.count})</button>
          ${b.status !== 'approved' ? `<button class="btn btn-primary btn-sm w lead" data-act="bud-approve" data-id="${esc(b.id)}">${ico('check','sm')}${b.status === 'frozen' ? 'Faollashtirish' : 'Tasdiqlash'}</button>` : `<button class="btn btn-ghost btn-sm w lead" data-act="bud-review" data-id="${esc(b.id)}">${ico('refresh','sm')}Qayta ko‘rib chiqish</button><button class="btn btn-ghost btn-sm w lead" data-act="bud-freeze" data-id="${esc(b.id)}">${ico('lock','sm')}Muzlatish</button>`}
          <span style="flex:1"></span>
          <button class="icon-btn w" data-act="edit-budget" data-id="${esc(b.id)}" aria-label="Tahrirlash">${ico('edit','sm')}</button>
          <button class="icon-btn danger w" data-act="del-budget" data-id="${esc(b.id)}" aria-label="O‘chirish">${ico('trash','sm')}</button>
        </div>
      </article>`; }).join('')}</div>`
      : `<div class="card">${emptyBox('wallet', state.budgets.length ? 'Mos budjet topilmadi' : 'Budjet hali yaratilmagan', state.budgets.length ? 'Qidiruv yoki holat filtrini o‘zgartiring.' : 'Masalan: «Laboratoriya jihozlari», «Talabalar tadbirlari», «Bino ta’miri».', state.budgets.length ? '' : `<button class="btn btn-primary w" data-act="add-budget">${ico('plus')}Budjet yaratish</button>`)}</div>`;
  },
  mount(){ this.list(); const el = $('#fb-q'); el.addEventListener('input', () => { F.bud.q = el.value; this.list(); }); }
};

/* ----- Xarajatlar ----- */
function filteredExpenses(){ const f = F.exp, q = f.q.trim().toLowerCase();
  return state.expenses.filter(e => (!f.bud || e.budgetId === f.bud) && (!f.cat || e.category === f.cat) && (!f.from || e.date >= f.from) && (!f.to || e.date <= f.to) && (!q || ((e.note||'') + ' ' + nameOf('budgets', e.budgetId) + ' ' + e.category + ' ' + e.amount).toLowerCase().includes(q))).sort(byDateDesc); }
Views.xarajatlar = {
  html(){
    const approved = state.budgets.filter(b => b.status === 'approved').length;
    return `
    <div class="card-h" style="margin:0"><div><h2>Xarajatlar</h2><div class="sub">Har bir xarajat tasdiqlangan budjetga bog‘lanadi. Limitdan oshish faqat ruxsat va sabab bilan.</div></div><span class="spacer"></span><button class="btn btn-primary w" data-act="add-expense" ${approved ? '' : 'disabled title="Avval budjetni tasdiqlang"'}>${ico('plus')}Xarajat qo‘shish</button></div>
    ${!approved ? `<div class="banner">${ico('info')}<div class="grow">Xarajat kiritish uchun kamida bitta <b>tasdiqlangan</b> budjet kerak. <a href="#budjetlar" style="color:var(--gold2)">Budjetlar bo‘limiga o‘ting</a>.</div></div>` : ''}
    <div class="card">
      <div class="toolbar" style="margin-bottom:14px">
        <div class="field search"><label for="fe-q">Qidiruv</label><div class="input-wrap">${ico('search','sm')}<input class="input" id="fe-q" placeholder="Mazmuni, budjet yoki summa" value="${esc(F.exp.q)}"></div></div>
        <div class="field"><label for="fe-bud">Budjet</label><select class="select" id="fe-bud"><option value="">Barcha budjetlar</option>${state.budgets.map(b => opt(b.id, b.name, F.exp.bud === b.id)).join('')}</select></div>
        <div class="field"><label for="fe-cat">Kategoriya</label><select class="select" id="fe-cat"><option value="">Barchasi</option>${FCx.EXPENSE_CATEGORIES.map(c => opt(c, c, F.exp.cat === c)).join('')}</select></div>
        <div class="field"><label for="fe-from">Sanadan</label><input class="input" type="date" id="fe-from" value="${esc(F.exp.from)}"></div>
        <div class="field"><label for="fe-to">Sanagacha</label><input class="input" type="date" id="fe-to" value="${esc(F.exp.to)}"></div>
      </div>
      <div id="exp-sum"></div>
      <div id="exp-list"></div>
    </div>`;
  },
  list(){
    const rows = filteredExpenses(); const total = FCx.sum(rows, r => r.amount);
    let sumHtml = '';
    if (F.exp.bud){ const b = FCx.compute(state).byBudget.find(x => x.id === F.exp.bud);
      if (b) sumHtml = `<div class="info-box ${b.level==='over'?'bad':b.level==='near'?'warn':''}" style="margin-bottom:14px"><b>«${esc(b.name)}» xarajatlar tarixi</b><span class="num">Limit ${fmt(b.amount)} · sarflangan ${fmt(b.spent)} · qoldiq ${fmt(b.remaining)} · ijro ${fmtP(b.pct)}</span>${progress(b.pct, b.level, b.warnPct)}</div>`; }
    $('#exp-sum').innerHTML = sumHtml;
    $('#exp-list').innerHTML = rows.length ? `<div class="tbl-wrap"><table class="tbl stack"><thead><tr><th>Sana</th><th>Mazmuni</th><th>Budjet</th><th>Kategoriya</th><th class="r">Summa</th><th class="act"><span class="w">Amallar</span></th></tr></thead><tbody>
      ${rows.map(e => `<tr><td data-label="Sana" class="num">${esc(e.date)}</td><td data-label="Mazmuni"><div class="cell-main">${esc(e.note)}</div>${e.overLimit ? `<div class="cell-sub" style="color:#FF9C91">Limitdan oshgan · sabab: ${esc(e.reason || '')}</div>` : ''}</td><td data-label="Budjet">${esc(nameOf('budgets', e.budgetId))}</td><td data-label="Kategoriya"><span class="badge b-muted">${esc(e.category)}</span></td><td data-label="Summa" class="r num out">−${fmt(e.amount)}</td>
      <td class="act"><button class="icon-btn w" data-act="edit-expense" data-id="${esc(e.id)}" aria-label="Tahrirlash">${ico('edit','sm')}</button><button class="icon-btn danger w" data-act="del-expense" data-id="${esc(e.id)}" aria-label="O‘chirish">${ico('trash','sm')}</button></td></tr>`).join('')}
      </tbody><tfoot><tr><td colspan="4" data-label="Jami">Filtr bo‘yicha jami (${rows.length} ta)</td><td class="r num" data-label="Summa">${fmt(total)}</td><td class="act"></td></tr></tfoot></table></div>`
      : emptyBox('out', state.expenses.length ? 'Mos xarajat topilmadi' : 'Xarajat hali kiritilmagan', state.expenses.length ? 'Filtrlarni o‘zgartirib ko‘ring.' : 'Tasdiqlangan budjetni tanlab, birinchi xarajatni kiriting.', state.expenses.length ? `<button class="btn btn-ghost" data-act="clear-exp">Filtrlarni tozalash</button>` : '');
  },
  mount(){
    this.list();
    const bind = (id, k) => { const el = $('#' + id); el.addEventListener('input', () => { F.exp[k] = el.value; this.list(); }); };
    bind('fe-q','q'); bind('fe-bud','bud'); bind('fe-cat','cat'); bind('fe-from','from'); bind('fe-to','to');
  }
};

/* ----- Xavflar ----- */
Views.xavflar = {
  html(){
    if (isEmptyData()) return onboarding();
    const risks = FCx.detectRisks(state); const cnt = l => risks.filter(r => r.level === l).length;
    return `
    <div class="card-h" style="margin:0"><div><h2>Moliyaviy nazorat va xavflar</h2><div class="sub">8 turdagi xavf avtomatik tekshiriladi: limitdan oshish, limitga yaqinlashish, daromad kamayishi, bir manbaga bog‘liqlik, xarajat keskin oshishi, mablag‘ yetishmovchiligi, ishlatilmayotgan mablag‘, rejadan tashqari xarajat.</div></div></div>
    <div class="lv-counts">${['critical','high','medium','low'].map(l => `<div class="card"><span class="muted" style="font-size:12.5px">${FCx.LEVEL_LABEL[l]}</span><b style="color:${l==='critical'||l==='high'?'var(--danger)':l==='medium'?'var(--warn)':'var(--info)'}">${cnt(l)}</b></div>`).join('')}</div>
    ${risks.length ? risks.map(r => `
      <article class="card risk ${r.level}">
        <div class="rh"><div class="grow"><div class="eyebrow" style="color:var(--muted)">${esc(r.type)}</div><h3 style="font-size:16.5px;margin-top:4px">${esc(r.title)}</h3><p class="muted" style="margin-top:6px">${esc(r.reason)}</p></div>${levelBadge(r.level)}</div>
        <div class="ev">${r.evidence.map(([k, v]) => `<div><span>${esc(k)}</span><b class="num">${esc(v)}</b></div>`).join('')}</div>
        <div class="rec"><div class="imp"><small>Moliyaviy ta’sir</small>${esc(r.impact)}</div><div class="fix"><small>Tavsiya</small>${esc(r.recommendation)}</div></div>
      </article>`).join('') : `<div class="card">${emptyBox('check','Xavf aniqlanmadi','Barcha budjetlar limit ichida, daromad tuzilmasi barqaror.')}</div>`}`;
  }
};

/* ----- Tahlil ----- */
let aiState = {loading:false, text:'', err:'', sources:[]};
Views.tahlil = {
  html(){
    if (isEmptyData()) return onboarding();
    const a = FCx.analyze(state), c = a.metrics;
    const savingsTotal = FCx.sum(a.savings, s => s.amount);
    const crit = a.risks.filter(r => r.level === 'critical' || r.level === 'high').length;
    const lead = `Hozirgi davrda ${c.counts.sources} ta manbadan jami ${fmt(c.totalIncome)} daromad tushgan, ${fmt(c.totalExpense)} sarflangan (daromadning ${fmtP(c.costRatio)} qismi). Budjetlarga ${fmt(c.totalBudget)} ajratilgan, ijro ${fmtP(c.execPct)}. ${fmt(c.unallocated)} hali taqsimlanmagan. ${a.risks.length} ta xavf aniqlandi, shundan ${crit} tasi yuqori yoki kritik darajada.`;
    return `
    <section class="ai-hero">
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><span class="tag">${ico('spark','sm')}Qoidalarga asoslangan avtomatik tahlil</span><span class="badge b-muted">Sun’iy intellekt API emas — har bir xulosa formulalar bilan hisoblanadi</span></div>
      <h2 style="font-size:clamp(22px,3vw,30px);margin-top:16px">Moliyaviy holat: <span style="color:${a.score>=75?'var(--ok)':a.score>=50?'var(--gold2)':'var(--danger)'}">${a.score >= 75 ? 'barqaror' : a.score >= 50 ? 'e’tibor talab qiladi' : 'xavfli'}</span> · ${a.score}/100</h2>
      <p class="lead">${esc(lead)}</p>
    </section>
    <section class="ins-grid">${a.insights.map(i => `<div class="card ins"><span>${esc(i.k)}</span><b>${esc(i.v)}</b><p>${esc(i.d)}</p></div>`).join('')}</section>
    <section class="grid g2">
      <div class="card"><div class="card-h"><h2>Tejash imkoniyatlari</h2><span class="spacer"></span><span class="badge b-ok num">~${fmt(savingsTotal)}</span></div>
        ${a.savings.length ? a.savings.map(s => `<div class="sv"><span class="li-ico" style="width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:var(--ok-bg);color:var(--ok)">${ico('trend','sm')}</span><div class="grow"><b style="font-weight:500">${esc(s.title)}</b><div class="faint" style="font-size:12.5px">${esc(s.how)}</div></div><b class="num in">${fmt(s.amount)}</b></div>`).join('') : '<p class="muted">Hozircha tejash imkoniyati topilmadi.</p>'}
      </div>
      <div class="card"><div class="card-h"><h2>Tavsiyalar</h2></div>
        ${a.recommendations.map((r, i) => `<div class="sv"><span class="badge">${i + 1}</span><div class="grow"><b style="font-weight:500">${esc(r.title)}</b><div class="muted" style="font-size:13px;margin-top:2px">${esc(r.text)}</div></div></div>`).join('')}
      </div>
    </section>
    <section class="card"><div class="card-h"><h2>Kelajakdagi mablag‘ holati</h2><span class="sub">${esc(a.forecast.method)}</span></div>
      <div class="grid g2"><div class="chart-box sm"><canvas id="ch-fc"></canvas></div>
      <div class="tbl-wrap"><table class="tbl stack"><thead><tr><th>Oy</th><th class="r">Daromad</th><th class="r">Xarajat</th><th class="r">Qoldiq</th></tr></thead><tbody>${a.forecast.points.map(p => `<tr><td data-label="Oy">${esc(FCx.monthLabelFull(p.month))}</td><td class="r num" data-label="Daromad">${fmt(p.income)}</td><td class="r num" data-label="Xarajat">${fmt(p.expense)}</td><td class="r num ${p.balance<0?'out':''}" data-label="Qoldiq">${fmt(p.balance)}</td></tr>`).join('')}</tbody></table></div></div>
      <p class="hint" style="margin-top:10px">Prognoz taxminiy: oxirgi oylardagi o‘rtacha tushum va xarajat hamda ularning yo‘nalishidan hisoblanadi. Kontrakt to‘lovlarining mavsumiyligi hisobga olinmaydi.</p>
    </section>
    <section class="card" id="ai-deep"><div class="card-h"><h2>Claude bilan chuqur tahlil</h2><span class="badge">Ixtiyoriy · haqiqiy AI</span></div><div id="ai-deep-body"><p class="muted">Tekshirilmoqda…</p></div></section>`;
  },
  mount(){
    const a = FCx.analyze(state);
    if (a.forecast.points.length){ const m = a.metrics.monthly;
      mkChart('ch-fc', {type:'bar', data:{labels:m.map(x => x.label).concat(a.forecast.points.map(p => p.label + '*')), datasets:[
        {label:'Daromad', data:m.map(x => x.income).concat(a.forecast.points.map(p => p.income)), backgroundColor:m.map(() => 'rgba(67,193,127,.75)').concat(a.forecast.points.map(() => 'rgba(67,193,127,.3)')), borderRadius:6, maxBarThickness:28},
        {label:'Xarajat', data:m.map(x => x.expense).concat(a.forecast.points.map(p => p.expense)), backgroundColor:m.map(() => 'rgba(239,107,94,.75)').concat(a.forecast.points.map(() => 'rgba(239,107,94,.3)')), borderRadius:6, maxBarThickness:28}
      ]}, options:{plugins:{legend:{position:'bottom'}}, scales:{y:{ticks:moneyTicks}, x:{grid:{display:false}}}}}); }
    this.renderAi();
  },
  async renderAi(){
    const box = $('#ai-deep-body'); if (!box) return;
    const sample = sampleP ? await sampleP : null;
    if (!$('#ai-deep-body')) return;
    if (!sample){ box.innerHTML = `<p class="muted">Bu ko‘rinishda Claude ulanmagan. Yuqoridagi tahlil to‘liq ishlaydi va AI'ga bog‘liq emas.</p>`; return; }
    box.innerHTML = `<p class="muted" style="margin-bottom:12px">Agregatsiya qilingan raqamlar (manbalar, budjetlar, xavflar, oylik dinamika) Claude'ga yuboriladi va u o‘zbek tilida xulosa yozadi. Shaxsiy ma’lumotlar yuborilmaydi. Birinchi marta ruxsat so‘raladi.</p>
      <button class="btn btn-primary" id="ai-run" ${aiState.loading ? 'disabled' : ''}>${ico('spark')}${aiState.loading ? 'Tahlil qilinmoqda…' : 'Claude tahlilini olish'}</button>
      ${aiState.err ? `<div class="info-box bad" style="margin-top:12px">${esc(aiState.err)}</div>` : ''}
      ${aiState.text ? `<div class="ai-out" style="margin-top:14px"></div>` : ''}`;
    if (aiState.text) box.querySelector('.ai-out').textContent = aiState.text;
    $('#ai-run').onclick = () => this.runAi(sample);
  },
  async runAi(sample){
    const a = FCx.analyze(state), c = a.metrics;
    const payload = {
      tashkilot: (state.settings||{}).orgName || 'Universitet',
      jami: {daromad:c.totalIncome, xarajat:c.totalExpense, budjet:c.totalBudget, sarflangan:c.spent, qolgan:c.remaining, taqsimlanmagan:c.unallocated, ijroFoiz:Math.round(c.execPct*10)/10},
      manbalar: c.bySource.map(s => ({nom:s.name, tushum:s.income, ulush:Math.round(s.share*10)/10, ajratilgan:s.allocated})),
      budjetlar: c.byBudget.map(b => ({nom:b.name, limit:b.amount, sarflangan:b.spent, ijro:Math.round(b.pct*10)/10, holat:b.status, tugash:b.end})),
      kategoriyalar: c.byCategory.map(x => ({nom:x.name, summa:x.amount})),
      oylar: c.monthly.map(m => ({oy:m.month, daromad:m.income, xarajat:m.expense})),
      xavflar: a.risks.map(r => ({tur:r.type, daraja:r.level, sarlavha:r.title})),
      prognoz: a.forecast.points
    };
    const prompt = 'Sen universitet moliya bo‘limi uchun tahlilchisan. Quyidagi JSON ma’lumotlar asosida o‘zbek lotin tilida, rahbariyat uchun qisqa va aniq tahlil yoz: 1) umumiy holat (2-3 gap), 2) asosiy 3 ta xavf, 3) raqamlarga asoslangan 3-5 ta amaliy tavsiya (har birida aniq summa), 4) keyingi 3 oy uchun xulosa. Faqat berilgan raqamlardan foydalan, yangi raqam to‘qima. Summalarni so‘mda yoz. Markdown sarlavhalarisiz, oddiy matn va raqamlangan ro‘yxat ishlat.\n\n' + JSON.stringify(payload);
    aiState = {loading:true, text:'', err:''}; this.renderAi();
    try {
      const r = await sample(prompt, {modelTier:'default', onText: ({text}) => { aiState.text = text; const o = document.querySelector('#ai-deep .ai-out'); if (o) o.textContent = text; else this.renderAi(); }});
      aiState = {loading:false, text:r.text, err:''};
    } catch(e){
      aiState = {loading:false, text:aiState.text, err: e && e.code === 'not_granted' ? 'Claude’dan foydalanishga ruxsat berilmadi.' : e && e.code === 'rate_limited' ? 'So‘rovlar chegarasiga yetildi. Birozdan keyin urinib ko‘ring.' : 'Tahlil olinmadi: ' + ((e && e.message) || 'noma’lum xato')};
    }
    this.renderAi();
  }
};

/* ----- Simulyatsiya ----- */
Views.simulyatsiya = {
  html(){
    if (isEmptyData()) return onboarding();
    const s = F.sim;
    if (!s.newProjectSource && state.sources[0]) s.newProjectSource = FCx.compute(state).bySource[0].id;
    const buds = state.budgets;
    return `
    <div class="card-h" style="margin:0"><div><h2>What-if simulyatsiya</h2><div class="sub">Ssenariylarni sinang. Simulyatsiya haqiqiy ma’lumotlarni o‘zgartirmaydi va bazaga hech narsa yozmaydi.</div></div></div>
    <div class="seg" role="group" aria-label="Tayyor ssenariylar" style="align-self:flex-start">
      <button class="chip-btn" data-act="sim-preset" data-p="inc">Daromad −15%</button>
      <button class="chip-btn" data-act="sim-preset" data-p="exp">Xarajat +20%</button>
      <button class="chip-btn" data-act="sim-preset" data-p="proj">Yangi loyiha 50 mln</button>
      <button class="chip-btn" data-act="sim-preset" data-p="move">Mablag‘ ko‘chirish</button>
      <button class="chip-btn" data-act="sim-preset" data-p="all">Barchasi birga</button>
      <button class="chip-btn" data-act="sim-preset" data-p="reset">Tozalash</button>
    </div>
    <section class="grid g-main">
      <div class="card"><div class="card-h"><h2>Ssenariy parametrlari</h2></div>
        <div class="grid g2">
          <div class="field"><label for="s-inc">Daromad o‘zgarishi: <span class="sim-val" id="s-inc-v">${s.incomePct}%</span></label><input type="range" class="range" id="s-inc" min="-50" max="50" step="1" value="${s.incomePct}"></div>
          <div class="field"><label for="s-exp">Xarajat o‘zgarishi: <span class="sim-val" id="s-exp-v">${s.expensePct > 0 ? '+' : ''}${s.expensePct}%</span></label><input type="range" class="range" id="s-exp" min="-50" max="50" step="1" value="${s.expensePct}"></div>
          <div class="field"><label for="s-proj">Yangi loyiha ajratmasi (so‘m)</label><input class="input num" id="s-proj" inputmode="numeric" data-money value="${moneyStr(s.newProject)}"></div>
          <div class="field"><label for="s-proj-src">Loyiha manbasi</label><select class="select" id="s-proj-src">${state.sources.map(x => opt(x.id, x.name, s.newProjectSource === x.id)).join('')}</select></div>
          <div class="field"><label for="s-from">Qaysi budjetdan ko‘chiriladi</label><select class="select" id="s-from"><option value="">— tanlanmagan —</option>${buds.map(b => opt(b.id, b.name, s.transferFrom === b.id)).join('')}</select></div>
          <div class="field"><label for="s-to">Qaysi budjetga</label><select class="select" id="s-to"><option value="">— tanlanmagan —</option>${buds.map(b => opt(b.id, b.name, s.transferTo === b.id)).join('')}${s.newProject > 0 ? opt('__sim_new', 'Yangi loyiha (simulyatsiya)', s.transferTo === '__sim_new') : ''}</select></div>
          <div class="field"><label for="s-amt">Ko‘chiriladigan summa (so‘m)</label><input class="input num" id="s-amt" inputmode="numeric" data-money value="${moneyStr(s.transferAmount)}"></div>
        </div>
        ${buds.length < 2 ? `<p class="hint" style="margin-top:10px">Ko‘chirish uchun ikkita budjet kerak. Hozir bitta budjet bor — «Yangi loyiha» ni qabul qiluvchi sifatida tanlashingiz mumkin.</p>` : ''}
      </div>
      <div class="card"><div class="card-h"><h2>Natija</h2><span class="sub">oldin → keyin</span></div><div id="sim-out"></div></div>
    </section>
    <section class="card"><div class="card-h"><h2>Taqqoslash grafigi</h2></div><div class="chart-box"><canvas id="ch-sim"></canvas></div></section>`;
  },
  mount(){
    const upd = () => this.update();
    const s = F.sim;
    $('#s-inc').addEventListener('input', e => { s.incomePct = Number(e.target.value); $('#s-inc-v').textContent = s.incomePct + '%'; upd(); });
    $('#s-exp').addEventListener('input', e => { s.expensePct = Number(e.target.value); $('#s-exp-v').textContent = (s.expensePct > 0 ? '+' : '') + s.expensePct + '%'; upd(); });
    bindMoney($('#view'));
    $('#s-proj').addEventListener('input', e => { s.newProject = parseMoney(e.target.value); upd(); });
    $('#s-proj-src').addEventListener('change', e => { s.newProjectSource = e.target.value; upd(); });
    $('#s-from').addEventListener('change', e => { s.transferFrom = e.target.value; upd(); });
    $('#s-to').addEventListener('change', e => { s.transferTo = e.target.value; upd(); });
    $('#s-amt').addEventListener('input', e => { s.transferAmount = parseMoney(e.target.value); upd(); });
    this.update();
  },
  update(){
    const r = FCx.simulate(state, F.sim), b = r.before, a = r.after;
    const row = (l, x, y, goodUp=true) => { const d = y - x; const cls = d === 0 ? '' : (d > 0) === goodUp ? 'd-pos' : 'd-neg'; return `<tr><td data-label="Ko‘rsatkich">${l}</td><td class="r num" data-label="Hozir">${fmtS(x)}</td><td class="r num" data-label="Ssenariy">${fmtS(y)}</td><td class="r num ${cls}" data-label="Farq">${d > 0 ? '+' : ''}${fmtS(d)}</td></tr>`; };
    $('#sim-out').innerHTML = `
      <div class="tbl-wrap"><table class="tbl stack cmp"><thead><tr><th>Ko‘rsatkich</th><th class="r">Hozir</th><th class="r">Ssenariy</th><th class="r">Farq</th></tr></thead><tbody>
      ${row('Jami daromad', b.totalIncome, a.totalIncome)}${row('Jami xarajat', b.totalExpense, a.totalExpense, false)}${row('Umumiy budjet', b.totalBudget, a.totalBudget)}${row('Budjetlarda qolgan', b.remaining, a.remaining)}${row('Taqsimlanmagan', b.unallocated, a.unallocated)}${row('Kassa qoldig‘i', b.cash, a.cash)}
      </tbody></table></div>
      <div style="margin-top:14px;display:flex;flex-direction:column;gap:8px">
        ${r.notes.length ? `<div class="hint">Qo‘llangan: ${esc(r.notes.join(' · '))}</div>` : '<div class="hint">Parametrlarni o‘zgartiring yoki tayyor ssenariyni tanlang.</div>'}
        ${r.problems.length ? `<div class="info-box bad"><b>Ssenariyda yuzaga keladigan muammolar</b>${r.problems.map(p => `<span>• ${esc(p)}</span>`).join('')}</div>` : (r.notes.length ? `<div class="info-box"><b style="color:var(--ok)">Kritik muammo yo‘q</b><span>Bu ssenariyda barcha budjetlar limit ichida qoladi.</span></div>` : '')}
        <div class="hint">Ssenariydagi xavflar soni: ${r.risksAfter.length} (hozir ${FCx.detectRisks(state).length})</div>
      </div>`;
    destroyCharts();
    mkChart('ch-sim', {type:'bar', data:{labels:['Daromad','Xarajat','Budjet','Qolgan','Taqsimlanmagan','Kassa'], datasets:[
      {label:'Hozir', data:[b.totalIncome, b.totalExpense, b.totalBudget, b.remaining, b.unallocated, b.cash], backgroundColor:'rgba(165,179,168,.45)', borderRadius:6, maxBarThickness:34},
      {label:'Ssenariy', data:[a.totalIncome, a.totalExpense, a.totalBudget, a.remaining, a.unallocated, a.cash], backgroundColor:'rgba(212,175,55,.85)', borderRadius:6, maxBarThickness:34}
    ]}, options:{plugins:{legend:{position:'bottom'}}, scales:{y:{ticks:moneyTicks}, x:{grid:{display:false}}}, animation:{duration:250}}});
  }
};

/* ----- Hisobotlar ----- */
const REP_TABS = [['incomes','Daromadlar'],['expenses','Xarajatlar'],['execution','Budjet ijrosi'],['balances','Qolgan mablag‘lar'],['efficiency','Samaradorlik']];
Views.hisobotlar = {
  html(){
    const f = F.rep;
    return `
    <div class="card-h" style="margin:0"><div><h2>Hisobotlar</h2><div class="sub">Sana oralig‘ini tanlang, ko‘rib chiqing va Excel yoki PDF ko‘rinishida yuklab oling</div></div></div>
    <div class="card">
      <div class="toolbar">
        <div class="field"><label for="r-from">Sanadan</label><input class="input" type="date" id="r-from" value="${esc(f.from)}"></div>
        <div class="field"><label for="r-to">Sanagacha</label><input class="input" type="date" id="r-to" value="${esc(f.to)}"></div>
        <div class="field" style="flex:2"><label>Tez tanlash</label><div class="seg">${[['all','Hammasi'],['month','Bu oy'],['q','Oxirgi 3 oy'],['year','O‘quv yili']].map(([v,l]) => `<button class="chip-btn" data-act="rep-range" data-v="${v}">${l}</button>`).join('')}</div></div>
      </div>
      <div class="quick" style="margin-top:16px">
        <button class="btn btn-primary" data-act="exp-xlsx">${ico('down')}Excel (.xlsx)</button>
        <button class="btn btn-ghost" data-act="exp-pdf">${ico('file')}PDF hisobot</button>
        <button class="btn btn-ghost" data-act="exp-csv">${ico('down')}CSV</button>
        <button class="btn btn-ghost" data-act="exp-copy">${ico('copy')}Jadvalni nusxalash</button>
      </div>
      <p class="hint" style="margin-top:10px">«Nusxalash» joriy jadvalni Excel'ga to‘g‘ridan-to‘g‘ri qo‘yish (Ctrl+V) uchun tayyorlaydi. Excel va PDF fayllar barcha bo‘limlarni o‘z ichiga oladi.</p>
    </div>
    <div class="card"><div class="card-h"><div class="seg" role="tablist">${REP_TABS.map(([v,l]) => `<button class="chip-btn ${f.tab===v?'on':''}" role="tab" aria-selected="${f.tab===v}" data-act="rep-tab" data-v="${v}">${l}</button>`).join('')}</div><span class="spacer"></span><span class="sub" id="rep-period"></span></div><div id="rep-body"></div></div>`;
  },
  body(){
    const R = FCx.reportTables(state, F.rep.from, F.rep.to), t = R[F.rep.tab];
    $('#rep-period').textContent = 'Davr: ' + R.period;
    const isMoney = (h) => /Summa|Ajratilgan|Sarflangan/.test(h);
    const cell = (v, h) => typeof v === 'number' ? (h === 'Ijro %' ? fmtP(v) : fmt(v)) : esc(v);
    $('#rep-body').innerHTML = t.rows.length ? `<div class="tbl-wrap"><table class="tbl stack"><thead><tr>${t.head.map(h => `<th class="${isMoney(h) || h==='Ijro %' ? 'r' : ''}">${esc(h)}</th>`).join('')}</tr></thead><tbody>${t.rows.map(r => `<tr>${r.map((v, i) => `<td data-label="${esc(t.head[i])}" class="${typeof v === 'number' ? 'r num' : ''}">${cell(v, t.head[i])}</td>`).join('')}</tr>`).join('')}</tbody>${t.total != null ? `<tfoot><tr><td colspan="${t.head.length - 1}" data-label="Jami">Jami</td><td class="r num" data-label="Summa">${fmt(t.total)}</td></tr></tfoot>` : ''}</table></div>`
      : emptyBox('file','Bu davrda yozuv yo‘q','Sana oralig‘ini kengaytiring.');
  },
  mount(){
    this.body();
    $('#r-from').addEventListener('input', e => { F.rep.from = e.target.value; this.body(); });
    $('#r-to').addEventListener('input', e => { F.rep.to = e.target.value; this.body(); });
  }
};

/* ================= FORMS ================= */
function sourceForm(id){
  const s = id ? state.sources.find(x => x.id === id) : null;
  const color = (s && s.color) || COLORS[state.sources.length % COLORS.length];
  const ov = openModal({title: s ? 'Manbani tahrirlash' : 'Yangi daromad manbasi',
    body: `${field('f-name','Manba nomi',`<input class="input" id="f-name" maxlength="80" placeholder="Masalan: Kontrakt to‘lovlari" value="${esc(s ? s.name : '')}">`)}
      ${field('f-type','Turi',`<select class="select" id="f-type">${FCx.SOURCE_TYPES.map(t => opt(t, t, s ? s.type === t : t === 'Asosiy faoliyat')).join('')}</select>`)}
      <div class="field"><label>Rang</label><div class="swatches">${COLORS.map((c, i) => `<input type="radio" name="f-color" id="fc-${i}" value="${c}" ${c === color ? 'checked' : ''}><label for="fc-${i}" style="background:${c}" title="${c}"></label>`).join('')}</div></div>
      ${field('f-note','Izoh (ixtiyoriy)',`<input class="input" id="f-note" maxlength="160" value="${esc(s ? s.note || '' : '')}">`)}`,
    foot: `<button class="btn btn-ghost" data-close>Bekor qilish</button><button class="btn btn-primary" id="f-save">${ico('check')}${isLeader() ? 'Saqlash' : 'So‘rov yuborish'}</button>`});
  const docId = id || newId('src');
  ov.querySelector('#f-save').onclick = async ev => {
    const btn = ev.currentTarget;
    const data = {name: $('#f-name').value.trim(), type: $('#f-type').value, color: (ov.querySelector('input[name=f-color]:checked') || {}).value || color, note: $('#f-note').value.trim(), createdAt: s ? s.createdAt || null : new Date().toISOString(), updatedAt: new Date().toISOString()};
    const errs = FCx.validateSource(state, data, id); if (FCx.hasErrors(errs)) return showErrors(ov, errs);
    btn.disabled = true; const run = async () => { await submitChange({kind:'sources', op: s ? 'update' : 'create', targetId: docId, data}, s ? 'Manba yangilandi' : 'Manba qo‘shildi'); closeModal(); };
    try { await run(); } catch(e){ btn.disabled = false; failToast(e, run); }
  };
}
function incomeForm(id){
  if (!state.sources.length){ toast('Avval daromad manbasini qo‘shing', 'err'); return sourceForm(); }
  const i = id ? state.incomes.find(x => x.id === id) : null;
  const ov = openModal({title: i ? 'Tushumni tahrirlash' : 'Daromad kiritish',
    body: `${field('f-sourceId','Daromad manbasi',`<select class="select" id="f-sourceId">${state.sources.map(s => opt(s.id, s.name, i ? i.sourceId === s.id : false)).join('')}</select>`, `<button type="button" class="btn btn-ghost btn-sm" data-act="add-source" style="margin-top:4px">${ico('plus','sm')}Yangi manba</button>`)}
      <div class="form-row">${field('f-amount','Summa (so‘m)',`<input class="input num" id="f-amount" inputmode="numeric" data-money placeholder="0" value="${i ? moneyStr(i.amount) : ''}">`)}${field('f-date','Sana',`<input class="input" type="date" id="f-date" value="${esc(i ? i.date : FCx.todayStr())}">`)}</div>
      ${field('f-note','Izoh',`<input class="input" id="f-note" maxlength="160" placeholder="Masalan: Kuzgi semestr, 2-to‘lov" value="${esc(i ? i.note || '' : '')}">`)}`,
    foot: `<button class="btn btn-ghost" data-close>Bekor qilish</button><button class="btn btn-primary" id="f-save">${ico('check')}${isLeader() ? 'Saqlash' : 'So‘rov yuborish'}</button>`});
  bindMoney(ov);
  const docId = id || newId('inc');
  ov.querySelector('#f-save').onclick = async ev => {
    const btn = ev.currentTarget;
    const data = {sourceId: $('#f-sourceId').value, amount: parseMoney($('#f-amount').value), date: $('#f-date').value, note: $('#f-note').value.trim(), createdAt: i ? i.createdAt || null : new Date().toISOString(), updatedAt: new Date().toISOString()};
    const errs = FCx.validateIncome(state, data, id); if (FCx.hasErrors(errs)) return showErrors(ov, errs);
    btn.disabled = true; const run = async () => { await submitChange({kind:'incomes', op: i ? 'update' : 'create', targetId: docId, data}, i ? 'Tushum yangilandi' : 'Tushum qo‘shildi: ' + fmt(data.amount)); closeModal(); };
    try { await run(); } catch(e){ btn.disabled = false; failToast(e, run); }
  };
}
function budgetForm(id){
  if (!state.sources.length){ toast('Avval daromad manbasini qo‘shing', 'err'); return; }
  const b = id ? state.budgets.find(x => x.id === id) : null;
  const t = FCx.todayStr();
  const ov = openModal({title: b ? 'Budjetni tahrirlash' : 'Yangi budjet',
    body: `${field('f-name','Budjet nomi',`<input class="input" id="f-name" maxlength="100" placeholder="Masalan: Kimyo laboratoriyasi jihozlari" value="${esc(b ? b.name : '')}">`)}
      <div class="form-row">${field('f-type','Turi',`<select class="select" id="f-type">${FCx.BUDGET_TYPES.map(x => opt(x, x, b ? b.type === x : false)).join('')}</select>`)}
      ${field('f-sourceId','Moliyalashtirish manbasi',`<select class="select" id="f-sourceId">${FCx.compute(state).bySource.map(s => opt(s.id, s.name, b ? b.sourceId === s.id : false)).join('')}</select>`)}</div>
      <div class="info-box" id="f-avail"></div>
      <div class="form-row">${field('f-amount','Ajratma summasi (so‘m)',`<input class="input num" id="f-amount" inputmode="numeric" data-money placeholder="0" value="${b ? moneyStr(b.amount) : ''}">`)}
      ${field('f-warnPct','Ogohlantirish chegarasi (%)',`<input class="input num" id="f-warnPct" type="number" min="50" max="100" value="${b ? b.warnPct || 80 : 80}">`)}</div>
      <div class="form-row">${field('f-start','Boshlanish',`<input class="input" type="date" id="f-start" value="${esc(b ? b.start : t)}">`)}${field('f-end','Tugash',`<input class="input" type="date" id="f-end" value="${esc(b ? b.end : '')}">`)}</div>
      ${field('f-owner','Mas’ul shaxs yoki bo‘lim (ixtiyoriy)',`<input class="input" id="f-owner" maxlength="100" value="${esc(b ? b.owner || '' : '')}">`)}
      ${b || !isLeader() ? '' : field('f-status','Boshlang‘ich holat',`<select class="select" id="f-status">${opt('draft','Qoralama (keyin tasdiqlanadi)', true)}${opt('approved','Darhol tasdiqlash')}</select>`)}`,
    foot: `<button class="btn btn-ghost" data-close>Bekor qilish</button><button class="btn btn-primary" id="f-save">${ico('check')}${isLeader() ? 'Saqlash' : 'So‘rov yuborish'}</button>`});
  bindMoney(ov);
  const showAvail = () => { const sid = $('#f-sourceId').value; const av = FCx.availableForSource(state, sid, id); const amt = parseMoney($('#f-amount').value);
    const box = $('#f-avail'); box.className = 'info-box' + (amt > av ? ' bad' : '');
    box.innerHTML = `<span>Manbadagi bo‘sh mablag‘: <b class="num">${fmt(av)}</b></span>${amt > av ? `<span>Bu summa mavjud mablag‘dan ${fmt(amt - av)} ga ko‘p — saqlab bo‘lmaydi.</span>` : amt ? `<span class="muted">Saqlangandan keyin qoladi: ${fmt(av - amt)}</span>` : ''}`; };
  $('#f-sourceId').addEventListener('change', showAvail); $('#f-amount').addEventListener('input', showAvail); showAvail();
  const docId = id || newId('bud');
  ov.querySelector('#f-save').onclick = async ev => {
    const btn = ev.currentTarget;
    const data = Object.assign({}, b || {}, {name: $('#f-name').value.trim(), type: $('#f-type').value, sourceId: $('#f-sourceId').value, amount: parseMoney($('#f-amount').value), warnPct: Number($('#f-warnPct').value), start: $('#f-start').value, end: $('#f-end').value, owner: $('#f-owner').value.trim(), updatedAt: new Date().toISOString()});
    if (!b){ const st = isLeader() ? $('#f-status').value : 'approved'; data.status = st; data.createdAt = new Date().toISOString(); data.statusLog = [{status:st, at:data.createdAt, note: isLeader() ? '' : 'Xodim so‘rovi rahbariyat tomonidan tasdiqlanganda'}]; }
    const errs = FCx.validateBudget(state, data, id); if (FCx.hasErrors(errs)) return showErrors(ov, errs);
    btn.disabled = true; const run = async () => { await submitChange({kind:'budgets', op: b ? 'update' : 'create', targetId: docId, data}, b ? 'Budjet yangilandi' : 'Budjet yaratildi'); closeModal(); };
    try { await run(); } catch(e){ btn.disabled = false; failToast(e, run); }
  };
}
function expenseForm(id, presetBudget){
  const approved = state.budgets.filter(b => b.status === 'approved');
  const e = id ? state.expenses.find(x => x.id === id) : null;
  if (!approved.length && !e){ infoBox('Tasdiqlangan budjet yo‘q', 'Xarajat faqat tasdiqlangan budjet hisobidan kiritiladi. Budjetlar bo‘limida budjetni tasdiqlang.'); return; }
  const selB = e ? e.budgetId : presetBudget || (F.exp.bud && approved.some(b => b.id === F.exp.bud) ? F.exp.bud : approved[0].id);
  const ov = openModal({title: e ? 'Xarajatni tahrirlash' : 'Xarajat qo‘shish',
    body: `${field('f-budgetId','Budjet',`<select class="select" id="f-budgetId">${state.budgets.map(b => opt(b.id, b.name + (b.status !== 'approved' ? ' (' + FCx.STATUSES[b.status||'draft'] + ')' : ''), selB === b.id, b.status !== 'approved' && !(e && e.budgetId === b.id))).join('')}</select>`)}
      <div class="info-box" id="f-bstate"></div>
      <div class="form-row">${field('f-amount','Summa (so‘m)',`<input class="input num" id="f-amount" inputmode="numeric" data-money placeholder="0" value="${e ? moneyStr(e.amount) : ''}">`)}${field('f-date','Sana',`<input class="input" type="date" id="f-date" value="${esc(e ? e.date : FCx.todayStr())}">`)}</div>
      ${field('f-category','Kategoriya',`<select class="select" id="f-category">${FCx.EXPENSE_CATEGORIES.map(c => opt(c, c, e ? e.category === c : false)).join('')}</select>`)}
      ${field('f-note','Xarajat mazmuni',`<input class="input" id="f-note" maxlength="160" placeholder="Masalan: Proyektor xaridi (3 dona)" value="${esc(e ? e.note || '' : '')}">`)}
      <div id="f-over" hidden><label class="check"><input type="checkbox" id="f-allowOver" ${e && e.overLimit ? 'checked' : ''}><span><b>Limitdan oshishga ruxsat beraman</b><br><span class="muted">Bu xarajat «rejadan tashqari» deb belgilanadi va xavflar bo‘limida ko‘rinadi.</span></span></label>
        <div style="margin-top:10px">${field('f-reason','Oshirish sababi',`<textarea class="input" id="f-reason" maxlength="300" placeholder="Nima uchun limitdan oshish zarur va kim ruxsat bergan">${esc(e ? e.reason || '' : '')}</textarea>`)}</div></div>`,
    foot: `<button class="btn btn-ghost" data-close>Bekor qilish</button><button class="btn btn-primary" id="f-save">${ico('check')}${isLeader() ? 'Saqlash' : 'So‘rov yuborish'}</button>`});
  bindMoney(ov);
  const collect = () => ({budgetId: $('#f-budgetId').value, amount: parseMoney($('#f-amount').value), date: $('#f-date').value, category: $('#f-category').value, note: $('#f-note').value.trim(), allowOver: $('#f-allowOver').checked, reason: $('#f-reason').value.trim()});
  const refresh = () => {
    const d = collect(); const v = FCx.validateExpense(state, d, id); const b = state.budgets.find(x => x.id === d.budgetId);
    const box = $('#f-bstate'); if (!b){ box.innerHTML = ''; return v; }
    const spent = FCx.budgetSpent(state, b.id, id);
    box.className = 'info-box' + (v.overLimit ? ' bad' : (spent + d.amount) / b.amount * 100 >= (b.warnPct || 80) ? ' warn' : '');
    box.innerHTML = `<span>Limit <b class="num">${fmt(b.amount)}</b> · sarflangan <b class="num">${fmt(spent)}</b> · qoldiq <b class="num">${fmt(v.remaining)}</b></span>${progress(FCx.pct(spent + d.amount, b.amount), v.overLimit ? 'over' : (spent + d.amount) / b.amount * 100 >= (b.warnPct||80) ? 'near' : 'ok', b.warnPct || 80)}${v.overLimit ? `<span><b>Diqqat:</b> bu xarajat limitdan ${fmt(v.excess)} ga oshadi.</span>` : d.amount ? `<span class="muted">Saqlangandan keyin ijro: ${fmtP(FCx.pct(spent + d.amount, b.amount))}</span>` : ''}`;
    $('#f-over').hidden = !v.overLimit;
    return v;
  };
  ['f-budgetId','f-amount'].forEach(k => $('#' + k).addEventListener('input', refresh)); $('#f-budgetId').addEventListener('change', refresh); refresh();
  const docId = id || newId('exp');
  ov.querySelector('#f-save').onclick = async ev => {
    const btn = ev.currentTarget; const d = collect(); const v = refresh();
    if (FCx.hasErrors(v.errors)) return showErrors(ov, v.errors);
    const data = {budgetId:d.budgetId, amount:d.amount, date:d.date, category:d.category, note:d.note, overLimit: v.overLimit, reason: v.overLimit ? d.reason : '', excess: v.overLimit ? v.excess : 0, createdAt: e ? e.createdAt || null : new Date().toISOString(), updatedAt: new Date().toISOString()};
    btn.disabled = true; const run = async () => { await submitChange({kind:'expenses', op: e ? 'update' : 'create', targetId: docId, data}, v.overLimit ? 'Xarajat saqlandi (limitdan oshgan, sabab qayd etildi)' : 'Xarajat saqlandi: ' + fmt(data.amount)); closeModal(); };
    try { await run(); } catch(err){ btn.disabled = false; failToast(err, run); }
  };
}
function budgetHistory(id){
  const b = state.budgets.find(x => x.id === id); if (!b) return;
  const rows = state.expenses.filter(e => e.budgetId === id).sort((a, c) => a.date < c.date ? -1 : 1); let run = 0;
  const log = (b.statusLog || []).slice().reverse();
  openModal({title: 'Tarix: ' + b.name, body: `
    ${rows.length ? `<div class="tbl-wrap"><table class="tbl stack"><thead><tr><th>Sana</th><th>Mazmuni</th><th class="r">Summa</th><th class="r">Yig‘ma</th></tr></thead><tbody>${rows.map(e => { run += e.amount; return `<tr><td data-label="Sana" class="num">${esc(e.date)}</td><td data-label="Mazmuni">${esc(e.note)}${e.overLimit ? ' <span class="badge b-danger">limitdan oshgan</span>' : ''}</td><td class="r num" data-label="Summa">${fmt(e.amount)}</td><td class="r num" data-label="Yig‘ma">${fmt(run)}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted">Bu budjetda hali xarajat yo‘q.</p>'}
    ${log.length ? `<div><h3 style="margin:6px 0 8px">Holat o‘zgarishlari</h3><div class="list">${log.map(l => `<div class="li"><div class="li-body"><b>${esc(FCx.STATUSES[l.status] || l.status)}</b><small>${esc((l.at || '').slice(0, 16).replace('T', ' '))}${l.note ? ' · ' + esc(l.note) : ''}</small></div></div>`).join('')}</div></div>` : ''}`,
    foot: `<button class="btn btn-ghost" data-close>Yopish</button>${b.status === 'approved' ? `<button class="btn btn-primary w" id="h-add">${ico('plus')}Xarajat qo‘shish</button>` : ''}`,
    onMount: ov => { const x = ov.querySelector('#h-add'); if (x) x.onclick = () => expenseForm(null, id); }});
}
function changeStatus(id, status){
  const b = state.budgets.find(x => x.id === id); if (!b) return;
  if (!isLeader()) return infoBox('Faqat rahbariyat', 'Budjet holatini (tasdiqlash, muzlatish, qayta ko‘rib chiqish) faqat rahbariyat o‘zgartiradi.');
  const msgs = {approved:'Budjet tasdiqlandi', review:'Budjet qayta ko‘rib chiqishga yuborildi', frozen:'Budjet muzlatildi'};
  const save = async note => { const data = Object.assign({}, b, {status, reviewNote: status === 'review' || status === 'frozen' ? note : '', statusLog: (b.statusLog || []).concat([{status, at: new Date().toISOString(), note: note || ''}]), updatedAt: new Date().toISOString()}); delete data.id; await put('budgets', id, data); await addAudit({kind:'budgets', op:'update', action:'status', summary: '«' + b.name + '» → ' + FCx.STATUSES[status], note: note || ''}); toast(msgs[status]); };
  if (status === 'approved') return confirmBox(b.status === 'frozen' ? 'Budjetni faollashtirish' : 'Budjetni tasdiqlash', '«' + b.name + '» budjeti (' + fmt(b.amount) + ') tasdiqlanadi va undan xarajat qilish mumkin bo‘ladi.', 'Tasdiqlash', () => save(''), false);
  const frz = status === 'frozen';
  const ov = openModal({title: frz ? 'Budjetni muzlatish' : 'Qayta ko‘rib chiqishga yuborish', size:'sm', body:`<p class="muted">${frz ? 'Muzlatilgan budjetdan hech qanday xarajat qilinmaydi, mablag‘ saqlanib qoladi.' : 'Budjet qayta ko‘rib chiqilayotgan paytda undan yangi xarajat kiritilmaydi.'}</p>${field('f-rn','Sabab',`<textarea class="input" id="f-rn" maxlength="300" placeholder="${frz ? 'Masalan: audit tekshiruvi yakunlanguncha' : 'Masalan: smeta narxlari o‘zgardi'}"></textarea>`)}`,
    foot:`<button class="btn btn-ghost" data-close>Bekor qilish</button><button class="btn btn-primary" id="f-ok">${frz ? 'Muzlatish' : 'Yuborish'}</button>`});
  ov.querySelector('#f-ok').onclick = async ev => { const note = $('#f-rn').value.trim(); if (note.length < 5) return showErrors(ov, {rn:'Sababni yozing (kamida 5 belgi).'}); ev.currentTarget.disabled = true; try { await save(note); closeModal(); } catch(e){ ev.currentTarget.disabled = false; failToast(e); } };
}
function settingsForm(){
  const s = state.settings || {};
  const ov = openModal({title:'Sozlamalar', body:`
    ${field('f-org','Tashkilot nomi',`<input class="input" id="f-org" maxlength="100" value="${esc(s.orgName || '')}" placeholder="Universitet nomi">`)}
    ${field('f-year','Davr',`<input class="input" id="f-year" maxlength="40" value="${esc(s.year || '')}" placeholder="2026–2027 o‘quv yili">`)}
    ${mode === 'local' ? `<div class="info-box"><b>Taqdimot uchun</b><span>Barcha kiritilgan o‘zgarishlarni o‘chirib, boshlang‘ich demo holatga qaytaradi: 770 mln daromad, 30 mln budjet, 25 mln xarajat va 3 ta kutilayotgan xodim so‘rovi.</span><button class="btn btn-ghost btn-sm" data-act="reset-local" style="align-self:flex-start;margin-top:6px">${ico('refresh','sm')}Demo holatga qaytarish</button></div>` : ''}
    <div class="info-box"><b>Ma’lumotlar qayerda saqlanadi?</b><span>${mode === 'local' ? (localKind === 'file' ? 'Lokal rejim: shu kompyuterdagi data\\fincontrol-data.json faylida. Har saqlashda oldingi nusxa fincontrol-data.bak.json ga o‘tadi. Internet shart emas.' : 'Lokal rejim: shu brauzer xotirasida (localStorage). Faylga saqlash uchun FINCONTROL.bat orqali oching.') : 'Claude artifact’ining umumiy bulutli bazasida. Har bir yozuv alohida hujjat; jami summalar saqlanmaydi, har safar yozuvlardan qayta hisoblanadi. Shu sabab bir vaqtdagi o‘zgarishlar hisob-kitobni buzmaydi.'}</span></div>
    <div class="info-box"><b>Rollar va ruxsatlar</b><span>Rahbariyat — artifact egasi va «Editor» huquqidagilar: to‘g‘ridan-to‘g‘ri o‘zgartiradi, so‘rovlarni tasdiqlaydi, budjetlarni muzlatadi va mablag‘ ko‘chiradi. Xodim — «Contributor»: faqat so‘rov yuboradi, baza qoidalari unga asosiy ma’lumotlarni o‘zgartirishga ruxsat bermaydi. «Viewer» faqat ko‘radi. Huquqlar artifactning Share menyusida beriladi.</span></div>
    ${isLeader() && mode !== 'local' ? `<div class="info-box"><b>Demo ma’lumotlar</b><span>Namuna universitet ma’lumotlari: 3 manba (jami 770 mln), 1 budjet (30 mln), 3 xarajat (25 mln). Mavjud yozuvlar o‘chirilmaydi; bir xil identifikatorli demo yozuvlar qayta yoziladi.</span><button class="btn btn-ghost btn-sm" data-act="load-demo" style="align-self:flex-start;margin-top:6px">${ico('down','sm')}Demo ma’lumotlarni yuklash</button></div>` : ''}`,
    foot:`<button class="btn btn-ghost" data-close>Bekor qilish</button><button class="btn btn-primary w lead" id="f-save">Saqlash</button>`});
  const b = ov.querySelector('#f-save'); if (b) b.onclick = async () => { b.disabled = true; try { await putSettings({orgName: $('#f-org').value.trim(), year: $('#f-year').value.trim()}); closeModal(); toast('Sozlamalar saqlandi'); } catch(e){ b.disabled = false; failToast(e); } };
}
async function loadDemo(){
  const d = FCx.demoData();
  const ops = [];
  d.sources.forEach(x => ops.push(['sources', x])); d.incomes.forEach(x => ops.push(['incomes', x])); d.budgets.forEach(x => ops.push(['budgets', Object.assign({statusLog:[{status:'approved', at:'2026-09-28T09:00:00.000Z', note:'Ilmiy kengash qarori'}]}, x)])); d.expenses.forEach(x => ops.push(['expenses', x]));
  closeModal(); toast('Demo ma’lumotlar yuklanmoqda…');
  try {
    for (let i = 0; i < ops.length; i += 5) await Promise.all(ops.slice(i, i + 5).map(([c, x]) => put(c, x.id, x)));
    if (!(state.settings || {}).orgName) await putSettings(d.settings);
    toast('Demo ma’lumotlar yuklandi');
  } catch(e){ failToast(e, loadDemo); }
}

/* ================= EXPORT ================= */
const asciiPdf = s => String(s == null ? '' : s).replace(/[‘’ʻʼ`]/g, "'").replace(/[«»“”]/g, '"').replace(/[–—−]/g, '-').replace(/ /g, ' ').replace(/…/g, '...').replace(/[^\x20-\x7E]/g, '');
function loadScript1(src){ return new Promise((res, rej) => { if (document.querySelector('script[src="' + src + '"]')) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { s.remove(); rej(new Error('Kutubxona yuklanmadi: ' + src)); }; document.head.appendChild(s); }); }
// Avval loyiha ichidagi vendor/ nusxasi (internetsiz ishlaydi), bo'lmasa CDN.
async function loadScript(cdn){ const local = 'vendor/' + cdn.split('/').pop(); try { await loadScript1(local); } catch(e){ await loadScript1(cdn); } }
function fileName(ext){ return 'fincontrol-hisobot-' + (F.rep.from || 'boshi') + '_' + (F.rep.to || FCx.todayStr()) + '.' + ext; }
async function offerFile(filename, data, mime){
  const dl = dlP ? await dlP : null;
  if (dl){ try { await dl.save({filename, data}); toast('Fayl tayyor: ' + filename); } catch(e){ if (e && e.code === 'declined') toast('Yuklab olish bekor qilindi', 'err'); else if (e && e.code === 'rate_limited') toast('Oldingi so‘rov hali ochiq. Bir oz kuting.', 'err'); else toast('Faylni saqlab bo‘lmadi: ' + ((e && e.message) || 'noma’lum xato') + '. «Nusxalash»dan foydalaning.', 'err'); } return; }
  if (!window.claude){ const url = URL.createObjectURL(new Blob([data], {type: mime})); const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 3000); toast('Fayl tayyor: ' + filename); return; }
  toast('Bu ko‘rinishda fayl yuklab olish mavjud emas. «Jadvalni nusxalash» tugmasidan foydalaning.', 'err');
}
function allSections(){ const R = FCx.reportTables(state, F.rep.from, F.rep.to); return {R, list: REP_TABS.map(([k]) => R[k])}; }
async function exportXlsx(btn){
  btn.disabled = true;
  try {
    await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
    const {R, list} = allSections(); const wb = XLSX.utils.book_new();
    const summary = [['FINCONTROL — moliyaviy hisobot'], [(state.settings||{}).orgName || ''], ['Davr', R.period], [], ['Ko‘rsatkich', 'Qiymat (so‘m)'], ['Jami daromad', R.metrics.totalIncome], ['Jami xarajat', R.metrics.totalExpense], ['Umumiy budjet', R.metrics.totalBudget], ['Sarflangan', R.metrics.spent], ['Qolgan', R.metrics.remaining], ['Taqsimlanmagan', R.metrics.unallocated], ['Budjet ijrosi, %', Math.round(R.metrics.execPct * 10) / 10]];
    const ws0 = XLSX.utils.aoa_to_sheet(summary); ws0['!cols'] = [{wch:28}, {wch:22}]; XLSX.utils.book_append_sheet(wb, ws0, 'Umumiy');
    list.forEach(t => { const aoa = [t.head].concat(t.rows); if (t.total != null) aoa.push(t.head.map((h, i) => i === 0 ? 'Jami' : i === t.head.length - 1 ? t.total : '')); const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = t.head.map(h => ({wch: Math.max(14, h.length + 4)})); XLSX.utils.book_append_sheet(wb, ws, t.title.replace(/[‘’']/g, '').slice(0, 30)); });
    const out = XLSX.write(wb, {bookType:'xlsx', type:'array'});
    await offerFile(fileName('xlsx'), new Uint8Array(out), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  } catch(e){ toast('Excel fayl tayyorlanmadi: ' + e.message, 'err', {label:'Qayta urinish', fn: () => exportXlsx(btn)}); }
  finally { btn.disabled = false; }
}
async function exportPdf(btn){
  btn.disabled = true;
  try {
    await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
    await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js');
    const {R, list} = allSections(); const {jsPDF} = window.jspdf; const doc = new jsPDF({unit:'pt', format:'a4'});
    const W = doc.internal.pageSize.getWidth();
    doc.setFillColor(8, 11, 9); doc.rect(0, 0, W, 92, 'F'); doc.setFillColor(212, 175, 55); doc.rect(0, 92, W, 3, 'F');
    doc.setTextColor(245, 215, 110); doc.setFontSize(22); doc.text('FINCONTROL', 40, 44);
    doc.setTextColor(245, 245, 240); doc.setFontSize(11); doc.text(asciiPdf(((state.settings||{}).orgName || 'Universitet') + ' - moliyaviy hisobot'), 40, 64);
    doc.setTextColor(165, 179, 168); doc.setFontSize(9); doc.text(asciiPdf('Davr: ' + R.period + '   |   Tayyorlangan: ' + new Date().toLocaleString('ru-RU')), 40, 80);
    const m = R.metrics; const nf = n => asciiPdf(fmt(n));
    doc.autoTable({startY:112, head:[['Ko\'rsatkich', 'Qiymat']], body:[['Jami daromad', nf(m.totalIncome)], ['Jami xarajat', nf(m.totalExpense)], ['Umumiy budjet', nf(m.totalBudget)], ['Sarflangan', nf(m.spent)], ['Qolgan mablag\'', nf(m.remaining)], ['Taqsimlanmagan', nf(m.unallocated)], ['Budjet ijrosi', asciiPdf(fmtP(m.execPct))]],
      theme:'grid', headStyles:{fillColor:[20,37,26], textColor:[245,215,110]}, styles:{fontSize:9.5}, columnStyles:{1:{halign:'right'}}, margin:{left:40, right:40}});
    list.forEach(t => {
      let y = doc.lastAutoTable.finalY + 26; if (y > 740){ doc.addPage(); y = 50; }
      doc.setTextColor(20, 37, 26); doc.setFontSize(13); doc.text(asciiPdf(t.title), 40, y);
      const body = t.rows.map(r => r.map((v, i) => typeof v === 'number' ? (t.head[i] === 'Ijro %' ? asciiPdf(fmtP(v)) : nf(v)) : asciiPdf(v)));
      if (t.total != null) body.push(t.head.map((h, i) => i === 0 ? 'Jami' : i === t.head.length - 1 ? nf(t.total) : ''));
      doc.autoTable({startY:y + 8, head:[t.head.map(asciiPdf)], body: body.length ? body : [[ 'Yozuv yo\'q' ].concat(t.head.slice(1).map(() => ''))], theme:'striped', headStyles:{fillColor:[212,175,55], textColor:[23,21,10]}, styles:{fontSize:8.5, cellPadding:4}, margin:{left:40, right:40},
        didParseCell: d => { if (d.section === 'body' && typeof t.rows[0]?.[d.column.index] === 'number') d.cell.styles.halign = 'right'; }});
    });
    const pages = doc.getNumberOfPages(); for (let p = 1; p <= pages; p++){ doc.setPage(p); doc.setFontSize(8); doc.setTextColor(140, 150, 140); doc.text('FINCONTROL  |  ' + p + ' / ' + pages, 40, doc.internal.pageSize.getHeight() - 20); }
    await offerFile(fileName('pdf'), doc.output('arraybuffer'), 'application/pdf');
  } catch(e){ toast('PDF tayyorlanmadi: ' + e.message, 'err', {label:'Qayta urinish', fn: () => exportPdf(btn)}); }
  finally { btn.disabled = false; }
}
function tableText(sep){ const R = FCx.reportTables(state, F.rep.from, F.rep.to), t = R[F.rep.tab];
  const q = v => { const s = String(v); return sep === ',' && /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s.replace(/\t/g, ' '); };
  const lines = [t.head.map(q).join(sep)].concat(t.rows.map(r => r.map(q).join(sep))); if (t.total != null) lines.push(t.head.map((h, i) => i === 0 ? 'Jami' : i === t.head.length - 1 ? t.total : '').join(sep)); return lines.join('\n'); }
async function copyTable(){
  const txt = tableText('\t');
  try { await navigator.clipboard.writeText(txt); toast('Jadval nusxalandi. Excel’da Ctrl+V bosing.'); }
  catch(e){ openModal({title:'Qo‘lda nusxalash', body:`<p class="muted">Brauzer avtomatik nusxalashga ruxsat bermadi. Matn belgilandi — Ctrl+C bosing.</p><textarea class="input" id="cp-t" style="min-height:220px;font-family:monospace;font-size:12px" readonly></textarea>`, foot:'<button class="btn btn-primary" data-close>Tayyor</button>', onMount: ov => { const t = ov.querySelector('#cp-t'); t.value = txt; setTimeout(() => { t.focus(); t.select(); }, 50); }}); }
}

/* ================= EVENTS ================= */
document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act, id = el.dataset.id;
  const guardW = () => { if (!canWrite || role === 'viewer' || role === 'unknown'){ toast('Sizda ma’lumot o‘zgartirish huquqi yo‘q', 'err'); return false; } return true; };
  const delTail = () => isLeader() ? ' Amal jurnalga yoziladi.' : ' O‘chirish rahbariyat tasdiqlagandan keyin bajariladi.';
  switch (act){
    case 'quick-add': if (!guardW()) return; openModal({title:'Nima kiritamiz?', size:'sm', body:`<div class="sheet-list">
        <a href="#" data-act="add-income">${ico('in')}Daromad (tushum)</a><a href="#" data-act="add-expense">${ico('out')}Xarajat</a><a href="#" data-act="add-budget">${ico('wallet')}Budjet</a><a href="#" data-act="add-source">${ico('plus')}Daromad manbasi</a></div>`}); break;
    case 'add-source': ev.preventDefault(); if (guardW()) sourceForm(); break;
    case 'edit-source': if (guardW()) sourceForm(id); break;
    case 'add-income': ev.preventDefault(); if (guardW()) incomeForm(); break;
    case 'edit-income': if (guardW()) incomeForm(id); break;
    case 'add-budget': ev.preventDefault(); if (guardW()) budgetForm(); break;
    case 'edit-budget': if (guardW()) budgetForm(id); break;
    case 'add-expense': ev.preventDefault(); if (guardW()) expenseForm(); break;
    case 'edit-expense': if (guardW()) expenseForm(id); break;
    case 'del-source': { if (!guardW()) return; const ok = FCx.canDeleteSource(state, id); if (!ok.ok) return infoBox('Manbani o‘chirib bo‘lmaydi', ok.reason);
      confirmBox('Manbani o‘chirish', '«' + nameOf('sources', id) + '» manbasi butunlay o‘chiriladi.' + delTail(), isLeader() ? 'O‘chirish' : 'So‘rov yuborish', () => submitChange({kind:'sources', op:'delete', targetId:id}, 'Manba o‘chirildi')); break; }
    case 'del-income': { if (!guardW()) return; const ok = FCx.canDeleteIncome(state, id); if (!ok.ok) return infoBox('Tushumni o‘chirib bo‘lmaydi', ok.reason); const i = state.incomes.find(x => x.id === id);
      confirmBox('Tushumni o‘chirish', i.date + ' sanadagi ' + fmt(i.amount) + ' tushum o‘chiriladi. Barcha hisob-kitoblar avtomatik yangilanadi.' + delTail(), isLeader() ? 'O‘chirish' : 'So‘rov yuborish', () => submitChange({kind:'incomes', op:'delete', targetId:id}, 'Tushum o‘chirildi')); break; }
    case 'del-budget': { if (!guardW()) return; const ok = FCx.canDeleteBudget(state, id); if (!ok.ok) return infoBox('Budjetni o‘chirib bo‘lmaydi', ok.reason);
      confirmBox('Budjetni o‘chirish', '«' + nameOf('budgets', id) + '» o‘chiriladi va ajratilgan mablag‘ manbaga qaytadi.' + delTail(), isLeader() ? 'O‘chirish' : 'So‘rov yuborish', () => submitChange({kind:'budgets', op:'delete', targetId:id}, 'Budjet o‘chirildi')); break; }
    case 'del-expense': { if (!guardW()) return; const e = state.expenses.find(x => x.id === id);
      confirmBox('Xarajatni o‘chirish', '«' + e.note + '» (' + fmt(e.amount) + ') o‘chiriladi. Budjet qoldig‘i shu summaga ko‘payadi.' + delTail(), isLeader() ? 'O‘chirish' : 'So‘rov yuborish', () => submitChange({kind:'expenses', op:'delete', targetId:id}, 'Xarajat o‘chirildi')); break; }
    case 'bud-approve': if (guardW()) changeStatus(id, 'approved'); break;
    case 'bud-review': if (guardW()) changeStatus(id, 'review'); break;
    case 'bud-freeze': if (guardW()) changeStatus(id, 'frozen'); break;
    case 'transfer': if (guardW()) transferForm(id); break;
    case 'req-approve': { const r = pendingRequests().find(x => x.id === id); if (!r) return;
      confirmBox('So‘rovni tasdiqlash', FCx.describeChange(state, r.change) + '. Tasdiqlangach darhol hisob-kitoblarga kiradi va jurnalga yoziladi.', 'Tasdiqlash', async () => { await decide(r, 'approved', ''); toast('So‘rov tasdiqlandi va qo‘llandi'); }, false); break; }
    case 'req-reject': { const r = pendingRequests().find(x => x.id === id); if (r) rejectForm(r); break; }
    case 'role-toggle': {
      if (role === 'viewer' || role === 'unknown') return;
      if (mode === 'local'){ if (role === 'leader' && !previewStaff){ previewStaff = true; uid = 'demo-xodim'; } else { previewStaff = false; uid = 'demo-rahbar'; } }
      else if (role === 'leader') previewStaff = !previewStaff;
      else return toast('Xodim: o‘zgarishlaringiz rahbariyat tasdig‘idan keyin kuchga kiradi');
      applyRole(); renderBanner(); toast(isLeader() ? 'Rahbariyat rejimi' : 'Xodim rejimi: endi har bir o‘zgarish so‘rov bo‘lib yuboriladi');
      location.hash = isLeader() ? 'rahbar' : 'sorovlar'; route(); break; }
    case 'bud-history': budgetHistory(id); break;
    case 'bud-status-filter': F.bud.status = el.dataset.v; document.querySelectorAll('[data-act="bud-status-filter"]').forEach(b => { b.classList.toggle('on', b === el); b.setAttribute('aria-pressed', b === el); }); Views.budjetlar.list(); break;
    case 'clear-inc': F.inc = {q:'', src:'', from:'', to:''}; render(); break;
    case 'clear-exp': F.exp = {q:'', bud:'', cat:'', from:'', to:''}; render(); break;
    case 'settings': settingsForm(); break;
    case 'reset-local': closeModal(); confirmBox('Demo holatga qaytarish', 'Barcha kiritilgan o‘zgarishlar o‘chiriladi va ilova boshlang‘ich demo holatiga qaytadi. Oldingi holat fincontrol-data.bak.json faylida qoladi.', 'Qaytarish', async () => {
        state = demoState(); previewStaff = false; uid = 'demo-rahbar'; F.sim = {incomePct:-15, expensePct:20, newProject:50000000, newProjectSource:'', transferFrom:'', transferTo:'', transferAmount:0};
        aiState = {loading:false, text:'', err:''}; applyRole(); applySettings(); saveLocal(); renderBanner(); location.hash = 'rahbar'; route(); toast('Demo holat tiklandi'); }); break;
    case 'load-demo': if (!isLeader()) return toast('Demo ma’lumotlarni faqat rahbariyat yuklaydi', 'err'); loadDemo(); break;
    case 'reconnect': if (db) subscribe(); break;
    case 'go-local': startLocal('Bulutli baza javob bermagani uchun demo ochildi'); break;
    case 'more': openModal({title:'Bo‘limlar', size:'sm', body:`<div class="sheet-list">${VIEWS.slice(4).map(v => `<a href="#${v.id}" class="${v.id===current?'active':''}" data-close>${ico(v.icon)}${v.label}</a>`).join('')}<a href="#" data-act="settings" data-close>${ico('cog')}Sozlamalar</a></div>`}); break;
    case 'sim-preset': { const p = el.dataset.p, s = F.sim, buds = state.budgets;
      const base = {incomePct:0, expensePct:0, newProject:0, transferFrom:'', transferTo:'', transferAmount:0};
      if (p === 'inc') Object.assign(s, base, {incomePct:-15});
      if (p === 'exp') Object.assign(s, base, {expensePct:20});
      if (p === 'proj') Object.assign(s, base, {newProject:50000000});
      if (p === 'move'){ Object.assign(s, base); if (buds.length >= 2) Object.assign(s, {transferFrom:buds[0].id, transferTo:buds[1].id, transferAmount:Math.min(5000000, buds[0].amount)}); else if (buds.length === 1) Object.assign(s, {newProject:50000000, transferFrom:buds[0].id, transferTo:'__sim_new', transferAmount:5000000}); }
      if (p === 'all') Object.assign(s, base, {incomePct:-15, expensePct:20, newProject:50000000});
      if (p === 'reset') Object.assign(s, base);
      render(); break; }
    case 'rep-tab': F.rep.tab = el.dataset.v; document.querySelectorAll('[data-act="rep-tab"]').forEach(b => { b.classList.toggle('on', b === el); b.setAttribute('aria-selected', b === el); }); Views.hisobotlar.body(); break;
    case 'rep-range': { const t = FCx.todayStr(), v = el.dataset.v;
      if (v === 'all'){ F.rep.from = ''; F.rep.to = ''; }
      if (v === 'month'){ F.rep.from = t.slice(0, 8) + '01'; F.rep.to = t; }
      if (v === 'q'){ F.rep.from = FCx.addMonths(t.slice(0, 7), -2) + '-01'; F.rep.to = t; }
      if (v === 'year'){ const y = Number(t.slice(0, 4)), m = Number(t.slice(5, 7)); const sy = m >= 9 ? y : y - 1; F.rep.from = sy + '-09-01'; F.rep.to = (sy + 1) + '-08-31'; }
      $('#r-from').value = F.rep.from; $('#r-to').value = F.rep.to; Views.hisobotlar.body(); break; }
    case 'exp-xlsx': exportXlsx(el); break;
    case 'exp-pdf': exportPdf(el); break;
    case 'exp-csv': offerFile(fileName('csv'), '﻿' + tableText(','), 'text/csv'); break;
    case 'exp-copy': copyTable(); break;
  }
});
$('#sync').addEventListener('click', () => { if (mode === 'error' && db) subscribe(); else if (mode === 'local' && localErr) flushLocal(); });
window.addEventListener('hashchange', route);

/* ================= BOOT ================= */
window.__fc = { get state(){ return state; }, get mode(){ return mode; }, startLocal, render, F };
route();
initData();
})();
