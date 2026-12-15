'use strict';
const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const net = require('net');

/* ---------------- .env ---------------- */
// On Netlify a startup problem must not kill the process silently: throw so the function can report it.
function fatal() { if (process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT) throw new Error('Server config error (check Netlify environment variables: ADMIN_PASSWORD, ADMIN_IP)'); process.exit(1); }
// On Netlify (serverless) there is no .env file: settings come from the site's Environment variables,
// and the read-only app files live under LAMBDA_TASK_ROOT.
const SERVERLESS = !!(process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT || process.env.NETLIFY);
const APP_DIR = process.env.LAMBDA_TASK_ROOT || __dirname;
const ENV_FILE = path.join(__dirname, '.env');
function loadEnv() {
  if (!fs.existsSync(ENV_FILE)) { // first run: create .env with a random password
    const pw = crypto.randomBytes(9).toString('base64url');
    fs.writeFileSync(ENV_FILE, [
      '# অ্যাডমিন লগইনের তথ্য। এই ফাইল বদলালে সার্ভার রিস্টার্ট করুন।',
      'ADMIN_USER=admin', `ADMIN_PASSWORD=${pw}`,
      '# লগইন সেশন সাইন করার গোপন কী (বদলালে সবাই লগআউট হবে)',
      `SESSION_SECRET=${crypto.randomBytes(32).toString('hex')}`,
      'PORT=3000',
      '# Nginx/Cloudflare ইত্যাদি প্রক্সির পেছনে চালালে 1 দিন (নইলে সব ভিজিটরের IP এক দেখাবে)',
      'TRUST_PROXY=',
      '# শুধু এই IP গুলো থেকে অ্যাডমিন লগইন/প্যানেল খুলবে। একাধিক হলে কমা দিয়ে লিখুন (রেঞ্জও চলবে)। ফাঁকা = সব IP থেকে খুলবে',
      'ADMIN_IP=',
      '# Google লগইন: console.cloud.google.com থেকে পাওয়া OAuth Client ID (xxxx.apps.googleusercontent.com)',
      'GOOGLE_CLIENT_ID=', ''].join('\n'), { mode: 0o600 });
    console.log(`\n.env ফাইল তৈরি হয়েছে। অ্যাডমিন: admin / ${pw}\n(পাসওয়ার্ড বদলাতে .env ফাইল এডিট করে রিস্টার্ট দিন)\n`);
  }
  for (const line of fs.readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)) {
    if (line.trim().startsWith('#')) continue;
    const m = line.match(/^\s*([A-Za-z_]\w*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    const v = /^(["']).*\1$/.test(m[2]) ? m[2].slice(1, -1) : m[2];
    if (!(m[1] in process.env)) process.env[m[1]] = v; // real environment variables win
  }
}
if (!SERVERLESS) loadEnv();

const PORT = process.env.PORT || 3000;
const DATA = process.env.PZ_DATA_DIR || __dirname; // সব ফাইল একই ফোল্ডারে (Netlify-তে /tmp, আসল ডাটা Netlify Blobs-এ)
const DB_FILE = path.join(DATA, 'db.json');
const COOKIE = 'pz_admin';
const USER_COOKIE = 'pz_user';
const USER_SESSION_MS = 30 * 24 * 3600 * 1000;
const USERS_FILE = path.join(DATA, 'users.json');
const GOOGLE_CLIENT_ID = (process.env.GOOGLE_CLIENT_ID || '').trim();
const SESSION_MS = 7 * 24 * 3600 * 1000;
const CATEGORIES = ['pc', 'root', 'nonroot', 'iphone'];

/* ---------------- storage ---------------- */
const readJSON = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
function writeJSON(f, obj) {
  const tmp = f + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
  fs.renameSync(tmp, f); // atomic: a crash never leaves a half-written file
}
fs.mkdirSync(DATA, { recursive: true });
if (!fs.existsSync(DB_FILE)) {
  const initial = [path.join(APP_DIR, 'db.json'), path.join(APP_DIR, 'db.seed.json')].find((f) => f !== DB_FILE && fs.existsSync(f));
  fs.copyFileSync(initial || path.join(APP_DIR, 'db.seed.json'), DB_FILE);
}

/* ---------------- site users (Google login) ---------------- */
let users = {}; // sub -> { sub, email, name, picture, created, lastLogin }
try { if (fs.existsSync(USERS_FILE)) users = readJSON(USERS_FILE); } catch (e) { console.error('users.json পড়া যায়নি:', e.message); }
if (!GOOGLE_CLIENT_ID) console.warn('সতর্কতা: .env-এ GOOGLE_CLIENT_ID নেই — ভিজিটররা লগইন করতে পারবে না, শুধু Home দেখবে।');

/* ---------------- admin account (from .env) & session secret ---------------- */
if (!process.env.ADMIN_PASSWORD) {
  console.error('ত্রুটি: .env ফাইলে ADMIN_PASSWORD দেওয়া নেই। দিয়ে আবার চালান।');
  fatal();
}
if (process.env.ADMIN_PASSWORD.length < 8) console.warn('সতর্কতা: ADMIN_PASSWORD কমপক্ষে ৮ অক্ষরের দিন।');
if (!process.env.SESSION_SECRET) console.warn('সতর্কতা: .env-এ SESSION_SECRET নেই — রিস্টার্ট দিলে সবাই লগআউট হবে।');
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 64).toString('hex');
const salt = crypto.randomBytes(16).toString('hex');
const admin = {
  user: process.env.ADMIN_USER || 'admin', salt, hash: hashPw(process.env.ADMIN_PASSWORD, salt),
  // changes whenever the user/password in .env changes, so old sessions stop working
  v: crypto.createHash('sha256').update(`${process.env.ADMIN_USER}\0${process.env.ADMIN_PASSWORD}\0${SECRET}`).digest('hex').slice(0, 16),
};

const hmac = (b) => crypto.createHmac('sha256', SECRET).update(b).digest('base64url');
function makeToken() {
  const b = Buffer.from(JSON.stringify({ exp: Date.now() + SESSION_MS, v: admin.v })).toString('base64url');
  return `${b}.${hmac(b)}`;
}
function readToken(tok) {
  if (!tok || !tok.includes('.')) return false;
  const [b, s] = tok.split('.');
  const want = hmac(b);
  if (s.length !== want.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(want))) return false;
  try {
    const p = JSON.parse(Buffer.from(b, 'base64url').toString());
    return p.exp > Date.now() && p.v === admin.v;
  } catch { return false; }
}
const getCookie = (req, name) =>
  (req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).find(([k]) => k === name)?.[1];
function setSession(req, res, token, maxAge = SESSION_MS / 1000) {
  res.setHeader('Set-Cookie',
    `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${req.secure ? '; Secure' : ''}`);
}

/* ---- user session (separate from the admin session) ---- */
function makeUserToken(sub) {
  const b = Buffer.from(JSON.stringify({ s: sub, exp: Date.now() + USER_SESSION_MS })).toString('base64url');
  return `${b}.${hmac(b)}`;
}
function getUser(req) {
  const tok = getCookie(req, USER_COOKIE);
  if (!tok || !tok.includes('.')) return null;
  const [b, sig] = tok.split('.');
  const want = hmac(b);
  if (!sig || sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  try {
    const p = JSON.parse(Buffer.from(b, 'base64url').toString());
    return p.exp > Date.now() ? (users[p.s] || null) : null;
  } catch { return null; }
}
function setUserCookie(req, res, token, maxAge = USER_SESSION_MS / 1000) {
  res.setHeader('Set-Cookie',
    `${USER_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${req.secure ? '; Secure' : ''}`);
}
async function verifyGoogle(idToken) {
  if (!GOOGLE_CLIENT_ID || typeof idToken !== 'string' || idToken.length > 4000) return null;
  const r = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken),
    { signal: AbortSignal.timeout(8000) });
  if (!r.ok) return null;
  const t = await r.json();
  if (t.aud !== GOOGLE_CLIENT_ID) return null; // token must be issued for OUR site
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(t.iss)) return null;
  if (String(t.email_verified) !== 'true' || !t.email || !t.sub) return null;
  if (Number(t.exp) * 1000 < Date.now()) return null;
  return { sub: String(t.sub), email: String(t.email).toLowerCase(), name: String(t.name || t.email.split('@')[0]), picture: String(t.picture || '') };
}
const authHits = new Map(); // ip -> { n, reset }
function authLimited(ip) {
  const now = Date.now();
  const a = authHits.get(ip);
  if (!a || a.reset < now) { authHits.set(ip, { n: 1, reset: now + 10 * 60 * 1000 }); return false; }
  return ++a.n > 30;
}

