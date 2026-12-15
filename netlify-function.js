'use strict';
// Netlify Function that runs the whole Express app (login, /api/site, admin panel).
// db.json / users.json live in Netlify Blobs (permanent, survives deploys); each request
// copies them into /tmp, runs Express, and saves them back if they changed.
process.env.PZ_DATA_DIR = '/tmp/pz-data';
if (!process.env.TRUST_PROXY) process.env.TRUST_PROXY = '1';

const fs = require('fs');
const serverless = require('serverless-http');
const { getStore, connectLambda } = require('@netlify/blobs');
let core, loadError = null;
try { core = require('../../server.js'); } catch (e) { loadError = e; console.error('LOAD ERROR', e); }

const expressHandler = core ? serverless(core.app) : null;
const FILES = core ? [['db.json', core.DB_FILE], ['users.json', core.USERS_FILE]] : [];
// Blobs can show the old value for up to ~60s after a write, so this instance remembers what it saved itself
const lastWrite = {};
const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null);

const fail = (e) => {
  console.error('FUNCTION ERROR', e);
  return { statusCode: 500, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ error: String((e && e.message) || e) }) };
};

exports.handler = async (event, context) => {
  if (loadError) return fail(loadError);
  try { return await run(event, context); } catch (e) { return fail(e); }
};

async function run(event, context) {
  connectLambda(event);
  const store = getStore({ name: 'panelzone' }); // (strong consistency needs extra setup; eventual is fine here)

  // 1) load the stored data into the working files
  const before = {};
  for (const [key, file] of FILES) {
    let v = await store.get(key);
    const lw = lastWrite[key];
    if (lw && Date.now() - lw.t < 70000) v = lw.v;
    before[key] = v;
    if (v !== null && v !== undefined) fs.writeFileSync(file, v);
    else if (key === 'users.json') fs.rmSync(file, { force: true });
  }
  core.reloadData();

  // 2) real visitor IP + original path
  const h = event.headers || (event.headers = {});
  const ip = h['x-nf-client-connection-ip'] || (h['x-forwarded-for'] || '').split(',')[0].trim();
  if (ip) h['x-forwarded-for'] = ip;
  if (!h['x-forwarded-proto']) h['x-forwarded-proto'] = 'https';
  event.path = (event.path || '/').replace(/^\/\.netlify\/functions\/server/, '') || '/';

  const result = await expressHandler(event, context);

  // 3) save back whatever changed
  for (const [key, file] of FILES) {
    const now = read(file);
    if (now !== null && now !== before[key]) await store.set(key, now);
      lastWrite[key] = { v: now, t: Date.now() };
  }
  return result;
}
