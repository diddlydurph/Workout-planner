'use strict';
// ---------- state ----------
const KEY = 'macros.v1';
const DEF = () => ({
  settings: { target: { kcal: 2950, p: 160, f: 80, c: 395 }, unit: 'kg', band: [0.4, 0.6], sync: { url: '', token: '' } },
  log: [], weights: [], foods: [], queue: []
});
let S = (() => {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) || 'null'), d = DEF();
    if (!x) return d;
    const xs = x.settings || {};
    return { ...d, ...x, settings: { ...d.settings, ...xs, target: { ...d.settings.target, ...(xs.target || {}) }, sync: { ...d.settings.sync, ...(xs.sync || {}) } } };
  } catch (e) { return DEF(); }
})();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

const $ = s => document.querySelector(s);
const pad = n => String(n).padStart(2, '0');
const dstr = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const tstr = d => pad(d.getHours()) + ':' + pad(d.getMinutes());
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return dstr(d); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const r0 = x => Math.round(x), r1 = x => Math.round(x * 10) / 10;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const LB = 2.20462;
const mealNow = () => { const h = new Date().getHours() + new Date().getMinutes() / 60; return h < 10.5 ? 'Breakfast' : h < 14.5 ? 'Lunch' : h < 17 ? 'Snacks' : h < 21 ? 'Dinner' : 'Snacks'; };

let ui = { tab: 'today', date: dstr(new Date()), sheet: null, fit: false, item: null, sync: '', results: [], q: '' };
const REG = {};
const reg = f => { REG[f.id] = f; return f.id; };

const dayLog = d => S.log.filter(e => e.date === d);
const sum = l => l.reduce((a, e) => ({ kcal: a.kcal + e.kcal, p: a.p + e.p, f: a.f + e.f, c: a.c + e.c }), { kcal: 0, p: 0, f: 0, c: 0 });
const allServings = () => [...(window.RECIPES || []), ...S.foods.filter(f => f.kind === 'serving')];

// ---------- sync (Google Apps Script web app) ----------
function setSync(t) { ui.sync = t; const el = $('#syncchip'); if (el) el.textContent = t; }
function enqueue(job) { S.queue.push(job); save(); flush(); }
async function flush() {
  const u = S.settings.sync; if (!u.url || !S.queue.length) return;
  while (S.queue.length) {
    try {
      const r = await fetch(u.url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ token: u.token, ...S.queue[0] }) });
      const j = await r.json(); if (!j.ok) throw new Error(j.error || 'rejected');
      S.queue.shift(); save();
    } catch (e) { setSync('Sync pending (' + S.queue.length + ')'); return; }
  }
  setSync('Synced ' + tstr(new Date()));
}
async function pull() {
  const u = S.settings.sync; if (!u.url) return;
  try {
    await flush(); if (S.queue.length) return;
    const r = await fetch(u.url + '?action=state&days=60&token=' + encodeURIComponent(u.token));
    const j = await r.json(); if (!j.ok) throw new Error(j.error);
    const srv = new Set(j.log.map(e => e.id));
    S.log = S.log.filter(e => e.date < j.since || srv.has(e.id));
    for (const e of j.log) if (!S.log.some(x => x.id === e.id)) S.log.push({ ...e, kcal: +e.kcal, p: +e.p, f: +e.f, c: +e.c });
    for (const w of j.weights) {
      const nw = { date: w.date, kg: +w.kg, bf: w.bf === '' || w.bf == null ? null : +w.bf };
      const i = S.weights.findIndex(x => x.date === w.date); if (i >= 0) S.weights[i] = nw; else S.weights.push(nw);
    }
    S.weights.sort((a, b) => a.date < b.date ? -1 : 1);
    save(); setSync('Synced ' + tstr(new Date())); render();
  } catch (e) { setSync(S.settings.sync.url ? 'Offline' : ''); }
}

