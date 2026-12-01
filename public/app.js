import { firebaseConfig } from './firebase-config.js';

const FB_VERSION = '10.12.2';

const CATEGORIES = [
  { id: 'groceries', label: 'Groceries', icon: '🛒', color: '#16a34a' },
  { id: 'rent', label: 'Rent / EMI', icon: '🏠', color: '#2563eb' },
  { id: 'utilities', label: 'Bills & utilities', icon: '💡', color: '#ca8a04' },
  { id: 'transport', label: 'Transport & fuel', icon: '🚗', color: '#0891b2' },
  { id: 'dining', label: 'Dining & takeout', icon: '🍽️', color: '#ea580c' },
  { id: 'shopping', label: 'Shopping', icon: '🛍️', color: '#db2777' },
  { id: 'health', label: 'Health', icon: '💊', color: '#dc2626' },
  { id: 'kids', label: 'Kids & school', icon: '🎒', color: '#7c3aed' },
  { id: 'fun', label: 'Entertainment', icon: '🎬', color: '#9333ea' },
  { id: 'home', label: 'Home & repairs', icon: '🧰', color: '#65a30d' },
  { id: 'gifts', label: 'Gifts & family', icon: '🎁', color: '#e11d48' },
  { id: 'other', label: 'Other', icon: '📦', color: '#64748b' },
];
const CAT = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));
const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD', 'JPY'];

// ---------------------------------------------------------------- utils
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const monthOf = (date) => date.slice(0, 7);
function addMonths(ym, delta) {
  let [y, m] = ym.split('-').map(Number);
  m += delta;
  while (m < 1) { m += 12; y--; }
  while (m > 12) { m -= 12; y++; }
  return `${y}-${pad(m)}`;
}
function monthLabel(ym, opts = { month: 'long', year: 'numeric' }) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, opts);
}
const daysInMonth = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
function dayLabel(date) {
  if (date === todayStr()) return 'Today';
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (date === `${y.getFullYear()}-${pad(y.getMonth() + 1)}-${pad(y.getDate())}`) return 'Yesterday';
  const [Y, M, D] = date.split('-').map(Number);
  return new Date(Y, M - 1, D).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}
const sum = (arr) => arr.reduce((s, e) => s + (Number(e.amount) || 0), 0);
function groupSum(arr, keyFn) {
  const m = new Map();
  for (const e of arr) { const k = keyFn(e); m.set(k, (m.get(k) || 0) + (Number(e.amount) || 0)); }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}
function newCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 chars, no 0/O/1/I
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map((b) => alphabet[b % 32]).join('').match(/.{4}/g).join('-');
}
const normCode = (s) => (String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').match(/.{1,4}/g) || []).join('-');

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } },
};

let fmtCache = {};
function money(n, compact = false) {
  const cur = S.household?.currency || 'INR';
  const whole = compact || Number.isInteger(Math.round(n * 100) / 100);
  const key = `${cur}|${compact}|${whole}`;
  if (!fmtCache[key]) {
    const locale = cur === 'INR' ? 'en-IN' : undefined;
    try {
      fmtCache[key] = new Intl.NumberFormat(locale, {
        style: 'currency', currency: cur,
        minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2,
        ...(compact ? { notation: 'compact' } : {}),
      });
    } catch {
      fmtCache[key] = { format: (x) => `${cur} ${x.toFixed(whole ? 0 : 2)}` };
    }
  }
  return fmtCache[key].format(n);
}
function currencySymbol() {
  try {
    const parts = new Intl.NumberFormat(undefined, { style: 'currency', currency: S.household?.currency || 'INR' }).formatToParts(0);
    return parts.find((p) => p.type === 'currency')?.value || '';
  } catch { return ''; }
}

function friendly(err) {
  const code = err?.code || '';
  if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation')
    return 'Anonymous sign-in is turned off in Firebase. Turn it on in Firebase console → Authentication → Sign-in method → Anonymous.';
  if (code === 'auth/network-request-failed' || code === 'unavailable')
    return 'No internet connection. The app needs to be online the first time you open it.';
  if (code === 'permission-denied')
    return 'Access denied. Check the household code, and make sure firestore.rules is published in Firebase.';
  if (code === 'auth/invalid-api-key' || code === 'auth/api-key-not-valid.-please-pass-a-valid-api-key.')
    return 'The Firebase config in firebase-config.js is wrong. Copy it again from Firebase console → Project settings.';
  return err?.message || String(err);
}

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