/* ---------------- login rate limit ---------------- */
const attempts = new Map(); // ip -> { n, until }
const locked = (ip) => (attempts.get(ip)?.until || 0) > Date.now();
function fail(ip) {
  const a = attempts.get(ip) || { n: 0, until: 0 };
  a.n += 1;
  if (a.n >= 5) { a.n = 0; a.until = Date.now() + 15 * 60 * 1000; }
  attempts.set(ip, a);
}

/* ---------------- IP blocking ---------------- */
const normIp = (ip) => String(ip || '').trim().replace(/^::ffff:/i, '');
// accepts "1.2.3.4", "2001:db8::1", or a range like "1.2.3.0/24"
function parseIpEntry(v) {
  v = normIp(v);
  const [addr, bits, extra] = v.split('/');
  const fam = net.isIP(addr);
  if (!fam || extra !== undefined) return null;
  if (bits === undefined) return { addr, fam, text: v };
  const n = Number(bits);
  if (!/^\d{1,3}$/.test(bits) || n > (fam === 4 ? 32 : 128)) return null;
  return { addr, fam, bits: n, text: v };
}
let blockList = new net.BlockList();
function rebuildBlockList(entries) {
  const bl = new net.BlockList();
  for (const e of entries || []) {
    const p = parseIpEntry(e.ip);
    if (!p) continue;
    if (p.bits === undefined) bl.addAddress(p.addr, p.fam === 4 ? 'ipv4' : 'ipv6');
    else bl.addSubnet(p.addr, p.bits, p.fam === 4 ? 'ipv4' : 'ipv6');
  }
  blockList = bl;
}
function isBlocked(ip) {
  const addr = normIp(ip), fam = net.isIP(addr);
  return fam ? blockList.check(addr, fam === 4 ? 'ipv4' : 'ipv6') : false;
}
rebuildBlockList(readJSON(DB_FILE).blockedIps);

