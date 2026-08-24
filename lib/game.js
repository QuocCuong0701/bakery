const fs = require('fs');
const crypto = require('crypto');
const config = require('../config');
const { sleep, rand } = require('./utils');

const BASE = 'https://zerolabnetwork.xyz';
const SLUG = 'bakeryrushbot';

let _id = 0;
function nextId() { return ++_id; }
function serNum(v) { return { t: 0, s: v }; }
function serStr(v) { return { t: 1, s: v }; }
function serBool(v) { return { t: 2, s: v ? 1 : 0 }; }
function serVal(v) {
  if (v == null) return { t: 2, s: 0 };
  if (typeof v === 'number') return serNum(v);
  if (typeof v === 'string') return serStr(v);
  if (typeof v === 'boolean') return { t: 2, s: v ? 2 : 3 };
  if (Array.isArray(v)) return { t: 9, i: nextId(), a: v.map(serVal), o: 0 };
  if (typeof v === 'object') {
    const keys = Object.keys(v);
    return { t: 10, i: nextId(), p: { k: keys, v: keys.map(k => serVal(v[k])) }, o: 0 };
  }
  return serStr(String(v));
}

function buildPayload(data) {
  return JSON.stringify({
    t: { t: 10, i: 0, p: { k: ['data'], v: [serVal(data)] }, o: 0 },
    f: 63,
    m: [],
  });
}

function deserializeTree(node) {
  if (!node || typeof node !== 'object') return node;
  const { t } = node;
  if (t === 0) return Number(node.s);
  if (t === 1) return node.s;
  if (t === 2) {
    const s = node.s;
    if (s === 0) return null;
    if (s === 2) return true;
    if (s === 3) return false;
    return s;
  }
  if (t === 9) return (node.a || []).map(deserializeTree);
  if (t === 10 || t === 11) {
    if (!node.p) return null;
    const obj = {};
    const keys = node.p.k || [];
    const vals = node.p.v || [];
    for (let i = 0; i < keys.length; i++) obj[keys[i]] = deserializeTree(vals[i]);
    return obj;
  }
  if (t === 25) {
    const msg = node.s?.message ? deserializeTree(node.s.message) : 'Unknown error';
    throw new Error(msg);
  }
  return node;
}

function parseResponse(text) {
  return deserializeTree(JSON.parse(text));
}

let initData = '';

function loadInitData() {
  const file = config.initDataFile;
  if (!fs.existsSync(file)) throw new Error('initData missing. Run: npm run webview');
  initData = fs.readFileSync(file, 'utf-8').trim();
  if (!initData) throw new Error('initData is empty. Run: npm run webview');
  return initData;
}

async function serverFnPost(hash, data) {
  loadInitData();
  const res = await fetch(`${BASE}/_serverFn/${hash}`, {
    method: 'POST',
    headers: {
      'Accept': 'text/x-component, application/x-ndjson, application/json',
      'Content-Type': 'application/json',
      'Origin': BASE,
      'Referer': `${BASE}/app/${SLUG}`,
      'x-tsr-serverFn': 'true',
      'X-Telegram-Init-Data': initData,
    },
    body: buildPayload(data),
  });
  const text = await res.text();
  if (res.status !== 200) throw new Error(`HTTP ${res.status}: ${text.substring(0, 200)}`);
  return parseResponse(text);
}

async function serverFnGet(hash, data) {
  loadInitData();
  const payload = encodeURIComponent(buildPayload(data));
  const res = await fetch(`${BASE}/_serverFn/${hash}?payload=${payload}`, {
    method: 'GET',
    headers: {
      'Accept': 'text/x-component, application/x-ndjson, application/json',
      'Origin': BASE,
      'Referer': `${BASE}/app/${SLUG}`,
      'x-tsr-serverFn': 'true',
      'X-Telegram-Init-Data': initData,
    },
  });
  const text = await res.text();
  if (res.status !== 200) throw new Error(`HTTP ${res.status}: ${text.substring(0, 200)}`);
  return parseResponse(text);
}