// ---------------------------------------------------------------- backends
async function firebaseBackend(cfg) {
  const base = `https://www.gstatic.com/firebasejs/${FB_VERSION}`;
  const [{ initializeApp }, A, F] = await Promise.all([
    import(`${base}/firebase-app.js`),
    import(`${base}/firebase-auth.js`),
    import(`${base}/firebase-firestore.js`),
  ]);
  const app = initializeApp(cfg);
  const auth = A.getAuth(app);
  let db;
  try {
    db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  } catch {
    db = F.getFirestore(app);
  }
  await auth.authStateReady();
  if (!auth.currentUser) await A.signInAnonymously(auth);
  const uid = auth.currentUser.uid;

  const hRef = (hid) => F.doc(db, 'households', hid);
  const eCol = (hid) => F.collection(db, 'households', hid, 'expenses');
  const rowOf = (d) => ({ id: d.id, ...d.data(), _pending: d.metadata.hasPendingWrites });

  return {
    kind: 'firebase',
    uid,
    watchHousehold(hid, cb, onErr) {
      return F.onSnapshot(hRef(hid), (snap) => cb(snap.exists() ? snap.data() : null, snap.metadata.fromCache), onErr);
    },
    watchExpenses(hid, from, to, cb, onErr) {
      const q = F.query(eCol(hid), F.where('date', '>=', from), F.where('date', '<=', to), F.orderBy('date', 'desc'));
      return F.onSnapshot(q, { includeMetadataChanges: true }, (snap) => cb(snap.docs.map(rowOf), snap.metadata.fromCache), onErr);
    },
    async fetchAll(hid) {
      const snap = await F.getDocs(F.query(eCol(hid), F.orderBy('date', 'desc')));
      return snap.docs.map(rowOf);
    },
    async createHousehold(hid, { name, currency, myName }) {
      await F.setDoc(hRef(hid), {
        name, currency, members: [uid], memberNames: { [uid]: myName }, createdAt: F.serverTimestamp(),
      });
    },
    async joinHousehold(hid, myName) {
      const snap = await F.getDoc(hRef(hid));
      if (!snap.exists()) throw new Error('No household found with that code. Check it and try again.');
      const patch = { [`memberNames.${uid}`]: myName };
      if (!(snap.data().members || []).includes(uid)) patch.members = F.arrayUnion(uid);
      await F.updateDoc(hRef(hid), patch);
    },
    updateHousehold(hid, patch) { return F.updateDoc(hRef(hid), patch); },
    // Writes are applied locally at once and synced when online; the promise
    // settles only after the server confirms, so callers should not await it.
    addExpense(hid, data) { return F.addDoc(eCol(hid), { ...data, createdBy: uid, createdAt: F.serverTimestamp() }); },
    updateExpense(hid, id, data) { return F.updateDoc(F.doc(eCol(hid), id), { ...data, updatedAt: F.serverTimestamp() }); },
    deleteExpense(hid, id) { return F.deleteDoc(F.doc(eCol(hid), id)); },
  };
}

// Local-only backend for trying the app without Firebase. Syncs between tabs of one browser.
function demoBackend() {
  const uid = 'demo-me';
  const kH = (hid) => `demo.h.${hid}`;
  const kE = (hid) => `demo.e.${hid}`;
  const read = (k, def) => { try { return JSON.parse(store.get(k)) ?? def; } catch { return def; } };
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn());
  const write = (k, v) => { store.set(k, JSON.stringify(v)); emit(); };
  window.addEventListener('storage', emit);
  const watch = (fn) => { listeners.add(fn); queueMicrotask(fn); return () => listeners.delete(fn); };
  return {
    kind: 'demo',
    uid,
    watchHousehold(hid, cb) { return watch(() => cb(read(kH(hid), null), false)); },
    watchExpenses(hid, from, to, cb) {
      return watch(() => cb(read(kE(hid), []).filter((e) => e.date >= from && e.date <= to).sort((a, b) => b.date.localeCompare(a.date)), false));
    },
    async fetchAll(hid) { return read(kE(hid), []).sort((a, b) => b.date.localeCompare(a.date)); },
    async createHousehold(hid, { name, currency, myName }) {
      write(kH(hid), { name, currency, members: [uid, 'demo-partner'], memberNames: { [uid]: myName, 'demo-partner': 'Partner' } });
    },
    async joinHousehold(hid, myName) {
      if (!read(kH(hid), null)) return this.createHousehold(hid, { name: 'Our Home', currency: 'INR', myName });
    },
    async updateHousehold(hid, patch) {
      const h = read(kH(hid), {});
      for (const [k, v] of Object.entries(patch)) {
        if (k.startsWith('memberNames.')) h.memberNames[k.slice(12)] = v; else h[k] = v;
      }
      write(kH(hid), h);
    },
    async addExpense(hid, data) { write(kE(hid), [...read(kE(hid), []), { ...data, id: crypto.randomUUID(), createdBy: uid }]); },
    async updateExpense(hid, id, data) { write(kE(hid), read(kE(hid), []).map((e) => (e.id === id ? { ...e, ...data } : e))); },
    async deleteExpense(hid, id) { write(kE(hid), read(kE(hid), []).filter((e) => e.id !== id)); },
  };
}