/* ---------------- admin IP allow-list (ADMIN_IP in .env) ---------------- */
// e.g. ADMIN_IP=103.12.34.56   or   ADMIN_IP=103.12.34.56, 2001:db8::1, 192.168.0.0/24
let adminAllow = null; // null = no restriction
{
  const raw = String(process.env.ADMIN_IP || '').split(/[\s,;]+/).filter(Boolean);
  if (raw.length) {
    const bl = new net.BlockList(); const bad = [];
    for (const v of raw) {
      const p = parseIpEntry(v);
      if (!p) { bad.push(v); continue; }
      if (p.bits === undefined) bl.addAddress(p.addr, p.fam === 4 ? 'ipv4' : 'ipv6');
      else bl.addSubnet(p.addr, p.bits, p.fam === 4 ? 'ipv4' : 'ipv6');
    }
    if (bad.length) {
      console.error(`ত্রুটি: .env-এর ADMIN_IP-তে ভুল IP আছে: ${bad.join(', ')}`);
      fatal();
    }
    adminAllow = bl;
    console.log(`অ্যাডমিন শুধু এই IP থেকে খুলবে: ${raw.join(', ')}`);
  } else {
    console.warn('সতর্কতা: .env-এ ADMIN_IP নেই — যেকোনো IP থেকে অ্যাডমিন লগইন করা যাবে।');
  }
}
const adminIpAllowed = (ip) => {
  if (!adminAllow) return true;
  const addr = normIp(ip), fam = net.isIP(addr);
  return fam ? adminAllow.check(addr, fam === 4 ? 'ipv4' : 'ipv6') : false;
};

/* ---------------- validation ---------------- */
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const ytId = (v) => {
  v = String(v || '').trim();
  if (!v) return '';
  const m = v.match(/(?:youtu\.be\/|[?&]v=|embed\/|shorts\/)([\w-]{4,20})/);
  if (m) return m[1];
  return /^[\w-]{4,20}$/.test(v) ? v : null;
};

