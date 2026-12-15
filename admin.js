'use strict';
const $ = (s, r = document) => r.querySelector(s);
const inCat = (p, c) => p.category === c || (p.alsoIn || []).includes(c);
const CATS = { pc: 'PC', root: 'Root', nonroot: 'Non Root', iphone: 'iPhone' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rid = () => 'p' + Math.random().toString(36).slice(2, 9);

const SCHEMA = [
  { title: 'Hero Section (top of the site)', fields: [
    ['offer', 'Offer banner — leave empty to hide', 'text', 'e.g. 31 December – 1 January, 40% discount on all panels'],
    ['greeting', 'Short greeting text', 'text'],
    ['heroTitle', 'Main title', 'text'],
    ['typing', 'Typing animation text — one per line', 'lines'],
    ['heroDescription', 'Description', 'textarea'],
  ] },
  { title: 'Contact & Button Links', fields: [
    ['discord', 'Discord', 'url'], ['whatsapp', 'WhatsApp', 'url'], ['telegram', 'Telegram', 'url'],
    ['facebook', 'Facebook', 'url'], ['freePanel', '"Free Panel" button link', 'url'],
  ] },
  { title: 'Stats, Footer & Tab Title', fields: [
    ['statApps', 'Applications', 'text'], ['statCustomers', 'Happy Customers', 'text'], ['statSupport', 'Support', 'text'],
    ['footerCopy', 'Footer copyright text', 'text'], ['siteTitle', 'Browser tab title', 'text'],
  ] },
];

let state = null, dirty = false, filter = 'all', pq = '';
const openIds = new Set();
const byId = (id) => state.products.find((p) => p.id === id);

/* ---------- helpers ---------- */
async function api(method, url, body) {
  const res = await fetch('/api/admin' + url, {
    method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && url !== '/login') showLogin();
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}
let tt;
function toast(msg, kind = 'good') {
  const t = $('#toast'); t.textContent = msg; t.className = 'toast show ' + kind;
  clearTimeout(tt); tt = setTimeout(() => (t.className = 'toast'), 4000);
}
function markDirty(v = true) {
  dirty = v;
  $('#save').disabled = !v;
  $('#saveMsg').textContent = v ? 'You have unsaved changes' : 'No changes';
  $('#savebar').classList.toggle('dirty', v);
}
addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

function showLogin() { $('#app').classList.add('hidden'); $('#login').classList.remove('hidden'); }
function showApp() { $('#login').classList.add('hidden'); $('#app').classList.remove('hidden'); }

/* ---------- products ---------- */
function renderFilter() {
  const count = (c) => state.products.filter((p) => c === 'all' || inCat(p, c)).length;
  $('#filter').innerHTML = [['all', 'All'], ...Object.entries(CATS)].map(([k, v]) =>
    `<button class="chip${filter === k ? ' active' : ''}" data-cat="${k}">${v} (${count(k)})</button>`).join('');
}

const CAT_ICON = {
  pc: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  root: '<circle cx="8" cy="15" r="4"/><path d="m10.8 12.2 8.7-8.7M16 7l3 3M14 9l2 2"/>',
  nonroot: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 5.5h3M11 18.5h2"/>',
  iphone: '<path fill="currentColor" stroke="none" d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/>',
};
const catIcon = (c) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${CAT_ICON[c] || ''}</svg>`;
const sw = (f, checked, title, desc, cls = '') => `<label class="switch${cls}"><input type="checkbox" data-f="${f}"${checked ? ' checked' : ''}><span class="track"></span><span class="stxt"><b>${title}</b><small>${desc}</small></span></label>`;

function productHTML(p) {
  const opts = (obj, cur) => Object.entries(obj).map(([k, v]) => `<option value="${k}"${cur === k ? ' selected' : ''}>${v}</option>`).join('');
  const coming = p.type === 'coming';
  const others = Object.entries(CATS).filter(([k]) => k !== p.category);
  return `<details class="item${p.visible ? '' : ' is-off'}" data-id="${esc(p.id)}"${openIds.has(p.id) ? ' open' : ''}>
    <summary>
      <span class="cicon">${catIcon(p.category)}</span>
      <b>${esc(p.title) || '(Untitled)'}</b>
      <span class="tags">
        <span class="tag">${[p.category, ...(p.alsoIn || [])].map((c) => CATS[c]).join(' + ')}</span>
        ${coming ? '<span class="tag">Coming Soon</span>' : ''}
        ${p.highlight ? '<span class="tag gold">★ Highlighted</span>' : ''}
        ${!coming && p.inStock === false ? '<span class="tag off">Out of Stock</span>' : ''}
        ${p.visible ? '' : '<span class="tag off">Hidden</span>'}
      </span>
    </summary>
    <div class="body">
      <section class="sec">
        <h4>Basic info</h4>
        <div class="grid2">
          <label>Name <input data-f="title" value="${esc(p.title)}" maxlength="80" placeholder="Product name"></label>
          <label>Main category <select data-f="category">${opts(CATS, p.category)}</select></label>
          <label class="full">Description <textarea data-f="description" maxlength="300" placeholder="Short description shown on the card">${esc(p.description)}</textarea></label>
          <label>Card type <select data-f="type">${opts({ product: 'Regular product (with prices)', coming: 'Coming Soon card' }, p.type)}</select></label>
          <label${coming ? ' class="hidden"' : ''}>YouTube video link <small>(optional)</small>
            <input data-f="video" type="url" inputmode="url" autocapitalize="none" value="${p.video ? 'https://www.youtube.com/watch?v=' + esc(p.video) : ''}" placeholder="https://www.youtube.com/watch?v=..."></label>
        </div>
      </section>
      <section class="sec">
        <h4>Display &amp; availability</h4>
        <div class="switches">
          ${sw('visible', p.visible, 'Show on site', 'Turn off to hide this card from the website')}
          ${sw('inStock', p.inStock !== false, 'In stock', 'Off = "Out of Stock" badge, Buy button disabled', coming ? ' hidden' : '')}
          ${sw('highlight', p.highlight, 'Golden border', 'Make this card stand out', coming ? ' hidden' : '')}
        </div>
        <div class="also-in">
          <div class="also-top">
            <div class="also-h"><b>Also show in other tabs</b><small>This card will appear under the selected tabs too</small></div>
            <div class="also-btns">
              <button type="button" class="btn sm" data-act="also-all">Select all</button>
              <button type="button" class="btn sm" data-act="also-none">Clear</button>
            </div>
          </div>
          <div class="pills">${others.map(([k, v]) =>
            `<label class="pill"><input type="checkbox" data-f="alsoIn" data-cat="${k}"${(p.alsoIn || []).includes(k) ? ' checked' : ''}><span>${catIcon(k)}${v}</span></label>`).join('')}</div>
        </div>
      </section>
      <div class="actions foot">
        <button class="btn danger" data-act="del">Delete product</button>
      </div>
    </div></details>`;
}

function renderTabMeta() {
  const set = (id, t) => { const el = $('#' + id); if (el) el.textContent = t; };
  set('m-products-1', `Total: ${state.products.length}`);
  set('m-products-2', `Visible: ${state.products.filter((p) => p.visible).length}`);
  const sell = state.products.filter((p) => p.type !== 'coming');
  set('m-prices-1', `Products: ${sell.length}`);
  set('m-prices-2', `Plans: ${sell.reduce((n, p) => n + p.prices.length, 0)}`);
}

function renderList() {
  renderTabMeta();
  renderFilter();
  const items = state.products.filter((p) => (filter === 'all' || inCat(p, filter)) && (!pq || (p.title || '').toLowerCase().includes(pq)));
  $('#list').innerHTML = items.map(productHTML).join('') || `<div class="empty">${pq ? 'No product matches your search.' : 'There are no products in this category.'}</div>`;
  renderPrices();
}

const list = $('#list');
list.addEventListener('input', (e) => {
  const el = e.target, art = el.closest('.item'); if (!art) return;
  const p = byId(art.dataset.id);
  if (el.dataset.f && el.type !== 'checkbox') {
    p[el.dataset.f] = el.value;
    if (el.dataset.f === 'title') art.querySelector('summary > b').textContent = el.value || '(Untitled)';
  } else return;
  markDirty();
});
list.addEventListener('change', (e) => {
  const el = e.target, art = el.closest('.item');
  if (!art || !['category', 'type', 'visible', 'highlight', 'inStock', 'alsoIn'].includes(el.dataset.f)) return;
  const prod = byId(art.dataset.id);
  if (el.dataset.f === 'alsoIn') {
    const set = new Set(prod.alsoIn || []);
    el.checked ? set.add(el.dataset.cat) : set.delete(el.dataset.cat);
    prod.alsoIn = [...set];
  } else {
    prod[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value;
    if (el.dataset.f === 'category') prod.alsoIn = (prod.alsoIn || []).filter((c) => c !== prod.category);
  }
  markDirty(); renderList();
});
list.addEventListener('toggle', (e) => {
  const art = e.target; if (!art.classList?.contains('item')) return;
  art.open ? openIds.add(art.dataset.id) : openIds.delete(art.dataset.id);
}, true);
list.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  e.preventDefault();
  const id = b.closest('.item').dataset.id;
  const i = state.products.findIndex((p) => p.id === id), p = state.products[i];
  const act = b.dataset.act;
  if (act === 'also-all') p.alsoIn = Object.keys(CATS).filter((k) => k !== p.category);
  else if (act === 'also-none') p.alsoIn = [];
  else if (act === 'del') {
    if (!confirm(`Delete "${p.title || 'Untitled'}"?`)) return;
    state.products.splice(i, 1);
  }
  markDirty(); renderList();
});
$('#filter').addEventListener('click', (e) => {
  const c = e.target.closest('[data-cat]'); if (!c) return;
  filter = c.dataset.cat; renderList();
});
$('#productSearch').addEventListener('input', (e) => { pq = e.target.value.trim().toLowerCase(); renderList(); });
$('#addProduct').onclick = () => {
  const p = { id: rid(), type: 'product', category: filter === 'all' ? 'pc' : filter, alsoIn: [], title: '', description: '',
    video: '', prices: [{ duration: '1 Month', price: '', link: '', card: true }], highlight: false, visible: true, inStock: true };
  state.products.push(p); openIds.add(p.id); markDirty(); renderList();
  const art = $(`.item[data-id="${p.id}"]`); art.scrollIntoView({ block: 'center' }); $('input', art).focus();
};

/* ---------- prices tab ---------- */
let pfilter = 'all';
const priceOpen = new Set();
function priceHTML(p) {
  const rows = p.prices.map((x, i) => `<div class="prow" data-i="${i}">
      <label><span class="plabel">Duration</span><input data-pf="duration" value="${esc(x.duration)}" placeholder="1 Month" maxlength="30"></label>
      <label><span class="plabel">Price</span><input data-pf="price" value="${esc(x.price)}" placeholder="600 Tk" maxlength="30"></label>
      <label><span class="plabel">Payment link (optional)</span><input data-pf="link" type="url" inputmode="url" autocapitalize="none" value="${esc(x.link)}" placeholder="https://... (leave empty if none)" maxlength="500"></label>
      <label class="check pcheck" title="Show on card?"><input type="checkbox" data-pf="card"${x.card !== false ? ' checked' : ''}><span class="plabel">Show on card</span></label>
      <button class="btn danger" data-act="del-price" title="Delete">✕<span class="plabel"> Remove</span></button></div>`).join('');
  return `<details class="item" data-id="${esc(p.id)}"${priceOpen.has(p.id) ? ' open' : ''}>
    <summary>
      <span class="cicon">${catIcon(p.category)}</span>
      <b>${esc(p.title) || '(Untitled)'}</b>
      <span class="tags"><span class="tag">${CATS[p.category]}</span>
      <span class="tag">${p.prices.length} plan${p.prices.length === 1 ? '' : 's'}</span>
      ${p.inStock === false ? '<span class="tag off">Out of Stock</span>' : ''}
      ${p.visible ? '' : '<span class="tag off">Hidden</span>'}</span>
    </summary>
    <div class="body"><div class="prices">
      <div class="prow phead"><span>Duration</span><span>Price</span><span>Payment Link (optional)</span><span>Show on card?</span><span></span></div>
      ${rows}
      ${p.prices.length < 12 ? '<div><button class="btn" data-act="add-price">+ Add price</button></div>' : ''}
      <span class="hint">If "Show on card" is unchecked, that plan appears only in the "Select Plan" popup and not on the main card. If a payment link is provided, clicking Buy Now opens the "Select Plan" popup. Clicking the ✕ button next to a plan will delete that plan.</span>
    </div></div></details>`;
}
function renderPrices() {
  const sell = state.products.filter((p) => p.type !== 'coming');
  const count = (c) => sell.filter((p) => c === 'all' || inCat(p, c)).length;
  $('#priceFilter').innerHTML = [['all', 'All'], ...Object.entries(CATS)].map(([k, v]) =>
    `<button class="chip${pfilter === k ? ' active' : ''}" data-cat="${k}">${v} (${count(k)})</button>`).join('');
  const items = sell.filter((p) => pfilter === 'all' || inCat(p, pfilter));
  $('#priceList').innerHTML = items.map(priceHTML).join('') || '<div class="empty">There are no products with prices in this category.</div>';
}
const priceList = $('#priceList');
priceList.addEventListener('input', (e) => {
  const el = e.target, art = el.closest('.item'); if (!art || !el.dataset.pf) return;
  byId(art.dataset.id).prices[+el.closest('.prow').dataset.i][el.dataset.pf] = el.type === 'checkbox' ? el.checked : el.value;
  markDirty();
});
priceList.addEventListener('toggle', (e) => {
  const art = e.target; if (!art.classList?.contains('item')) return;
  art.open ? priceOpen.add(art.dataset.id) : priceOpen.delete(art.dataset.id);
}, true);
priceList.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  e.preventDefault();
  const p = byId(b.closest('.item').dataset.id);
  if (b.dataset.act === 'add-price') p.prices.push({ duration: '', price: '', link: '', card: true });
  else if (b.dataset.act === 'del-price') p.prices.splice(+b.closest('.prow').dataset.i, 1);
  markDirty(); renderPrices(); renderTabMeta();
});
$('#priceFilter').addEventListener('click', (e) => {
  const c = e.target.closest('[data-cat]'); if (!c) return;
  pfilter = c.dataset.cat; renderPrices();
});

/* ---------- settings ---------- */
function renderSettings() {
  $('#settingsForm').innerHTML = SCHEMA.map((g) => `<div class="group"><h3>${g.title}</h3><div class="grid2">
    ${g.fields.map(([k, label, type, hint]) => {
      const v = type === 'lines' ? (state.settings[k] || []).join('\n') : state.settings[k] || '';
      const input = type === 'textarea' || type === 'lines'
        ? `<textarea data-s="${k}" rows="${type === 'lines' ? 5 : 3}">${esc(v)}</textarea>`
        : `<input data-s="${k}" value="${esc(v)}"${type === 'url' ? ' type="url" inputmode="url" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="https://..."' : ''}>`;
      return `<label class="${type === 'text' || type === 'url' ? '' : 'full'}">${label}${input}${hint ? `<span class="hint">${hint}</span>` : ''}</label>`;
    }).join('')}</div></div>`).join('');
}
$('#settingsForm').addEventListener('input', (e) => {
  const k = e.target.dataset.s; if (!k) return;
  state.settings[k] = k === 'typing' ? e.target.value.split('\n') : e.target.value;
  markDirty();
});

/* ---------- users (email + IP) ---------- */
let users = [];
const fmtDate = (d) => { const x = new Date(d); return isNaN(x) ? '—' : x.toLocaleString([], { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); };
function ipHTML(label, ip) {
  if (!ip) return `<div class="uip"><span class="ulabel">${label}</span><span class="uno">not recorded</span></div>`;
  return `<div class="uip"><span class="ulabel">${label}</span><code>${esc(ip)}</code>
    <button class="btn copy" data-copy="${esc(ip)}" title="Copy IP">Copy</button></div>`;
}
function renderUsers() {
  const q = ($('#userSearch').value || '').trim().toLowerCase();
  const items = users.filter((u) => !q || [u.email, u.name, u.ip, u.lastIp].some((v) => String(v || '').toLowerCase().includes(q)));
  const set = (id, t) => { const el = $('#' + id); if (el) el.textContent = t; };
  set('m-users-1', `Total: ${users.length}`);
  $('#userList').innerHTML = items.map((u) => {
    const pic = /^https:\/\//.test(u.picture || '') ? `<img class="uav" src="${esc(u.picture)}" alt="" referrerpolicy="no-referrer">` : '<span class="uav"></span>';
    return `<div class="urow">${pic}
      <div class="uinfo">
        <b>${esc(u.name) || '(no name)'}</b>
        <span class="uemail">${esc(u.email)} <button class="btn copy" data-copy="${esc(u.email)}" title="Copy email">Copy</button></span>
        <span class="udate">Joined: ${fmtDate(u.created)} · Last login: ${fmtDate(u.lastLogin)}</span>
      </div>
      <div class="uips">${ipHTML('Signup IP', u.ip)}${u.lastIp && u.lastIp !== u.ip ? ipHTML('Last IP', u.lastIp) : ''}</div>
    </div>`;
  }).join('') || `<p class="hint">${users.length ? 'No match found.' : 'No one has created an account yet.'}</p>`;
}
async function loadUsers() {
  try { users = await api('GET', '/users'); renderUsers(); }
  catch (err) { toast(err.message, 'bad'); }
}
function copyText(text) {
  const fallback = () => {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch {}
    ta.remove(); return ok;
  };
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).then(() => true, fallback);
  return Promise.resolve(fallback());
}
$('#userList').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-copy]'); if (!b) return;
  const ok = await copyText(b.dataset.copy);
  if (ok) { const old = b.textContent; b.textContent = 'Copied ✓'; b.classList.add('done'); setTimeout(() => { b.textContent = old; b.classList.remove('done'); }, 1500); }
  else toast('Could not copy', 'bad');
});
$('#userSearch').addEventListener('input', renderUsers);
$('#userRefresh').onclick = loadUsers;

/* ---------- save / tabs / account ---------- */
$('#save').onclick = async () => {
  $('#save').disabled = true;
  try {
    state = await api('PUT', '/data', state);
    markDirty(false); renderList(); renderSettings();
    toast('Saved ✓ — refresh the site to see the new content');
  } catch (err) { $('#save').disabled = false; toast(err.message, 'bad'); }
};
$('#tabs').addEventListener('click', (e) => {
  const t = e.target.closest('[data-tab]'); if (!t) return;
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b === t));
  for (const n of ['products', 'prices', 'settings', 'users']) $('#tab-' + n).classList.toggle('hidden', n !== t.dataset.tab);
  if (t.dataset.tab === 'users') loadUsers();
});

/* ---------- login / boot ---------- */
async function boot() {
  try {
    await api('GET', '/me');
    state = await api('GET', '/data');
    renderList(); renderSettings(); markDirty(false); showApp(); loadUsers();
  } catch { showLogin(); }
}
$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target; $('#loginErr').textContent = '';
  try {
    await api('POST', '/login', { username: f.username.value, password: f.password.value });
    f.password.value = ''; boot();
  } catch (err) { $('#loginErr').textContent = err.message; }
});
$('#logout').onclick = async () => {
  if (dirty && !confirm('Unsaved changes will be lost. Log out anyway?')) return;
  markDirty(false); await api('POST', '/logout', {}).catch(() => {}); showLogin();
};
boot();