// ---------- actions on data ----------
function addEntry(food, amt, meal, date) {
  const m = calc(food, amt);
  const e = { id: uid(), date: date || ui.date, time: tstr(new Date()), meal, name: food.name, qty: m.qty, kcal: r0(m.kcal), p: r1(m.p), f: r1(m.f), c: r1(m.c), src: food.src || 'manual' };
  S.log.push(e); enqueue({ action: 'addLog', row: e });
}
function delEntry(id) { S.log = S.log.filter(e => e.id !== id); enqueue({ action: 'delLog', id }); }
function setWeight(date, kg, bf) {
  const i = S.weights.findIndex(w => w.date === date), w = { date, kg: r1(kg), bf: bf == null ? null : r1(bf) };
  if (i >= 0) S.weights[i] = w; else S.weights.push(w);
  S.weights.sort((a, b) => a.date < b.date ? -1 : 1);
  enqueue({ action: 'addWeight', date, kg: w.kg, bf: w.bf });
}
function calc(item, amt) {
  if (item.kind === 'per100') { const k = amt / 100; return { kcal: item.kcal * k, p: item.p * k, f: item.f * k, c: item.c * k, qty: r1(amt) + ' g' }; }
  return { kcal: item.kcal * amt, p: item.p * amt, f: item.f * amt, c: item.c * amt, qty: (amt === 1 ? '1 ' : r1(amt) + ' × ') + (item.label || 'serving') };
}

// ---------- views ----------
function bar(label, val, goal, color) {
  const left = goal - val, pc = Math.min(100, Math.max(0, val / goal * 100));
  return `<div class="macro"><div class="row"><span class="sm mu">${label}</span><span class="sp"></span><span class="sm ${left < 0 ? 'over' : 'mu'}">${left < 0 ? 'over ' + r0(-left) : r0(left) + ' left'}</span></div>
  <b>${r0(val)}</b><span class="sm mu"> / ${goal}g</span><div class="bar" style="margin-top:4px"><i style="width:${pc}%;background:${color}"></i></div></div>`;
}
function viewToday() {
  const L = dayLog(ui.date), T = sum(L), G = S.settings.target, left = G.kcal - T.kcal;
  const isToday = ui.date === dstr(new Date());
  const rem = { kcal: left, p: G.p - T.p, f: G.f - T.f, c: G.c - T.c };
  let h = `<div class="row" style="margin:4px 2px 8px"><button class="x" data-a="day" data-n="-1">‹</button>
    <div class="sp" style="text-align:center"><b>${isToday ? 'Today' : new Date(ui.date + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</b>
    <div class="sm mu" id="syncchip">${esc(ui.sync)}</div></div><button class="x" data-a="day" data-n="1">›</button></div>
  <div class="card"><div class="row"><div><div class="big ${left < 0 ? 'over' : ''}">${left < 0 ? r0(-left) : r0(left)}</div><div class="sm mu">${left < 0 ? 'kcal over target' : 'kcal left'}</div></div>
  <div class="sp"></div><div style="text-align:right"><b>${r0(T.kcal)}</b><div class="sm mu">of ${G.kcal} kcal</div></div></div>
  <div class="bar" style="margin:10px 0"><i style="width:${Math.min(100, T.kcal / G.kcal * 100)}%"></i></div>
  <div class="row" style="gap:12px">${bar('Protein', T.p, G.p, 'var(--p)')}${bar('Fat', T.f, G.f, 'var(--f)')}${bar('Carbs', T.c, G.c, 'var(--c)')}</div></div>
  <button class="pri" style="width:100%" data-a="fit">${ui.fit ? 'Hide' : 'What fits in what I have left?'}</button>`;
  if (ui.fit) h += fitList(rem);
  for (const m of MEALS) {
    const es = L.filter(e => e.meal === m); if (!es.length) continue;
    const t = sum(es);
    h += `<h2>${m} · ${r0(t.kcal)} kcal · ${r0(t.p)}P</h2><div class="card" style="padding:4px 12px">` +
      es.map(e => `<div class="item"><div class="n"><div>${esc(e.name)}</div><div class="sm mu">${esc(e.qty)} · ${e.p}P ${e.f}F ${e.c}C</div></div><b>${e.kcal}</b><button class="x" data-a="del" data-id="${e.id}">×</button></div>`).join('') + '</div>';
  }
  if (!L.length) h += `<div class="card mu" style="text-align:center;margin-top:12px">Nothing logged yet. Tap + to add food.</div>`;
  return h;
}
function fitList(rem) {
  if (rem.kcal <= 0) return `<div class="card mu">No calories left on this day.</div>`;
  const c = allServings().filter(f => f.kcal <= rem.kcal)
    .map(f => ({ f, over: f.f > rem.f + 1 }))
    .sort((a, b) => (a.over - b.over) || (b.f.p - a.f.p)).slice(0, 10);
  let h = `<h2>Left: ${r0(rem.kcal)} kcal · ${r0(rem.p)}P · ${r0(rem.f)}F · ${r0(rem.c)}C</h2><div class="card" style="padding:4px 12px">`;
  if (!c.length) h += `<div class="mu" style="padding:8px 0">Nothing in your saved foods is small enough.</div>`;
  h += c.map(({ f, over }) => `<div class="item" data-a="pick" data-id="${reg(f)}"><div class="n"><div>${esc(f.name)}</div><div class="sm mu">1 ${esc(f.label || 'serving')} · ${f.p}P ${f.f}F ${f.c}C${over ? ' · <span class="over">fat over</span>' : ''}</div></div><b>${f.kcal}</b></div>`).join('');
  return h + '</div>';
}