const HASHES = {
  bootMiniApp:    'a372d79872d5ac8b139ade5f5bc392a6cee2377595aafd94b3181fff8a9e530e',
  refetchUser:    '31735fe2a578a743b52e9191d142ecc8532f415681a629482db72c3e3a978168',
  getTasks:       'b8f2b26d5518fba283b6f052bc9c97d93292dcb4294d26ee4d42b7bbba771b38',
  claimTask:      '1085531ad9ab92d7ee0141e6d765f3ac33f84239069f5dbf6021cfa323a0c922',
  getAdProviders: '0921753aa4985dfc90a9c1f8b205889091c816d6bb6a2b924aedb78c632f71e0',
  getMiners:      'ae9a8c5d7f7487f8f224b4199b9524328c310de5703a6de63ab454ed5908b2dc',
  getMyMiners:    'e49e7d58727e4e655bac7b77d39adb1e9e1c85aabc821fb5b7e1e45f3ed4db26',
  watchAd:        '58f3d23a5396a5e4c64cf8250b7edd386ff8ccfe5bf0f77eda05fa1a74285dfd',
  activateMiner:  'be254974d1be9aed7dc4dc5dd4fb9b1eee787a4b0092430e579e267be2af18ff',
  collectIdle:    '875a376a7cd352939fb51711c38520c32371c306362013d1b5197e388a1ac648',
  adExtend:       'c0316c20c4c58a45c3c9971b8dde293c2650806396b86e7709ce6e4c1d1588c2',
  verifyJoin:     'd960c2a61599cabf0baa9934af50179bbf0d892c5b2a8ba3f510834f92593655',
  onboardDone:    '6303d80593c5b14b072536ee237b5b73eb1af5fb191e489b7f18d34bcc6ad635',
};

let state = { tenantId: null, userId: null, tenant: null, user: null, game: null };

async function boot() {
  loadInitData();
  const deviceId = 'dev-' + crypto.randomUUID();
  const raw = await serverFnPost(HASHES.bootMiniApp, {
    tenantSlug: SLUG, initData, previewTgId: null, referrerTgId: null, deviceId,
  });
  const res = raw.result || raw;
  state.tenant = res.tenant;
  state.user = res.user;
  state.tenantId = res.tenant?.id;
  state.userId = res.user?.id;
  return res;
}

async function refetch() {
  ensureReady();
  const raw = await serverFnPost(HASHES.refetchUser, { userId: state.userId });
  state.game = raw.result || raw;
  return state.game;
}

function ensureReady() {
  if (!state.userId) throw new Error('Not booted yet. Call game.boot() first.');
}

function getUser() { return state.user; }
function getGame() { return state.game; }
function getTenant() { return state.tenant; }

async function claimIdle() {
  ensureReady();
  const raw = await serverFnPost(HASHES.collectIdle, { userId: state.userId, tenantId: state.tenantId });
  const res = raw.result || raw;
  if (res?.balance != null) state.user.balance = res.balance;
  return res;
}

async function getTasks() {
  ensureReady();
  const raw = await serverFnGet(HASHES.getTasks, { userId: state.userId, tenantId: state.tenantId });
  return (raw.result || raw);
}

async function claimTask(taskId, isGlobal = false) {
  ensureReady();
  const raw = await serverFnPost(HASHES.claimTask, { userId: state.userId, taskId, isGlobal: !!isGlobal });
  const res = raw.result || raw;
  if (res?.balance != null) state.user.balance = res.balance;
  return res;
}

async function verifyJoin() {
  ensureReady();
  const raw = await serverFnPost(HASHES.verifyJoin, { userId: state.userId });
  return (raw.result || raw);
}

async function joinChannel(username) {
  const { createClient } = require('./client');
  const { Api } = require('telegram');
  const client = createClient();
  try {
    await client.connect();
    if (!(await client.checkAuthorization())) throw new Error('Not logged in');
    const entity = await client.getInputEntity(username);
    try {
      await client.invoke(new Api.channels.JoinChannel({ channel: entity }));
    } catch (e) {
      if (e.message?.includes('already')) return true;
      throw e;
    }
    return true;
  } finally {
    try { await client.destroy(); } catch (_) {
      client._destroyed = true;
      try { await client.disconnect(); } catch (_) {}
    }
  }
}

function extractChannelFromUrl(url) {
  if (!url) return null;
  const m = url.match(/t\.me\/([a-zA-Z0-9_]+)/);
  return m ? m[1] : null;
}

module.exports = {
  boot, refetch, claimIdle, getTasks, claimTask, verifyJoin, joinChannel, extractChannelFromUrl,
  getUser, getGame, getTenant, ensureReady,
  getState: () => ({ ...state }),
  HASHES,
};