// ---------------------------------------------------------------- state
const S = {
  screen: 'loading', backend: null, hid: null, household: null, hhFromCache: true,
  expenses: [], expFromCache: true, month: monthOf(todayStr()), tab: 'list',
  error: null, joinPrefill: '', busy: false, rejoinTried: false,
};
const hidKey = () => `hid.${S.backend.kind}`;

function people() {
  const names = S.household?.memberNames || {};
  const byName = new Map();
  const me = S.backend.uid;
  if (names[me]) byName.set(names[me].trim().toLowerCase(), { uid: me, name: names[me] });
  for (const [uid, name] of Object.entries(names)) {
    const k = String(name).trim().toLowerCase();
    if (k && !byName.has(k)) byName.set(k, { uid, name });
  }
  return [...byName.values()];
}
const personOf = (e) => (S.household?.memberNames?.[e.paidBy] || e.paidByName || 'Someone').trim();

// ---------------------------------------------------------------- boot & data
async function boot() {
  const params = new URLSearchParams(location.search);
  const configured = firebaseConfig?.apiKey && !String(firebaseConfig.apiKey).startsWith('PASTE');
  const demo = params.has('demo') || (!configured && store.get('mode') === 'demo');
  if (params.get('join')) S.joinPrefill = normCode(params.get('join'));
  if (!configured && !demo) { S.screen = 'setup'; return render(); }
  try {
    S.backend = demo ? demoBackend() : await firebaseBackend(firebaseConfig);
  } catch (e) {
    S.screen = 'error'; S.error = friendly(e); return render();
  }
  const hid = store.get(hidKey());
  if (hid && !S.joinPrefill) openHousehold(hid);
  else { S.screen = 'onboard'; render(); }
}

function openHousehold(hid) {
  S.hid = hid; S.screen = 'main'; S.household = null; S.expenses = [];
  S.unsubH?.();
  S.unsubH = S.backend.watchHousehold(hid, (h, fromCache) => {
    S.hhFromCache = fromCache;
    if (!h && !fromCache) { S.screen = 'error'; S.error = 'This household no longer exists.'; return render(); }
    if (h) { S.household = h; fmtCache = {}; }
    render();
  }, onDataError);
  subscribeExpenses();
  render();
}

function subscribeExpenses() {
  S.unsubE?.();
  const from = `${addMonths(S.month, -5)}-01`;
  const to = `${S.month}-31`;
  S.unsubE = S.backend.watchExpenses(S.hid, from, to, (rows, fromCache) => {
    S.expenses = rows; S.expFromCache = fromCache; render();
  }, onDataError);
}

// If this phone lost its sign-in (e.g. app reinstalled), rejoin once with the saved name.
async function onDataError(err) {
  if (err?.code === 'permission-denied' && !S.rejoinTried && store.get('myName')) {
    S.rejoinTried = true;
    try { await S.backend.joinHousehold(S.hid, store.get('myName')); openHousehold(S.hid); return; } catch { /* fall through */ }
  }
  S.screen = 'error'; S.error = friendly(err); render();
}

// ---------------------------------------------------------------- views
function viewSetup() {
  return `<div class="narrow stack">
    <div class="brand"><img src="icons/icon-192.png" alt=""><h1>Home Expenses</h1></div>
    <div class="card stack">
      <h2>Almost there</h2>
      <p>This app needs a free Firebase project to sync between your phones. Follow the steps in <b>README.md</b>, then paste your config into <code>firebase-config.js</code>.</p>
      <button class="btn" data-act="demo">Try it on this device first</button>
      <p class="hint">Demo data stays in this browser only.</p>
    </div></div>`;
}