function weightSeries() {
  const days = {}; for (const w of S.weights) days[w.date] = w;
  return Object.values(days).sort((a, b) => a.date < b.date ? -1 : 1);
}
function avgWindow(ws, from, to) { const a = ws.filter(w => w.date > from && w.date <= to); return a.length ? a.reduce((s, w) => s + w.kg, 0) / a.length : null; }
function viewWeight() {
  const ws = weightSeries(), u = S.settings.unit, cv = kg => u === 'lb' ? kg * LB : kg, td = dstr(new Date());
  const a1 = avgWindow(ws, addDays(td, -7), td), a0 = avgWindow(ws, addDays(td, -14), addDays(td, -7));
  const a00 = avgWindow(ws, addDays(td, -21), addDays(td, -14));
  let stat = '<div class="mu">Add a few weigh-ins to see your trend.</div>';
  if (a1 != null) {
    stat = `<div class="row"><div><div class="big">${r1(cv(a1))}</div><div class="sm mu">${u} · 7-day average</div></div>`;
    if (a0 != null) {
      const d = (a1 - a0) * LB, B = S.settings.band, st = d < B[0] ? 'below target band' : d > B[1] ? 'above target band' : 'on target';
      stat += `<div class="sp"></div><div style="text-align:right"><b>${d >= 0 ? '+' : ''}${r1(d)} lb/wk</b><div class="sm mu">${d >= 0 ? '+' : ''}${r1(d / LB)} kg/wk · ${st} (${B[0]}–${B[1]} lb)</div></div>`;
    }
    stat += '</div>';
  }
  const last = ws[ws.length - 1];
  let h = `<h2>Weigh-ins</h2><div class="card">${stat}${chart(ws)}</div>
  <div class="card"><label>Log weight (${u}) for today</label><div class="row"><input id="wv" type="number" inputmode="decimal" step="0.1" placeholder="${last ? r1(cv(last.kg)) : ''}"><button class="pri" data-a="savew">Save</button></div>
  <div class="sm mu" style="margin-top:6px">Your scale readings come in through the Google Sheet. Manual entries are fine too.</div></div>`;
  h += `<h2>Recent</h2><div class="card" style="padding:4px 12px">` + ws.slice(-10).reverse().map(w => `<div class="item"><div class="n">${w.date}</div><b>${r1(cv(w.kg))} ${u}</b><span class="sm mu" style="width:56px;text-align:right">${w.bf != null ? w.bf + '%' : ''}</span></div>`).join('') + '</div>';
  return h;
}
function chart(ws) {
  const td = dstr(new Date()), from = addDays(td, -70), pts = ws.filter(w => w.date >= from);
  if (pts.length < 2) return '';
  const u = S.settings.unit, cv = kg => u === 'lb' ? kg * LB : kg;
  const W = 340, H = 150, pl = 30, pr = 6, pt = 8, pb = 18;
  const t0 = new Date(from + 'T12:00:00').getTime(), t1 = new Date(td + 'T12:00:00').getTime();
  const X = d => pl + (new Date(d + 'T12:00:00').getTime() - t0) / (t1 - t0) * (W - pl - pr);
  const avg = pts.map(w => { const a = ws.filter(x => x.date <= w.date && x.date > addDays(w.date, -7)); return { date: w.date, v: cv(a.reduce((s, x) => s + x.kg, 0) / a.length) }; });
  const vals = pts.map(w => cv(w.kg)).concat(avg.map(a => a.v));
  let lo = Math.min(...vals), hi = Math.max(...vals); const padv = Math.max((hi - lo) * 0.12, 0.3); lo -= padv; hi += padv;
  const Y = v => pt + (hi - v) / (hi - lo) * (H - pt - pb);
  const dots = pts.map(w => `<circle cx="${X(w.date).toFixed(1)}" cy="${Y(cv(w.kg)).toFixed(1)}" r="2.2" fill="#8b93a3" opacity=".55"/>`).join('');
  const line = avg.map((a, i) => (i ? 'L' : 'M') + X(a.date).toFixed(1) + ' ' + Y(a.v).toFixed(1)).join(' ');
  const ticks = [lo + padv, (lo + hi) / 2, hi - padv].map(v => `<text x="2" y="${Y(v) + 3}">${r1(v)}</text><line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}" stroke="#20242d"/>`).join('');
  const xl = [from, addDays(td, -35), td].map((d, i) => `<text x="${X(d)}" y="${H - 3}" text-anchor="${i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}">${d.slice(5)}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="margin-top:10px">${ticks}${xl}${dots}<path d="${line}" fill="none" stroke="var(--ac)" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
}
function viewSettings() {
  const G = S.settings.target, sy = S.settings.sync;
  return `<h2>Daily targets</h2><div class="card"><div class="row"><div><label>kcal</label><input id="tk" type="number" value="${G.kcal}"></div><div><label>Protein g</label><input id="tp" type="number" value="${G.p}"></div><div><label>Fat g</label><input id="tf" type="number" value="${G.f}"></div><div><label>Carbs g</label><input id="tc" type="number" value="${G.c}"></div></div>
  <div class="row"><div><label>Weight unit</label><select id="un"><option value="kg" ${S.settings.unit === 'kg' ? 'selected' : ''}>kg</option><option value="lb" ${S.settings.unit === 'lb' ? 'selected' : ''}>lb</option></select></div>
  <div><label>Target gain band, lb/week</label><div class="row"><input id="b0" type="number" step="0.1" value="${S.settings.band[0]}"><input id="b1" type="number" step="0.1" value="${S.settings.band[1]}"></div></div></div></div>
  <h2>Google Sheet sync</h2><div class="card"><label>Web app URL (from Apps Script)</label><input id="su" value="${esc(sy.url)}" placeholder="https://script.google.com/macros/s/…/exec"><label>Secret token</label><input id="st" value="${esc(sy.token)}" placeholder="same as TOKEN in the script">
  <div class="row" style="margin-top:10px"><button class="pri" data-a="savesettings">Save</button><button data-a="syncnow">Sync now</button></div><div class="sm mu" style="margin-top:6px">${S.queue.length ? S.queue.length + ' change(s) waiting to upload.' : 'Nothing waiting to upload.'}</div></div>
  <h2>Data</h2><div class="card"><div class="row"><button data-a="export">Export backup</button><label class="btn" style="margin:0">Import<input type="file" id="imp" accept="application/json" hidden></label></div>
  <div class="sm mu" style="margin-top:8px">${S.foods.length} saved foods · ${S.log.length} log entries on this device · ${(window.RECIPES || []).length} recipes from Drive</div></div>`;
}
function render() {
  const v = { today: viewToday, weight: viewWeight, settings: viewSettings }[ui.tab]();
  $('#app').innerHTML = v;
  $('#nav').innerHTML = `<button data-a="tab" data-t="today" class="${ui.tab === 'today' ? 'on' : ''}">Today</button><button data-a="tab" data-t="weight" class="${ui.tab === 'weight' ? 'on' : ''}">Weight</button><button class="add" data-a="add">+</button><button data-a="tab" data-t="settings" class="${ui.tab === 'settings' ? 'on' : ''}">Settings</button>`;
  const ch = $('#syncchip'); if (ch) ch.textContent = ui.sync;
}

// ---------- sheet (add / amount / scan / quick) ----------
function openSheet(name) { stopScan(); ui.sheet = name; $('#sheet').classList.add('on'); renderSheet(); }
function closeSheet() { stopScan(); ui.sheet = null; ui.item = null; $('#sheet').classList.remove('on'); $('#sin').innerHTML = ''; }
function foodRow(f) {
  const per = f.kind === 'per100' ? 'per 100 g' : '1 ' + (f.label || 'serving');
  return `<div class="item" data-a="pick" data-id="${reg(f)}"><div class="n"><div>${esc(f.name)}</div><div class="sm mu">${per} · ${r1(f.p)}P ${r1(f.f)}F ${r1(f.c)}C${f.doc ? ' · ' + esc(f.doc) : ''}</div></div><b>${r0(f.kcal)}</b></div>`;
}
function recentFoods() {
  const seen = new Set(), out = [];
  for (const e of [...S.log].reverse()) {
    if (seen.has(e.name + e.qty)) continue; seen.add(e.name + e.qty);
    out.push({ id: 'rec:' + e.id, kind: 'serving', name: e.name, label: e.qty, kcal: e.kcal, p: e.p, f: e.f, c: e.c, src: e.src });
    if (out.length >= 12) break;
  }
  return out;
}
function renderSheet() {
  const s = ui.sheet, el = $('#sin'); if (!s) return;
  if (s === 'add') {
    el.innerHTML = `<div class="row"><input id="q" placeholder="Search recipes, foods, or the Open Food Facts database" autocomplete="off" value="${esc(ui.q)}"><button class="x" data-a="close">✕</button></div>
    <div class="row" style="margin:8px 0"><button class="pri sp" data-a="scan">📷 Scan barcode</button><button class="sp" data-a="quick">Quick add</button></div><div id="res"></div>`;
    updateResults(); const q = $('#q'); q.addEventListener('input', () => { ui.q = q.value; updateResults(); });
  } else if (s === 'amount') {
    const f = ui.item, per = f.kind === 'per100', def = per ? (f.serving_g || 100) : 1;
    el.innerHTML = `<div class="row"><b class="sp">${esc(f.name)}</b><button class="x" data-a="close">✕</button></div>
    <div class="sm mu">${per ? 'per 100 g: ' + r0(f.kcal) + ' kcal · ' + r1(f.p) + 'P ' + r1(f.f) + 'F ' + r1(f.c) + 'C' : '1 ' + esc(f.label || 'serving') + ': ' + r0(f.kcal) + ' kcal'}</div>
    <div class="row"><div><label>${per ? 'Amount (g)' : 'Servings (' + esc(f.label || 'serving') + ')'}</label><input id="amt" type="number" inputmode="decimal" step="${per ? 1 : 0.5}" value="${def}"></div>
    <div><label>Meal</label><select id="meal">${MEALS.map(m => `<option ${m === mealNow() ? 'selected' : ''}>${m}</option>`).join('')}</select></div></div>
    <div class="card" id="prev" style="margin-top:10px"></div><button class="pri" style="width:100%" data-a="log">Add to ${ui.date === dstr(new Date()) ? 'today' : ui.date}</button>`;
    const upd = () => { const m = calc(f, parseFloat($('#amt').value) || 0); $('#prev').innerHTML = `<b>${r0(m.kcal)} kcal</b> <span class="mu">· ${r1(m.p)}P ${r1(m.f)}F ${r1(m.c)}C</span>`; };
    $('#amt').addEventListener('input', upd); upd(); $('#amt').select();
  } else if (s === 'scan') {
    el.innerHTML = `<div class="row"><b class="sp">Scan a barcode</b><button class="x" data-a="add">✕</button></div><video id="vid" playsinline muted></video><div class="sm mu" id="scanmsg" style="margin:6px 0">Point the camera at the barcode.</div>
    <div class="row"><input id="bc" inputmode="numeric" placeholder="or type the barcode number"><button data-a="bc">Go</button></div>`;
    startScan();
  } else if (s === 'quick') {
    const q = ui.quick || {};
    el.innerHTML = `<div class="row"><b class="sp">${q.barcode ? 'Not found – add it once' : 'Quick add'}</b><button class="x" data-a="add">✕</button></div>
    ${q.barcode ? `<div class="sm mu">Barcode ${esc(q.barcode)} isn't in Open Food Facts. Enter the label values once and it will scan next time.</div>` : ''}
    <label>Name</label><input id="qn" value="${esc(q.name || '')}"><div class="row"><div><label>kcal</label><input id="qk" type="number" inputmode="decimal"></div><div><label>Protein g</label><input id="qp" type="number" inputmode="decimal"></div><div><label>Fat g</label><input id="qf" type="number" inputmode="decimal"></div><div><label>Carbs g</label><input id="qc" type="number" inputmode="decimal"></div></div>
    <label>These values are</label><select id="qm"><option value="serving">for one serving / item</option><option value="per100" ${q.barcode ? 'selected' : ''}>per 100 g (from a label)</option></select>
    <label class="row" style="gap:8px;margin-top:10px;font-size:14px;color:var(--tx)"><input type="checkbox" id="qs" style="width:auto" ${q.barcode ? 'checked' : ''}> Save to my foods</label>
    <button class="pri" style="width:100%;margin-top:8px" data-a="quickgo">Continue</button>`;
  }
}
let offTimer = 0, offSeq = 0;
function updateResults() {
  const q = ui.q.trim().toLowerCase(), box = $('#res'); if (!box) return;
  const all = [...allServings(), ...S.foods.filter(f => f.kind === 'per100')];
  let h = '';
  if (!q) { const r = recentFoods(); if (r.length) h += `<h2>Recent</h2><div class="card" style="padding:4px 12px">${r.map(foodRow).join('')}</div>`; h += `<h2>Recipes from Drive</h2><div class="card" style="padding:4px 12px">${(window.RECIPES || []).slice(0, 8).map(foodRow).join('')}<div class="sm mu" style="padding:8px 0">Type to search all ${(window.RECIPES || []).length}.</div></div>`; }
  else {
    const words = q.split(/\s+/), m = all.filter(f => words.every(w => f.name.toLowerCase().includes(w))).slice(0, 14);
    if (m.length) h += `<h2>Your recipes and foods</h2><div class="card" style="padding:4px 12px">${m.map(foodRow).join('')}</div>`;
    h += `<div id="off"></div>`;
  }
  box.innerHTML = h;
  clearTimeout(offTimer);
  if (q.length >= 3) { const off = $('#off'); if (off) off.innerHTML = `<div class="sm mu" style="padding:6px">Searching Open Food Facts…</div>`; offTimer = setTimeout(() => offSearch(q), 450); }
}
async function offSearch(q) {
  const seq = ++offSeq, base = 'https://world.openfoodfacts.org/cgi/search.pl?search_simple=1&action=process&json=1&page_size=20&fields=code,product_name,brands,nutriments,serving_quantity&search_terms=' + encodeURIComponent(q);
  try {
    let j = await (await fetch(base + '&tagtype_0=countries&tag_contains_0=contains&tag_0=united-kingdom')).json();
    if (!j.products || j.products.length < 3) j = await (await fetch(base)).json();
    if (seq !== offSeq) return;
    const fs = (j.products || []).map(offToFood).filter(Boolean).slice(0, 12), off = $('#off'); if (!off) return;
    off.innerHTML = fs.length ? `<h2>Open Food Facts</h2><div class="card" style="padding:4px 12px">${fs.map(foodRow).join('')}</div>` : `<div class="sm mu" style="padding:6px">No online matches.</div>`;
  } catch (e) { const off = $('#off'); if (off && seq === offSeq) off.innerHTML = `<div class="sm mu" style="padding:6px">Can't reach Open Food Facts (offline?).</div>`; }
}
function offToFood(p) {
  const n = p.nutriments || {}; let k = n['energy-kcal_100g']; if (k == null && n.energy_100g != null) k = n.energy_100g / 4.184;
  if (k == null || !(p.product_name || '').trim()) return null;
  const brand = (p.brands || '').split(',')[0].trim();
  return { id: 'off:' + p.code, kind: 'per100', name: (brand ? brand + ' ' : '') + p.product_name.trim(), kcal: +k, p: +(n.proteins_100g || 0), f: +(n.fat_100g || 0), c: +(n.carbohydrates_100g || 0), serving_g: +p.serving_quantity || 0, barcode: p.code, src: 'off' };
}

// ---------- barcode ----------
let stream = null, scanTimer = 0, zx = null, scanning = false;
function loadZX() { return new Promise((res, rej) => { if (window.ZXing) return res(); const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
async function startScan() {
  scanning = true; const v = $('#vid'), msg = $('#scanmsg');
  try {
    if ('BarcodeDetector' in window) {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); v.srcObject = stream; await v.play();
      const det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
      scanTimer = setInterval(async () => { try { const r = await det.detect(v); if (r[0] && scanning) gotCode(r[0].rawValue); } catch (e) {} }, 250);
    } else {
      await loadZX(); zx = new ZXing.BrowserMultiFormatReader();
      zx.decodeFromVideoDevice(null, 'vid', r => { if (r && scanning) gotCode(r.getText()); });
    }
  } catch (e) { if (msg) msg.textContent = 'Camera unavailable. Type the barcode number below instead.'; }
}
function stopScan() { scanning = false; clearInterval(scanTimer); if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } if (zx) { try { zx.reset(); } catch (e) {} zx = null; } }
async function gotCode(code) {
  if (!scanning) return; stopScan(); code = String(code).trim();
  const local = S.foods.find(f => f.barcode === code);
  if (local) { ui.item = local; return openSheet('amount'); }
  const msg = $('#scanmsg'); if (msg) msg.textContent = 'Looking up ' + code + '…';
  try {
    const j = await (await fetch('https://world.openfoodfacts.org/api/v2/product/' + encodeURIComponent(code) + '.json?fields=code,product_name,brands,nutriments,serving_quantity')).json();
    const f = j.status === 1 ? offToFood(j.product) : null;
    if (f) { ui.item = f; return openSheet('amount'); }
  } catch (e) {}
  ui.quick = { barcode: code, name: '' }; openSheet('quick');
}

// ---------- events ----------
const act = {
  tab: d => { ui.tab = d.t; render(); },
  day: d => { ui.date = addDays(ui.date, +d.n); render(); },
  fit: () => { ui.fit = !ui.fit; render(); },
  del: d => { if (confirm('Delete this entry?')) { delEntry(d.id); render(); } },
  add: () => { ui.q = ''; openSheet('add'); },
  close: () => closeSheet(),
  scan: () => openSheet('scan'),
  quick: () => { ui.quick = {}; openSheet('quick'); },
  bc: () => { const v = $('#bc').value.trim(); if (v) { scanning = true; gotCode(v); } },
  pick: d => { stopScan(); ui.item = REG[d.id]; openSheet('amount'); },
  log: () => {
    const f = ui.item, amt = parseFloat($('#amt').value); if (!f || !(amt > 0)) return;
    if (f.src === 'off' && !S.foods.some(x => x.id === f.id)) { S.foods.push(f); }
    addEntry(f, amt, $('#meal').value); closeSheet(); ui.tab = 'today'; render();
  },
  quickgo: () => {
    const n = $('#qn').value.trim(), k = parseFloat($('#qk').value);
    if (!n || !(k >= 0)) { alert('Add a name and calories.'); return; }
    const f = { id: 'u' + uid(), kind: $('#qm').value, name: n, label: 'serving', kcal: k, p: parseFloat($('#qp').value) || 0, f: parseFloat($('#qf').value) || 0, c: parseFloat($('#qc').value) || 0, src: 'manual', barcode: (ui.quick || {}).barcode || '' };
    if ($('#qs').checked) S.foods.push(f);
    save(); ui.item = f; openSheet('amount');
  },
  savew: () => {
    const x = parseFloat($('#wv').value); if (!(x > 0)) return;
    setWeight(dstr(new Date()), S.settings.unit === 'lb' ? x / LB : x, null); render();
  },
  savesettings: () => {
    const g = S.settings.target, n = id => parseFloat($(id).value);
    g.kcal = n('#tk') || g.kcal; g.p = n('#tp') || g.p; g.f = n('#tf') || g.f; g.c = n('#tc') || g.c;
    S.settings.unit = $('#un').value; S.settings.band = [n('#b0') || 0.4, n('#b1') || 0.6];
    S.settings.sync = { url: $('#su').value.trim(), token: $('#st').value.trim() };
    save(); render(); pull();
  },
  syncnow: () => { act.savesettings(); },
  export: () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' })); a.download = 'macros-backup-' + dstr(new Date()) + '.json'; a.click(); }
};
document.addEventListener('click', e => { const t = e.target.closest('[data-a]'); if (t && act[t.dataset.a]) { e.preventDefault(); act[t.dataset.a](t.dataset, t); } else if (e.target.id === 'sheet') closeSheet(); });
document.addEventListener('change', e => {
  if (e.target.id !== 'imp' || !e.target.files[0]) return;
  const r = new FileReader(); r.onload = () => { try { const x = JSON.parse(r.result); if (x && x.log) { S = { ...DEF(), ...x }; save(); render(); } } catch (err) { alert('That file could not be read.'); } }; r.readAsText(e.target.files[0]);
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'bc') act.bc(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
render(); pull();
