// ============================================================
//  GAS APIクライアント
//  URLに ?demo=1 を付けると「お試しモード」（この端末の中だけに保存）
//  ログインの合い札や園児名をURLに残さないため、通信はすべてPOST
// ============================================================
const API_URL = 'https://script.google.com/macros/s/AKfycbzZBtAsZ95s-D9DoRrN1uOKoWGWPfJjVHmOcKz6rokYpRsbW0XtVxyfFjVg8pV-HUOV/exec';
const DEMO = !API_URL || /[?&]demo=1/.test(location.search);

async function call(action, body = {}) {
  const payload = JSON.stringify({ token: Device.token, garden: Device.garden, ...body, action });
  let data;
  if (DEMO) {
    data = await demoCall(payload);
  } else {
    let res;
    try {
      res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: payload });
      data = await res.json();
    } catch (e) {
      throw new Error('通信できませんでした。電波の良いところでもう一度お試しください');
    }
  }
  if (!data.ok) { const e = new Error(data.error || 'エラーが起きました'); e.code = data.code; throw e; }
  return data.data;
}

// 端末ごとの設定
const KEY = DEMO ? 'nenga_demo_' : 'nenga_';
const Device = {
  get token()   { return localStorage.getItem(KEY + 'token') || ''; },
  set token(v)  { localStorage.setItem(KEY + 'token', v); },
  get garden()  { return localStorage.getItem(KEY + 'garden') || ''; },
  set garden(v) { localStorage.setItem(KEY + 'garden', v); },
  gate(g)       { return localStorage.getItem(KEY + 'gate_' + g) || ''; }, // 園のパスワードを入れた証明（園ごと）
  setGate(g, v) { if (v) localStorage.setItem(KEY + 'gate_' + g, v); else localStorage.removeItem(KEY + 'gate_' + g); },
};