function validate(body) {
  const errors = [];
  const s = body?.settings || {};
  const url = (key, label) => {
    const v = str(s[key], 500);
    if (v && !/^https?:\/\//i.test(v)) errors.push(`${label}: লিংক http:// বা https:// দিয়ে শুরু হতে হবে`);
    return v;
  };
  const typing = (Array.isArray(s.typing) ? s.typing : String(s.typing || '').split('\n'))
    .map((x) => str(x, 80)).filter(Boolean).slice(0, 12);
  const settings = {
    siteTitle: str(s.siteTitle, 100), offer: str(s.offer, 160), greeting: str(s.greeting, 60),
    heroTitle: str(s.heroTitle, 80), typing, heroDescription: str(s.heroDescription, 500),
    statApps: str(s.statApps, 20), statCustomers: str(s.statCustomers, 20), statSupport: str(s.statSupport, 20),
    footerCopy: str(s.footerCopy, 160),
    discord: url('discord', 'Discord'), whatsapp: url('whatsapp', 'WhatsApp'), telegram: url('telegram', 'Telegram'),
    facebook: url('facebook', 'Facebook'), freePanel: url('freePanel', 'Free Panel'),
    onlineBuy: url('onlineBuy', 'Online Buy'),
  };

  const list = Array.isArray(body?.products) ? body.products : [];
  if (list.length > 100) errors.push('সর্বোচ্চ ১০০টি প্রোডাক্ট রাখা যাবে');
  const ids = new Set();
  const products = list.slice(0, 100).map((p, i) => {
    const title = str(p.title, 80);
    if (!title) errors.push(`প্রোডাক্ট #${i + 1}: নাম দিন`);
    const video = ytId(p.video);
    if (video === null) errors.push(`"${title || '#' + (i + 1)}": ভিডিও লিংকটি ইউটিউবের লিংক মনে হচ্ছে না`);
    let id = str(p.id, 40).replace(/[^\w-]/g, '') || 'p' + crypto.randomBytes(4).toString('hex');
    while (ids.has(id)) id += 'x';
    ids.add(id);
    return {
      id,
      type: p.type === 'coming' ? 'coming' : 'product',
      category: CATEGORIES.includes(p.category) ? p.category : 'pc',
      alsoIn: [...new Set(Array.isArray(p.alsoIn) ? p.alsoIn : [])]
        .filter((c) => CATEGORIES.includes(c) && c !== (CATEGORIES.includes(p.category) ? p.category : 'pc')),
      title,
      description: str(p.description, 300),
      video: video || '',
      prices: (Array.isArray(p.prices) ? p.prices : []).slice(0, 12)
        .map((x) => {
          const link = str(x.link, 500);
          if (link && !/^https?:\/\//i.test(link)) {
            errors.push(`"${title || '#' + (i + 1)}" — ${str(x.duration, 30) || 'Plan'}: পেমেন্ট লিংক http:// বা https:// দিয়ে শুরু হতে হবে`);
          }
          return { duration: str(x.duration, 30), price: str(x.price, 30), link, card: x.card !== false };
        })
        .filter((x) => x.duration || x.price),
      highlight: !!p.highlight,
      visible: p.visible !== false,
      inStock: p.inStock !== false, // old products without this field count as "in stock"
    };
  });
  const seen = new Set();
  const blockedIps = [];
  for (const x of (Array.isArray(body?.blockedIps) ? body.blockedIps : []).slice(0, 2000)) {
    const p = parseIpEntry(x.ip);
    if (!p) { errors.push(`IP "${str(x.ip, 60)}" সঠিক নয় (যেমন: 1.2.3.4 বা 1.2.3.0/24)`); continue; }
    if (seen.has(p.text)) continue;
    seen.add(p.text);
    blockedIps.push({ ip: p.text, note: str(x.note, 100), added: str(x.added, 30) || new Date().toISOString() });
  }
  return { errors, db: { settings, products, blockedIps } };
}

/* ---------------- app ---------------- */
const app = express();
if (process.env.TRUST_PROXY) app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use((req, res, next) => { res.setHeader('X-Content-Type-Options', 'nosniff'); next(); });

app.use((req, res, next) => { // admin page + admin API: only the IP(s) listed in ADMIN_IP
  if (!(req.path === '/admin' || req.path.startsWith('/admin/') || req.path.startsWith('/api/admin'))) return next();
  if (adminIpAllowed(req.ip)) return next();
  res.status(403).set('Cache-Control', 'no-store').type('html')
    .send('<!doctype html><meta charset="utf-8"><title>403</title><body style="font:16px system-ui;text-align:center;margin-top:20vh"><h1>403</h1><p>Access denied.</p>');
});

app.use((req, res, next) => { // blocked IPs can't see the public site; /admin stays open so you can't lock yourself out
  if (req.path.startsWith('/admin') || req.path.startsWith('/api/admin')) return next();
  if (!isBlocked(req.ip)) return next();
  res.status(403).set('Cache-Control', 'no-store').type('html')
    .send('<!doctype html><meta charset="utf-8"><title>403</title><body style="font:16px system-ui;text-align:center;margin-top:20vh"><h1>403</h1><p>Access denied.</p>');
});

/* ---------------- React site: data endpoint + built files ---------------- */
const DIST = path.join(__dirname, 'dist');
// Same gating as the old HTML template: members-only data is cut out HERE on the server,
// so guests never receive prices, payment links, social links or products.
function siteData(user) {
  const db = readJSON(DB_FILE);
  const s = db.settings;
  const out = {
    clientId: GOOGLE_CLIENT_ID,
    user: user ? { name: user.name, email: user.email, picture: /^https:\/\//.test(user.picture) ? user.picture : '' } : null,
    settings: {
      siteTitle: s.siteTitle || '', offer: s.offer || '', greeting: s.greeting || '', heroTitle: s.heroTitle || '',
      typing: s.typing || [], heroDescription: s.heroDescription || '', footerCopy: s.footerCopy || '',
    },
  };
  if (user) {
    Object.assign(out.settings, {
      statApps: s.statApps || '', statCustomers: s.statCustomers || '', statSupport: s.statSupport || '',
      discord: s.discord || '', whatsapp: s.whatsapp || '', telegram: s.telegram || '', facebook: s.facebook || '',
      freePanel: s.freePanel || '', onlineBuy: s.onlineBuy || '',
    });
    out.products = db.products.filter((p) => p.visible);
  }
  return out;
}
app.get('/api/site', (req, res) => {
  try {
    res.set({ 'Cache-Control': 'private, no-store', Vary: 'Cookie' }).json(siteData(getUser(req)));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
});
app.get('/', (req, res) => {
  res.set({ 'Cache-Control': 'no-store' });
  res.sendFile('index.html', { root: DIST, dotfiles: 'deny' }, (err) => {
    if (err) res.status(503).type('text').send('Site not built yet. Run: npm run build');
  });
});
app.get(['/privacy', '/privacy.html'], (req, res, next) => {
  res.sendFile('privacy.html', { root: DIST, dotfiles: 'deny' }, (err) => { if (err) next(); });
});

app.use('/assets', express.static(path.join(DIST, 'assets'), { index: false, dotfiles: 'deny', maxAge: '1y', immutable: true }));
// সব ফাইল একই ফোল্ডারে থাকে, তাই পুরো ফোল্ডার খুলে দেওয়া যাবে না (.env, db.json, server.js ফাঁস হবে)।
// শুধু নিচের তালিকার ফাইলগুলো পাবলিকে যাবে।
const PUBLIC_FILES = new Set(['logo.webp', 'character.webp', 's1.webp', 's2.webp', 's3.webp', 's4.webp']);
app.get('/:file', (req, res, next) => {
  if (!PUBLIC_FILES.has(req.params.file)) return next();
  res.sendFile(req.params.file, { root: APP_DIR, dotfiles: 'deny' });
});

const ADMIN_FILES = { '': 'admin.html', 'admin.css': 'admin.css', 'admin.js': 'admin.js' };
app.get(/^\/admin(?:\/([\w.]*))?$/, (req, res, next) => {
  const f = ADMIN_FILES[req.params[0] || ''];
  if (!f) return next();
  res.set({ 'X-Frame-Options': 'DENY', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' });
  res.sendFile(f, { root: APP_DIR, dotfiles: 'deny' });
});

/* ---------------- visitor login (Google) ---------------- */
const auth = express.Router();
auth.use(express.json({ limit: '10kb' }));
auth.post('/google', async (req, res) => {
  if (authLimited(req.ip)) return res.status(429).json({ error: 'অনেকবার চেষ্টা হয়েছে, একটু পরে আবার চেষ্টা করুন।' });
  if (!req.is('application/json')) return res.status(415).json({ error: 'JSON দরকার' });
  try {
    const g = await verifyGoogle(req.body?.credential);
    if (!g) return res.status(401).json({ error: 'Google লগইন যাচাই করা যায়নি। আবার চেষ্টা করুন।' });
    const now = new Date().toISOString();
    const ip = normIp(req.ip);
    const prev = users[g.sub] || {};
    users[g.sub] = { ...g, created: prev.created || now, lastLogin: now, ip: prev.ip || ip, lastIp: ip };
    writeJSON(USERS_FILE, users);
    setUserCookie(req, res, makeUserToken(g.sub));
    res.json({ ok: true });
  } catch (e) {
    console.error('google login:', e.message);
    res.status(502).json({ error: 'Google-এর সাথে যোগাযোগ করা যায়নি। আবার চেষ্টা করুন।' });
  }
});
auth.post('/logout', (req, res) => { setUserCookie(req, res, '', 0); res.json({ ok: true }); });
app.use('/api/auth', auth);

const api = express.Router();
api.use(express.json({ limit: '1mb' }));

api.post('/login', (req, res) => {
  const ip = req.ip;
  if (locked(ip)) return res.status(429).json({ error: 'অনেকবার ভুল হয়েছে। ১৫ মিনিট পরে চেষ্টা করুন।' });
  const { username, password } = req.body || {};
  const okUser = String(username || '') === admin.user;
  const a = Buffer.from(hashPw(String(password || ''), admin.salt), 'hex');
  const b = Buffer.from(admin.hash, 'hex');
  if (!okUser || !crypto.timingSafeEqual(a, b)) {
    fail(ip);
    return res.status(401).json({ error: 'ইউজারনেম বা পাসওয়ার্ড ভুল' });
  }
  attempts.delete(ip);
  setSession(req, res, makeToken());
  res.json({ ok: true });
});

api.post('/logout', (req, res) => { setSession(req, res, '', 0); res.json({ ok: true }); });

api.use((req, res, next) => { // everything below needs a valid session
  if (!readToken(getCookie(req, COOKIE))) return res.status(401).json({ error: 'লগইন করুন' });
  if (req.method !== 'GET' && !req.is('application/json')) return res.status(415).json({ error: 'JSON দরকার' });
  next();
});

api.get('/me', (req, res) => res.json({ ok: true, user: admin.user, ip: normIp(req.ip) }));
api.get('/users', (req, res) => res.json(Object.values(users).map(({ email, name, picture, created, lastLogin, ip, lastIp }) => ({ email, name, picture, created, lastLogin, ip: ip || '', lastIp: lastIp || '' }))
  .sort((a, b) => String(b.created).localeCompare(String(a.created)))));
api.get('/data', (req, res) => res.json({ blockedIps: [], ...readJSON(DB_FILE) }));

api.put('/data', (req, res) => {
  const { errors, db } = validate(req.body);
  if (errors.length) return res.status(400).json({ error: errors.join('\n') });
  writeJSON(DB_FILE, db);
  rebuildBlockList(db.blockedIps);
  res.json(db);
});

app.use('/api/admin', api);
app.use((req, res) => res.status(404).type('text').send('Not found'));
app.use((err, req, res, next) => { // e.g. malformed JSON
  if (res.headersSent) return next(err);
  res.status(err.status || 500).json({ error: err.status === 400 ? 'ভুল ডাটা' : 'সার্ভারে সমস্যা হয়েছে' });
});

// Netlify function: pull fresh data from storage into the files before each request
function reloadData() {
  try { users = fs.existsSync(USERS_FILE) ? readJSON(USERS_FILE) : {}; } catch (e) { users = {}; }
  try { rebuildBlockList(readJSON(DB_FILE).blockedIps); } catch (e) { console.error(e.message); }
}

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`সাইট:   http://localhost:${PORT}`);
    console.log(`অ্যাডমিন: http://localhost:${PORT}/admin`);
  });
}
module.exports = { app, reloadData, DB_FILE, USERS_FILE };