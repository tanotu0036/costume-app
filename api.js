// ============================================================
//  GAS API クライアント（クリーン版）
//  通信はすべてPOST（text/plainでCORSプリフライト回避）
//  園のパスワードを通ると受け取る「門札」を毎回付けて送る
// ============================================================

const API_URL = 'https://script.google.com/macros/s/AKfycbycOrtQcmN3JOt9dgF83ynGAk7oq0JozMzfvBPxbkoHn2Yo_uNNujKwyipLIX71BKrH/exec';

// ---- 門札（園のパスワードを入れた端末のしるし） ----
const GATE_KEY = 'costume_gate';
let gateMem = null; // localStorageが使えない端末用
function getGate() {
  try { const s = localStorage.getItem(GATE_KEY); if(s) return JSON.parse(s); } catch(e) {}
  return gateMem;
}
function setGate(g) {
  gateMem = g;
  try { if(g) localStorage.setItem(GATE_KEY, JSON.stringify(g)); else localStorage.removeItem(GATE_KEY); } catch(e) {}
}

async function post(body) {
  const res = await fetch(API_URL, {
    method : 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body   : JSON.stringify(body),
  });
  return res.json();
}

// 門札が使えないときは、園のパスワードを入れ直してもらい、同じ操作をもう一度送る
async function apiPost(action, body = {}) {
  await askGate();
  const g = getGate();
  const data = await post({ ...body, action, gateGarden: g.garden, gate: g.gate });
  if(data.code === 'GATE') {
    if(getGate()?.gate === g.gate) setGate(null);
    return apiPost(action, body);
  }
  if(!data.ok) throw new Error(data.error || 'APIエラー');
  return data.data;
}

async function api(action, params = {}) {
  const body = {};
  Object.entries(params).forEach(([k, v]) => {
    if(v !== undefined && v !== null) body[k] = typeof v === 'object' ? JSON.stringify(v) : String(v);
  });
  return apiPost(action, body);
}

const CostumeAPI = {
  get    : (id)      => api('getCostume', { id }),
  add    : (body)    => api('addCostume', body),
  update : (body)    => api('updateCostume', body),
  delete : (id)      => api('deleteCostume', { id }),
};
const PhotoAPI = {
  add    : (body)    => apiPost('addPhoto', body),
  delete : (id)      => api('deletePhoto', { id }),
};
const RepertoireAPI = {
  get    : (id)      => api('getRepertoire', { id }),
  add    : (body)    => api('addRepertoire', body),
  update : (body)    => api('updateRepertoire', body),
  delete : (id)      => api('deleteRepertoire', { id }),
};
const UsageAPI = {
  list   : (f = {})  => api('getUsages', f),
  add    : (body)    => api('addUsage', body),
  update : (body)    => api('updateUsage', body),
  delete : (id)      => api('deleteUsage', { id }),
};
const SettingAPI = {
  set    : (key, value) => api('setSetting', { key, value }),
};
const AllAPI = {
  get    : ()        => api('getAll'),
};
