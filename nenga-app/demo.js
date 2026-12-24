// ============================================================
//  お試しモード：本物の Code.gs を、にせのスプレッドシートの上で動かす
//  データはこの端末の localStorage だけに入る
// ============================================================
let demoRoute = null;

async function demoCall(payload) {
  if (!demoRoute) demoRoute = demoBoot();
  const run = await demoRoute;
  return JSON.parse(run(payload));
}

async function demoBoot() {
  const KEY = 'nenga_demo_db', memo = {};
  // にせのアンケートアプリ：「見本 先生」はパスワード1111、「新人 先生」は初期パスワードのまま、園長・統括は demo
  const staff = () => [['t1', '見本 先生'], ['t2', '新人 先生']].filter(s => s[0] !== localStorage.getItem('nenga_demo_retired')).map(s => ({ staffId: s[0], name: s[1] }));
  const survey = {
    getFacilities: () => [{ name: 'お試し' }], getStaffNames: staff,
    staffLogin: (id, pin) => { if (pin !== { t1: '1111', t2: '0000' }[id]) throw new Error('PINが違います'); return { name: '', mustChangePin: id === 't2' }; },
    adminLogin: c => { if (c.pw !== 'demo') throw new Error('パスワードが違います'); return { hq: c.fid === 'HQ', name: '見本' }; },
  };
  const answer = p => { try { return { ok: true, data: survey[p.fn](...p.args) }; } catch (e) { return { ok: false, error: e.message }; } };
  const db = JSON.parse(localStorage.getItem(KEY) || '{}');
  const save = () => localStorage.setItem(KEY, JSON.stringify(db));
  const wrap = name => {
    const d = () => db[name];
    return {
      getLastRow: () => d().length,
      getMaxRows: () => Math.max(1000, d().length),
      insertRowsAfter() {}, setFrozenRows() {},
      deleteRow: r => { d().splice(r - 1, 1); },
      getRange: (r, c, nr, nc) => ({
        setNumberFormat() { return this; },
        getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (d()[r - 1 + i] || [])[c - 1 + j] ?? '')),
        setValues(v) { v.forEach((row, i) => { const t = d()[r - 1 + i] || (d()[r - 1 + i] = []); row.forEach((x, j) => { t[c - 1 + j] = x.replace(/^'/, ''); }); }); },
      }),
    };
  };
  const book = { getSheetByName: n => (db[n] ? wrap(n) : null), insertSheet: n => { db[n] = []; return wrap(n); } };
  const env = {
    SpreadsheetApp: { getActiveSpreadsheet: () => book, flush() {} },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    Utilities: { getUuid: () => crypto.randomUUID(), DigestAlgorithm: {}, Charset: {}, computeDigest: (a, s) => [...new TextEncoder().encode(s)], computeHmacSha256Signature: (s, k) => [...new TextEncoder().encode(k + s)] },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k === 'GATE_SECRET' ? 'demo' : /^PASS_/.test(k) ? 'demo-demo-1' : null) }) },
    CacheService: { getScriptCache: () => ({ get: k => memo[k] || null, put: (k, v) => { memo[k] = v; } }) },
    UrlFetchApp: { fetch: (u, o) => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify(answer(JSON.parse(o.payload))) }) },
    ContentService: { MimeType: {}, createTextOutput: s => ({ setMimeType: () => s }) },
  };
  const res = await fetch('Code.gs');   // Code.gs は公開していないので、開発用のPCでだけ動く
  if (!res.ok) { demoRoute = null; throw new Error('お試しモードは、開発用のPCでだけ使えます'); }
  const src = await res.text();
  const gs = new Function(...Object.keys(env), src + '\nreturn { setup, doPost };')(...Object.values(env));
  gs.setup();

  save();
  return payload => {
    const before = JSON.stringify(db);
    const out = gs.doPost({ postData: { contents: payload } });
    try { save(); } catch (e) {
      const old = JSON.parse(before);
      Object.keys(db).forEach(k => delete db[k]); Object.assign(db, old);
      return JSON.stringify({ ok: false, error: 'お試しモードの保存容量をこえました' });
    }
    return out;
  };
}