function viewError() {
  return `<div class="narrow stack">
    <div class="card stack"><h2>Something's not right</h2><p>${esc(S.error)}</p>
    <button class="btn primary" data-act="reload">Try again</button>
    ${S.hid ? '<button class="btn ghost" data-act="forget">Use a different household code</button>' : ''}
    </div></div>`;
}

function currencyOptions(sel) {
  return CURRENCIES.map((c) => `<option value="${c}" ${c === sel ? 'selected' : ''}>${c}</option>`).join('');
}

function viewOnboard() {
  const myName = store.get('myName') || '';
  const join = `<form class="card stack" data-submit="join">
      <h2>Join your partner</h2>
      <label>Household code<input id="j-code" name="code" required value="${esc(S.joinPrefill)}" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="ABCD-EFGH-JKLM-NPQR"></label>
      <label>Your name<input id="j-name" name="myName" required maxlength="30" value="${esc(myName)}"></label>
      <button class="btn ${S.joinPrefill ? 'primary' : ''}" ${S.busy ? 'disabled' : ''}>Join household</button>
    </form>`;
  const create = `<form class="card stack" data-submit="create">
      <h2>Start a new household</h2>
      <label>Your name<input id="c-name" name="myName" required maxlength="30" value="${esc(myName)}"></label>
      <label>Household name<input id="c-hh" name="name" maxlength="40" value="Our Home"></label>
      <label>Currency<select name="currency">${currencyOptions('INR')}</select></label>
      <button class="btn ${S.joinPrefill ? '' : 'primary'}" ${S.busy ? 'disabled' : ''}>Create household</button>
      <p class="hint">You'll get a code to send to your partner.</p>
    </form>`;
  return `<div class="narrow stack">
    <div class="brand"><img src="icons/icon-192.png" alt=""><h1>Home Expenses</h1>
    <p>One shared expense list for your home. Add on either phone and it shows up on the other.</p></div>
    ${S.joinPrefill ? join + '<div class="or">or</div>' + create : create + '<div class="or">or</div>' + join}
    ${S.backend.kind === 'demo' ? '<p class="hint center">Demo mode: data stays on this device.</p>' : ''}
  </div>`;
}

function syncPill() {
  if (S.backend.kind === 'demo') return '<span class="pill">Demo</span>';
  if (!navigator.onLine) return '<span class="pill warn">Offline · will sync</span>';
  if (S.expenses.some((e) => e._pending)) return '<span class="pill warn">Syncing…</span>';
  if (S.expFromCache) return '<span class="pill">Connecting…</span>';
  return '<span class="pill ok">Synced</span>';
}

function viewMain() {
  const h = S.household;
  const isCurrent = S.month === monthOf(todayStr());
  const body = !h ? '' : S.tab === 'stats' ? viewStats() : S.tab === 'settings' ? viewSettings() : viewList();
  return `
  <header class="top">
    <div class="top-row"><h1>${esc(h?.name || 'Loading…')}</h1>${syncPill()}</div>
    ${S.tab !== 'settings' ? `<div class="month">
      <button class="icon-btn" data-act="prev" aria-label="Previous month">‹</button>
      <span>${esc(monthLabel(S.month))}</span>
      <button class="icon-btn" data-act="next" aria-label="Next month" ${isCurrent ? 'disabled' : ''}>›</button>
    </div>` : ''}
  </header>
  <main class="content">${h ? body : '<div class="center-screen"><div class="spinner"></div></div>'}</main>
  ${S.tab !== 'settings' && h ? '<button class="fab" data-act="add" aria-label="Add expense">+</button>' : ''}
  <nav class="tabs">
    ${[['list', '🧾', 'Expenses'], ['stats', '📊', 'Stats'], ['settings', '⚙️', 'Settings']]
      .map(([id, ic, label]) => `<button data-act="tab" data-tab="${id}" class="${S.tab === id ? 'on' : ''}"><i>${ic}</i>${label}</button>`).join('')}
  </nav>`;
}

function monthRows(ym = S.month) { return S.expenses.filter((e) => e.date.startsWith(ym)); }

function viewList() {
  const rows = monthRows().slice().sort((a, b) => b.date.localeCompare(a.date) || (b.ts || 0) - (a.ts || 0));
  const total = sum(rows);
  const byPerson = groupSum(rows, personOf);
  const summary = `<section class="card summary">
    <div class="muted small">Spent in ${esc(monthLabel(S.month, { month: 'long' }))}</div>
    <div class="big-num">${money(total)}</div>
    <div class="muted small">${rows.length} expense${rows.length === 1 ? '' : 's'}${byPerson.length > 1 ? ' · ' + byPerson.map(([n, v]) => `${esc(n)} ${money(v)}`).join(' · ') : ''}</div>
  </section>`;
  if (!rows.length) {
    return summary + `<div class="empty"><div class="empty-ic">🧾</div><p>No expenses for this month yet.</p><button class="btn primary" data-act="add">Add the first one</button></div>`;
  }
  const groups = [];
  for (const e of rows) {
    const g = groups[groups.length - 1];
    if (g && g.date === e.date) g.items.push(e); else groups.push({ date: e.date, items: [e] });
  }
  return summary + groups.map((g) => `
    <section class="day">
      <div class="day-head"><span>${esc(dayLabel(g.date))}</span><span>${money(sum(g.items))}</span></div>
      <ul class="list">${g.items.map((e) => {
        const c = CAT[e.category] || CAT.other;
        return `<li><button class="item" data-act="edit" data-id="${esc(e.id)}">
          <span class="cat-ic" style="background:${c.color}22">${c.icon}</span>
          <span class="item-main"><span class="item-title">${esc(e.note || c.label)}</span>
            <span class="item-sub">${esc(e.note ? c.label + ' · ' : '')}${esc(personOf(e))}${e._pending ? ' · <em>not synced yet</em>' : ''}</span></span>
          <span class="item-amt">${money(Number(e.amount) || 0)}</span>
        </button></li>`;
      }).join('')}</ul>
    </section>`).join('');
}

function bar(label, value, max, color, right) {
  const pct = max > 0 ? Math.max(2, (value / max) * 100) : 0;
  return `<div class="bar-row">
    <div class="bar-label"><span>${label}</span><span>${right}</span></div>
    <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${color}"></div></div>
  </div>`;
}

function viewStats() {
  const rows = monthRows();
  const total = sum(rows);
  const prevTotal = sum(monthRows(addMonths(S.month, -1)));
  const isCurrent = S.month === monthOf(todayStr());
  const days = isCurrent ? new Date().getDate() : daysInMonth(S.month);
  let change = '';
  if (prevTotal > 0) {
    const d = ((total - prevTotal) / prevTotal) * 100;
    change = `<span class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(0)}%</span> vs ${esc(monthLabel(addMonths(S.month, -1), { month: 'short' }))}${isCurrent ? ' (so far)' : ''}`;
  }

  const tiles = `<section class="tiles">
    <div class="tile"><div class="muted small">Total</div><div class="tile-num">${money(total)}</div><div class="small">${change || '&nbsp;'}</div></div>
    <div class="tile"><div class="muted small">Per day</div><div class="tile-num">${money(Math.round(total / days))}</div><div class="small muted">${rows.length} expenses</div></div>
  </section>`;

  if (!rows.length) return tiles + viewTrend() + `<div class="empty"><p>No expenses in ${esc(monthLabel(S.month, { month: 'long' }))}.</p></div>`;

  const byCat = groupSum(rows, (e) => (CAT[e.category] ? e.category : 'other'));
  const catMax = byCat[0]?.[1] || 0;
  const catSection = `<section class="card stack">
    <h2>Where it went</h2>
    ${byCat.map(([id, v]) => { const c = CAT[id]; return bar(`${c.icon} ${esc(c.label)}`, v, catMax, c.color, `${money(v)} <span class="muted">${Math.round((v / total) * 100)}%</span>`); }).join('')}
  </section>`;

  const byPerson = groupSum(rows, personOf);
  const palette = ['#0f766e', '#c2410c', '#6d28d9', '#0369a1'];
  let split = '';
  if (byPerson.length === 2) {
    const [[a, av], [b]] = byPerson;
    const diff = (av - total / 2);
    if (diff >= 1) split = `<p class="small muted">If you split everything evenly, ${esc(b)} owes ${esc(a)} <b>${money(Math.round(diff))}</b> for this month.</p>`;
  }
  const personSection = byPerson.length > 1 ? `<section class="card stack">
    <h2>Who paid</h2>
    ${byPerson.map(([n, v], i) => bar(esc(n), v, byPerson[0][1], palette[i % palette.length], `${money(v)} <span class="muted">${Math.round((v / total) * 100)}%</span>`)).join('')}
    ${split}
  </section>` : '';

  const top = rows.slice().sort((a, b) => b.amount - a.amount).slice(0, 5);
  const topSection = `<section class="card stack">
    <h2>Biggest expenses</h2>
    <ul class="plain">${top.map((e) => { const c = CAT[e.category] || CAT.other; return `<li><span>${c.icon} ${esc(e.note || c.label)} <span class="muted small">· ${esc(dayLabel(e.date))}</span></span><b>${money(Number(e.amount) || 0)}</b></li>`; }).join('')}</ul>
  </section>`;

  return tiles + viewTrend() + catSection + personSection + topSection;
}

function viewTrend() {
  const months = Array.from({ length: 6 }, (_, i) => addMonths(S.month, i - 5));
  const totals = months.map((m) => sum(monthRows(m)));
  const max = Math.max(...totals, 1);
  return `<section class="card stack">
    <h2>Last 6 months</h2>
    <div class="trend">${months.map((m, i) => `
      <button class="trend-col ${m === S.month ? 'on' : ''}" data-act="month" data-month="${m}" aria-label="${esc(monthLabel(m))}: ${money(totals[i])}">
        <span class="trend-val">${totals[i] ? money(totals[i], true) : ''}</span>
        <span class="trend-bar" style="height:${totals[i] ? Math.max(3, (totals[i] / max) * 100) : 0}%"></span>
        <span class="trend-lbl">${esc(monthLabel(m, { month: 'short' }))}</span>
      </button>`).join('')}
    </div>
  </section>`;
}

function viewSettings() {
  const h = S.household;
  const me = h.memberNames?.[S.backend.uid] || '';
  const ps = people();
  const isDemo = S.backend.kind === 'demo';
  return `
  <section class="card stack">
    <h2>Invite your partner</h2>
    <p class="small">On their phone, open this app and choose <b>Join your partner</b>, then enter this code:</p>
    <div class="code" id="hh-code">${esc(S.hid)}</div>
    <div class="row">
      <button class="btn" data-act="copy">Copy code</button>
      ${navigator.share ? '<button class="btn" data-act="share">Share invite</button>' : ''}
    </div>
    <p class="hint">Anyone with this code can see and edit your expenses. Only share it with your partner.</p>
  </section>
  <section class="card stack">
    <h2>Household</h2>
    <label>Name<input id="s-hh" data-change="hhname" maxlength="40" value="${esc(h.name || '')}"></label>
    <label>Currency<select data-change="currency">${currencyOptions(h.currency || 'INR')}</select></label>
    <label>Your name<input id="s-me" data-change="myname" maxlength="30" value="${esc(me)}"></label>
    <p class="small muted">People: ${ps.map((p) => esc(p.name)).join(', ')}</p>
  </section>
  <section class="card stack">
    <h2>Your data</h2>
    <button class="btn" data-act="export">Export all expenses (CSV)</button>
    <button class="btn ghost" data-act="forget">Leave household on this phone</button>
    ${isDemo ? '<button class="btn ghost" data-act="exitdemo">Exit demo mode</button>' : ''}
  </section>`;
}

// ---------------------------------------------------------------- render
const appEl = $('#app');
function render() {
  let html;
  if (S.screen === 'setup') html = viewSetup();
  else if (S.screen === 'error') html = viewError();
  else if (S.screen === 'onboard') html = viewOnboard();
  else if (S.screen === 'main') html = viewMain();
  else html = '<div class="center-screen"><div class="spinner"></div></div>';

  // Keep whatever the person is typing when a live update re-renders the page.
  const a = document.activeElement;
  const keep = a && appEl.contains(a) && a.id ? { id: a.id, value: a.value, s: a.selectionStart, e: a.selectionEnd } : null;
  appEl.innerHTML = html;
  if (keep) {
    const el = document.getElementById(keep.id);
    if (el) {
      if (keep.value != null) el.value = keep.value;
      el.focus();
      try { el.setSelectionRange(keep.s, keep.e); } catch { /* not a text input */ }
    }
  }
}

// ---------------------------------------------------------------- actions
function forgetHousehold() {
  S.unsubH?.(); S.unsubE?.();
  store.set(hidKey(), null);
  S.hid = null; S.household = null; S.expenses = []; S.rejoinTried = false;
  S.screen = 'onboard'; S.tab = 'list';
  render();
}

const ACTIONS = {
  demo() { store.set('mode', 'demo'); location.reload(); },
  exitdemo() { store.set('mode', null); location.href = location.pathname; },
  reload() { location.reload(); },
  forget() {
    if (S.screen === 'main' && !confirm('Remove this household from this phone? Your data stays saved, and you can rejoin with the code.')) return;
    forgetHousehold();
  },
  tab(t) { S.tab = t.dataset.tab; render(); window.scrollTo(0, 0); },
  prev() { S.month = addMonths(S.month, -1); subscribeExpenses(); render(); },
  next() { if (S.month < monthOf(todayStr())) { S.month = addMonths(S.month, 1); subscribeExpenses(); render(); } },
  month(t) { S.month = t.dataset.month; subscribeExpenses(); render(); },
  add() { openSheet(null); },
  edit(t) { const e = S.expenses.find((x) => x.id === t.dataset.id); if (e) openSheet(e); },
  async copy() {
    try { await navigator.clipboard.writeText(S.hid); toast('Code copied'); }
    catch { toast('Select and copy the code above'); }
  },
  async share() {
    const url = `${location.origin}${location.pathname}?join=${encodeURIComponent(S.hid)}`;
    try {
      await navigator.share({ title: 'Home Expenses', text: `Join our household expense tracker. Code: ${S.hid}`, url });
    } catch { /* cancelled */ }
  },
  async export() {
    try {
      const all = await S.backend.fetchAll(S.hid);
      const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const lines = [['Date', 'Category', 'Amount', 'Currency', 'Paid by', 'Note'].map(q).join(',')];
      for (const e of all) lines.push([e.date, (CAT[e.category] || CAT.other).label, e.amount, S.household.currency || 'INR', personOf(e), e.note || ''].map(q).join(','));
      const file = new File([lines.join('\n')], `expenses-${todayStr()}.csv`, { type: 'text/csv' });
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Expenses' }); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file); a.download = file.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (err) { if (err?.name !== 'AbortError') toast(friendly(err)); }
  },
};

const CHANGES = {
  hhname(t) { const v = t.value.trim(); if (v) S.backend.updateHousehold(S.hid, { name: v }).catch((e) => toast(friendly(e))); },
  currency(t) { S.backend.updateHousehold(S.hid, { currency: t.value }).catch((e) => toast(friendly(e))); },
  myname(t) {
    const v = t.value.trim().slice(0, 30);
    if (!v) return;
    store.set('myName', v);
    S.backend.updateHousehold(S.hid, { [`memberNames.${S.backend.uid}`]: v }).catch((e) => toast(friendly(e)));
  },
};

const SUBMITS = {
  async create(f) {
    const fd = new FormData(f);
    const myName = String(fd.get('myName')).trim().slice(0, 30);
    const name = String(fd.get('name') || '').trim().slice(0, 40) || 'Our Home';
    const currency = String(fd.get('currency') || 'INR');
    if (!myName) return;
    const hid = newCode();
    S.busy = true; render();
    try {
      await S.backend.createHousehold(hid, { name, currency, myName });
      store.set('myName', myName); store.set(hidKey(), hid);
      S.busy = false; S.tab = 'settings';
      openHousehold(hid);
      toast('Household created. Share the code with your partner.');
    } catch (err) { S.busy = false; render(); toast(friendly(err)); }
  },
  async join(f) {
    const fd = new FormData(f);
    const hid = normCode(fd.get('code'));
    const myName = String(fd.get('myName')).trim().slice(0, 30);
    if (hid.length < 19) { toast('That code looks too short. It has 16 letters and numbers.'); return; }
    if (!myName) return;
    S.busy = true; render();
    try {
      await S.backend.joinHousehold(hid, myName);
      store.set('myName', myName); store.set(hidKey(), hid);
      S.busy = false; S.joinPrefill = '';
      if (location.search) history.replaceState(null, '', location.pathname);
      openHousehold(hid);
      toast('Joined. You now share one expense list.');
    } catch (err) { S.busy = false; render(); toast(friendly(err)); }
  },
};

appEl.addEventListener('click', (e) => {
  const t = e.target.closest('[data-act]');
  if (t && appEl.contains(t)) ACTIONS[t.dataset.act]?.(t, e);
});
appEl.addEventListener('change', (e) => {
  const t = e.target.closest('[data-change]');
  if (t) CHANGES[t.dataset.change]?.(t);
});
appEl.addEventListener('submit', (e) => {
  e.preventDefault();
  SUBMITS[e.target.dataset.submit]?.(e.target);
});
window.addEventListener('online', () => S.screen === 'main' && render());
window.addEventListener('offline', () => S.screen === 'main' && render());

// ---------------------------------------------------------------- add / edit sheet
const sheetRoot = $('#sheet-root');
let editing = null;

function defaultDate() {
  return S.month === monthOf(todayStr()) ? todayStr() : `${S.month}-01`;
}

function openSheet(exp) {
  editing = exp;
  const ps = people();
  const me = S.backend.uid;
  const payer = exp
    ? (ps.find((p) => p.uid === exp.paidBy) || ps.find((p) => p.name === exp.paidByName) || ps[0])
    : (ps.find((p) => p.uid === me) || ps[0]);
  const cat = exp?.category || 'groceries';
  sheetRoot.innerHTML = `
  <div class="backdrop" data-sheet="close"></div>
  <form class="sheet" role="dialog" aria-modal="true" aria-label="${exp ? 'Edit expense' : 'Add expense'}">
    <div class="sheet-head">
      <button type="button" class="link" data-sheet="close">Cancel</button>
      <h2>${exp ? 'Edit expense' : 'Add expense'}</h2>
      <button type="submit" class="link strong">Save</button>
    </div>
    <label class="amount-field"><span>${esc(currencySymbol())}</span>
      <input id="f-amount" name="amount" inputmode="decimal" placeholder="0" autocomplete="off" value="${exp ? esc(exp.amount) : ''}" aria-label="Amount">
    </label>
    <div class="field-label">Category</div>
    <div class="cats">${CATEGORIES.map((c) => `<label class="cat"><input type="radio" name="category" value="${c.id}" ${cat === c.id ? 'checked' : ''}><span><i>${c.icon}</i>${esc(c.label)}</span></label>`).join('')}</div>
    ${ps.length > 1
      ? `<div class="field-label">Paid by</div><div class="seg">${ps.map((p) => `<label><input type="radio" name="payer" value="${esc(p.uid)}" ${p.uid === payer?.uid ? 'checked' : ''}><span>${esc(p.name)}</span></label>`).join('')}</div>`
      : `<input type="hidden" name="payer" value="${esc(payer?.uid || me)}">`}
    <label>Date<input type="date" name="date" required value="${esc(exp?.date || defaultDate())}" max="${todayStr()}"></label>
    <label>Note<input name="note" maxlength="120" placeholder="Optional, e.g. electricity bill" value="${esc(exp?.note || '')}"></label>
    <button type="submit" class="btn primary">${exp ? 'Save changes' : 'Add expense'}</button>
    ${exp ? '<button type="button" class="btn danger" data-sheet="delete">Delete expense</button>' : ''}
  </form>`;
  document.body.classList.add('sheet-open');
  sheetRoot.classList.add('open');
  if (!exp) $('#f-amount').focus(); // same tick as the tap, so iOS opens the keyboard
}

function closeSheet() {
  sheetRoot.classList.remove('open');
  document.body.classList.remove('sheet-open');
  editing = null;
  setTimeout(() => { if (!sheetRoot.classList.contains('open')) sheetRoot.innerHTML = ''; }, 250);
}

sheetRoot.addEventListener('click', (e) => {
  const t = e.target.closest('[data-sheet]');
  if (!t) return;
  if (t.dataset.sheet === 'close') closeSheet();
  if (t.dataset.sheet === 'delete' && editing) {
    if (!confirm('Delete this expense for both of you?')) return;
    S.backend.deleteExpense(S.hid, editing.id).catch((err) => toast(friendly(err)));
    closeSheet(); toast('Deleted');
  }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheetRoot.classList.contains('open')) closeSheet(); });

sheetRoot.addEventListener('submit', (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const amount = Math.round(parseFloat(String(fd.get('amount') || '').replace(/[^0-9.]/g, '')) * 100) / 100;
  if (!(amount > 0)) { toast('Enter an amount'); $('#f-amount').focus(); return; }
  const payerUid = String(fd.get('payer') || S.backend.uid);
  const payer = people().find((p) => p.uid === payerUid);
  const data = {
    amount,
    category: String(fd.get('category') || 'other'),
    date: String(fd.get('date') || todayStr()),
    note: String(fd.get('note') || '').trim().slice(0, 120),
    paidBy: payerUid,
    paidByName: payer?.name || '',
  };
  const op = editing
    ? S.backend.updateExpense(S.hid, editing.id, data)
    : S.backend.addExpense(S.hid, { ...data, ts: Date.now() });
  op.catch((err) => toast(friendly(err)));
  toast(editing ? 'Saved' : 'Added');
  closeSheet();
  if (monthOf(data.date) !== S.month) { S.month = monthOf(data.date); subscribeExpenses(); }
  render();
});

// ---------------------------------------------------------------- start
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
boot();
