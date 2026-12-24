// ============================================================
//  保育園 年賀状アプリ — 画面
// ============================================================
const GARDENS = ['西新', '原', 'たの津', 'ちくし野'];
const PAGES = { message: '一言', design: 'デザイン', output: '書き出し', roster: '名簿' };
const AGES = ['0', '1', '2', '3', '4', '5'];
// クラスをまとめて作る画面の初期値
const DEFAULT_CLASSES = { 'たの津': ['うみ組', 'ゆき組', 'にじ組', 'そら組', 'つき組', 'ほし組'] };
const GUIDE_LEN = 80, MAX_LEN = 300;

const S = {
  page: 'message', data: null,
  classId: '',        // 一言・名簿・出力で見ているクラス
  childId: '',        // 一言を編集中の園児
  target: '',         // デザインを編集中のクラス（空 = 園共通）
  edit: null,         // 編集中のデザイン { cfg, imageId, imageData, image }
  dirty: false,
  csv: null,          // 取り込み中のCSV
};

const $ = q => document.querySelector(q);
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const attr = (on, name = 'aria-pressed') => `${name}="${on ? 'true' : 'false'}"`;

// ---------- 共通の部品 ----------
let toastTimer;
function toast(msg, err) {
  const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (err ? ' err' : ''); t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, err ? 6000 : 2600);
}
function busy(msg) { $('#busy').hidden = !msg; $('#busyText').textContent = msg || ''; }

async function run(msg, fn) {
  busy(msg);
  try { return await fn(); }
  catch (e) {
    toast(e.message, true);
    if (e.code === 'AUTH') { Device.token = ''; S.data = null; S.csv = null; render(); }
    return undefined;
  } finally { busy(''); }
}

// ボタンの value を返す確認画面（キャンセルは ''）
function ask(html, buttons) {
  // 閉じた通知が次の確認画面に混ざらないよう、毎回新しく作る
  const d = document.createElement("dialog"); d.id = "dlg"; $("#dlg").replaceWith(d);
  d.innerHTML = `<form method="dialog">${html}<div class="btns">${buttons.map(([v, l, sub]) => `<button class="btn ${sub ? 'sub' : ''}" value="${v}" ${v ? '' : 'formnovalidate'}>${esc(l)}</button>`).join('')}</div></form>`;
  d.showModal();
  return new Promise(ok => {
    d.querySelector("form").onsubmit = e => ok(e.submitter ? e.submitter.value : buttons[0][0]);
    d.onclose = () => ok(""); // Escで閉じたとき
  });
}
const confirmBox = (msg, yes) => ask(`<p>${esc(msg)}</p>`, [['yes', yes], ['', 'やめる', 1]]);

// ---------- データ ----------
const classOf = id => S.data.classes.find(c => c.id === id);
const childrenOf = cid => S.data.children.filter(c => c.クラスid === cid);
const childById = id => S.data.children.find(c => c.id === id);
const ageLabel = c => (c.年齢 === '' ? '' : c.年齢 + '歳児');
const classLabel = c => (ageLabel(c) ? ageLabel(c) + '　' : '') + c.クラス名;
const ageOptions = cur => `<option value="">決めない</option>${AGES.map(a => `<option value="${a}" ${a === cur ? 'selected' : ''}>${a}歳児</option>`).join('')}`;
const isSkip = c => c.出力しない === '1';
const draftKey = id => 'nenga_draft_' + id;

async function load() {
  S.data = await call('getAll');
  if (!classOf(S.classId)) S.classId = S.data.classes[0]?.id || '';
  if (S.target && !classOf(S.target)) S.target = '';
}

function findDesign(cid) { return S.data.designs.find(d => d.クラスid === cid); }
// 園児に使うデザイン：クラス毎のときはクラス用、なければ園共通、それもなければ初期デザイン
function designFor(cid) {
  const d = (S.data.mode === 'class' && findDesign(cid)) || findDesign('');
  return d ? { cfg: { ...DEFAULT_CONFIG(), ...JSON.parse(d.設定JSON) }, imageId: d.画像id } : { cfg: DEFAULT_CONFIG(), imageId: '' };
}

const images = new Map();
function loadImage(id) {
  if (!id) return Promise.resolve(null);
  if (!images.has(id)) {
    const p = call('getImage', { id }).then(toImage);
    p.catch(() => images.delete(id));
    images.set(id, p);
  }
  return images.get(id);
}
function toImage(src) {
  return new Promise((ok, ng) => {
    const im = new Image();
    im.onload = () => ok(im); im.onerror = () => ng(new Error('画像を読み込めませんでした')); im.src = src;
  });
}

async function cardFor(child) {
  const d = designFor(child.クラスid);
  return { cfg: d.cfg, image: d.cfg.template === 'image' ? await loadImage(d.imageId) : null, child, garden: S.data.fullName, className: classOf(child.クラスid)?.クラス名 || '' };
}

// ---------- 画面の切り替え ----------
function render() {
  $('#demo').hidden = !DEMO;
  document.body.classList.toggle('at-login', !S.data);
  const g = $('#garden'), nav = $('#nav');
  g.hidden = nav.hidden = $('#logout').hidden = !S.data;
  if (!S.data) return renderLogin();
  g.disabled = S.data.me.gardens.length < 2;
  g.innerHTML = S.data.me.gardens.map(x => `<option ${x === Device.garden ? 'selected' : ''}>${x}</option>`).join('');
  nav.innerHTML = Object.entries(PAGES).map(([k, l]) => `<button data-act="page" data-v="${k}" ${k === S.page ? 'aria-current="page"' : ''}>${l}</button>`).join('');
  ({ message: S.childId ? renderEditor : renderMessages, design: renderDesign, output: renderOutput, roster: renderRoster })[S.page]();
}

function renderLogin() {
  const ad = S.admin, gs = [...GARDENS, ...(ad ? ['統括'] : [])];
  if (S.loginGarden === undefined) S.loginGarden = Device.garden;
  if (!gs.includes(S.loginGarden)) S.loginGarden = '';
  const g = S.loginGarden, open = g && Device.gate(g);
  $('#main').innerHTML = `<form class="login" id="login"><div class="art"><canvas id="loginArt" width="1000" height="560" aria-hidden="true"></canvas><h1>年賀状<small>ひとこと入力</small></h1></div><div class="in-card">
    <h2>${ad ? '園長・統括のログイン' : 'ログイン'}</h2>
    <p class="note" style="margin-bottom:12px">${!open ? 'はじめに園のパスワードを入力します。この端末で最初の1回だけです。' : ad ? 'アンケートアプリの管理パスワードで入れます。' : 'アンケートアプリと同じ名前・パスワードで入れます。'}${DEMO && !open ? '（お試しでは demo-demo-1）' : ''}</p>
    <label class="f">園<select class="in" name="garden" id="loginGarden" required><option value="">選んでください</option>${gs.map(x => `<option ${x === g ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
    ${!open ? `<label class="f">${g === '統括' ? '統括用の' : ''}園のパスワード<input type="password" name="pass" required autocomplete="off"></label>` : `
    ${ad ? '' : '<label class="f">名前<select class="in" name="staff" id="loginStaff" required disabled><option value="">読み込み中…</option></select></label>'}
    <label class="f">${ad ? '管理パスワード' : '自分のパスワード（4桁の数字）'}<input type="password" name="pw" required autocomplete="off" ${ad ? '' : 'inputmode="numeric" maxlength="8"'}></label>`}
    <div class="alert" id="loginError" hidden></div>
    <button class="btn wide">${open ? 'ログイン' : '次へ'}</button>
    <p style="text-align:center;margin-top:14px"><button type="button" class="btn sub small" data-act="loginKind">${ad ? '職員の方はこちら' : '園長・統括の方はこちら'}</button></p></div></form>`;
  drawLoginArt($('#loginArt'));
  if (!ad && open) loadStaff();
}

// 園のパスワードが変わっていたら、入力からやり直す
function gateClosed(e, garden) {
  if (e.code !== 'GATE') return false;
  Device.setGate(garden, ''); render(); loginError(e.message);
  return true;
}

async function loadStaff() {
  const garden = S.loginGarden, sel = $('#loginStaff');
  try {
    const list = await call('getStaffNames', { garden, gate: Device.gate(garden) });
    if (!sel.isConnected) return;
    sel.innerHTML = `<option value="">選んでください</option>${list.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}`; sel.disabled = false;
  } catch (e) { if (sel.isConnected && !gateClosed(e, garden)) { sel.innerHTML = '<option value="">読み込めませんでした</option>'; loginError(e.message); } }
}
function loginError(msg) { const b = $('#loginError'); if (b) { b.textContent = msg; b.hidden = !msg; } }

async function openGate(f, garden) {
  busy('確認しています…');
  try { Device.setGate(garden, (await call('openGate', { garden, pass: f.elements.pass.value.trim() })).gate); }
  catch (e) { f.elements.pass.value = ''; loginError(e.message); return; }
  finally { busy(''); }
  render();
}

async function doLogin(f) {
  const garden = f.elements.garden.value; loginError('');
  if (f.elements.pass) return openGate(f, garden);
  busy('ログインしています…');
  try {
    const r = await call('login', { admin: !!S.admin, garden, gate: Device.gate(garden), staffId: f.elements.staff?.value, pw: f.elements.pw.value });
    Device.token = r.token;
    Device.garden = r.me.gardens.includes(garden) ? garden : r.me.gardens.includes(Device.garden) ? Device.garden : 'たの津';
    S.page = 'message';
  } catch (e) { busy(''); if (gateClosed(e, garden)) return; f.elements.pw.value = ''; loginError(e.message); return; }
  start();
}

const classChips = () => `<div class="chips">${S.data.classes.map(c => `<button class="chip" data-act="class" data-v="${c.id}" ${attr(c.id === S.classId)}>${ageLabel(c) ? `<small>${ageLabel(c)}</small> ` : ''}${esc(c.クラス名)}</button>`).join('')}</div>`;
const noRoster = () => `<div class="panel"><h2>まだクラスがありません</h2><p class="note">「名簿」でクラスと園児を登録すると、ここに表示されます。</p><br><button class="btn" data-act="page" data-v="roster">名簿をひらく</button></div>`;

// ---------- 一言（一覧） ----------
function renderMessages() {
  if (!S.data.classes.length) { $('#main').innerHTML = noRoster(); return; }
  const list = childrenOf(S.classId), need = list.filter(c => !isSkip(c)), done = need.filter(c => c.一言).length;
  $('#main').innerHTML = `${classChips()}
    <h2>${esc(classOf(S.classId).クラス名)}　${done}／${need.length}人 入力ずみ</h2>
    <div class="bar"><i style="width:${need.length ? done / need.length * 100 : 0}%"></i></div>
    ${list.length ? `<ul class="list">${list.map(c => {
      const draft = localStorage.getItem(draftKey(c.id)) !== null;
      const tag = isSkip(c) ? '<span class="tag">送らない</span>' : draft ? '<span class="tag warn">未保存</span>' : c.一言 ? '<span class="tag ok">入力ずみ</span>' : '<span class="tag warn">まだ</span>';
      return `<li class="tap"><button data-act="open" data-v="${c.id}"><span class="grow"><span class="name">${esc(c.園児名)}</span><span class="msg" style="display:block">${esc(c.一言 || '一言を書く')}</span></span>${tag}</button></li>`;
    }).join('')}</ul>` : '<p class="note">このクラスにはまだ園児がいません。「名簿」で登録してください。</p>'}`;
}

// ---------- 一言（1人ずつ） ----------
function renderEditor() {
  const ch = childById(S.childId);
  if (!ch) { S.childId = ''; return renderMessages(); }
  const list = childrenOf(ch.クラスid), i = list.indexOf(ch), draft = localStorage.getItem(draftKey(ch.id));
  $('#main').innerHTML = `<div class="btns" style="margin-bottom:10px"><button class="btn sub small" data-act="back">一覧にもどる</button><span class="note">${esc(classOf(ch.クラスid).クラス名)}　${i + 1}／${list.length}人目</span></div>
    <div class="two write"><div class="stick"><div class="prev" id="prev"></div></div>
    <div class="panel"><h2>${esc(ch.園児名)}</h2>
      ${isSkip(ch) ? '<div class="alert">「年賀状を送らない」に設定されています。画像は書き出されません。</div>' : ''}
      ${draft !== null ? '<div class="alert">前回保存できていない文章があります。よければ保存してください。</div>' : ''}
      <label class="f">一言<textarea id="msg" rows="7" maxlength="${MAX_LEN}" placeholder="例）運動会のかけっこ、最後まで笑顔で走る姿がとてもすてきでした。">${esc(draft ?? ch.一言)}</textarea></label>
      ${ch.記入者 && ch.一言 ? `<p class="note">前回の記入：${esc(ch.記入者)}</p>` : ''}
      <div class="count" id="count"></div><div class="alert" id="over" hidden>文章が長く、コメント欄に入りきりません。少し短くしてください。</div>
      <div class="btns" style="margin-top:10px"><button class="btn" data-act="next">${i < list.length - 1 ? '保存して次の子へ' : '保存して一覧へ'}</button><button class="btn sub" data-act="save">保存</button>
      ${i ? '<button class="btn sub" data-act="prevChild">前の子</button>' : ''}</div>
    </div></div>`;
  S.base = ch.一言;
  showCount(); preview();
}
function showCount() { const n = splitChars($('#msg').value).length; $('#count').textContent = `${n}文字（目安 ${GUIDE_LEN}文字くらいまで）`; }

let previewNo = 0, previewTimer;
function previewSoon() { clearTimeout(previewTimer); previewTimer = setTimeout(preview, 180); }
async function preview() {
  const box = $('#prev'), no = ++previewNo;
  if (!box) return;
  try {
    let card;
    if (S.page === 'design') card = { cfg: S.edit.cfg, image: S.edit.image, ...sampleChild() };
    else card = await cardFor({ ...childById(S.childId), 一言: $('#msg').value });
    const r = await renderCard(card, 760);
    if (no !== previewNo || !box.isConnected) return; // 古い描画は捨てる
    box.style.aspectRatio = `${r.canvas.width}/${r.canvas.height}`;
    box.querySelector('canvas,p')?.remove(); box.prepend(r.canvas);
    placeRect();
    const over = $('#over'); if (over) over.hidden = r.fits;
  } catch (e) {
    if (no === previewNo && box.isConnected) { box.querySelector('canvas,p')?.remove(); box.insertAdjacentHTML('afterbegin', `<p class="note" style="padding:16px">${esc(e.message)}</p>`); }
  }
}

// 編集中の一言を保存。変わっていなければ何もしない。失敗したら false
async function saveMessage() {
  const el = $('#msg');
  if (!el) return true;
  const id = S.childId, sent = el.value.trim();
  if (sent === S.base) { localStorage.removeItem(draftKey(id)); return true; }
  return !!await run('保存しています…', async () => {
    let r = await call('saveMessage', { id, message: sent, base: S.base });
    if (r.conflict) {
      busy('');
      const v = await ask(`<p>ほかの人が先に書きかえています。どちらを使いますか？</p><h3>先に保存された文章</h3><p>${esc(r.child.一言) || '（空欄）'}</p><h3>あなたの文章</h3><p>${esc(sent) || '（空欄）'}</p>`,
        [['mine', 'あなたの文章'], ['theirs', '先の文章', 1], ['', 'やめる', 1]]);
      if (!v) return false;
      if (v === 'mine') r = await call('saveMessage', { id, message: sent, force: true });
      else el.value = r.child.一言;
    }
    Object.assign(childById(id), r.child); S.base = r.child.一言;
    localStorage.removeItem(draftKey(id));
    toast('保存しました');
    return true;
  });
}

// ---------- デザイン ----------
function sampleChild() {
  const cls = classOf(S.target) || S.data.classes[0];
  const has = cls && childrenOf(cls.id).find(c => c.一言);
  return {
    child: has || { 園児名: '山田 花子', 呼び名: 'はなちゃん', 一言: 'いつも元気なあいさつをありがとう。お友だちにやさしく声をかける姿に、先生たちも笑顔をもらっています。今年もたくさん遊ぼうね！' },
    garden: S.data.fullName, className: cls?.クラス名 || 'クラス名',
  };
}

async function openDesign() {
  const d = findDesign(S.target) ? pick(findDesign(S.target)) : designFor('');
  S.edit = { cfg: d.cfg, imageId: d.imageId, imageData: '', image: null };
  S.dirty = false;
  if (d.imageId) await run('画像を読み込んでいます…', async () => { S.edit.image = await loadImage(d.imageId); });
}
const pick = d => ({ cfg: { ...DEFAULT_CONFIG(), ...JSON.parse(d.設定JSON) }, imageId: d.画像id });

function renderDesign() {
  if (!S.edit) { openDesign().then(() => { if (S.page === 'design' && S.edit) renderDesign(); }); $('#main').innerHTML = ''; return; }
  const c = S.edit.cfg, isImg = c.template === 'image', byClass = S.data.mode === 'class';
  const opt = (list, cur) => list.map(([v, l]) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${l}</option>`).join('');
  $('#main').innerHTML = `
    <div class="panel"><h3>通信面のデザイン</h3>
      <div class="chips" style="margin-bottom:6px"><button class="chip" data-act="mode" data-v="garden" ${attr(!byClass)}>園で共通</button><button class="chip" data-act="mode" data-v="class" ${attr(byClass)}>クラス毎</button></div>
      <p class="note">${byClass ? 'クラスを選んでデザインを作ります。作っていないクラスには「園共通」のデザインが使われます。' : '全クラスに同じデザインを使います。'}</p>
      ${byClass ? `<div class="chips" style="margin:10px 0 0"><button class="chip" data-act="target" data-v="" ${attr(!S.target)}>園共通</button>${S.data.classes.map(k => `<button class="chip" data-act="target" data-v="${k.id}" ${attr(k.id === S.target)}>${esc(k.クラス名)}${findDesign(k.id) ? '' : '（未作成）'}</button>`).join('')}</div>` : ''}
    </div>
    <div class="two"><div class="stick"><div class="prev" id="prev"><div class="rect" id="rect" aria-hidden="true"><b>⤡</b></div></div>
      <p class="note" style="text-align:center;margin-bottom:12px">点線の枠がコメント欄です。動かすと位置、右下の角で大きさが変わります。</p></div>
    <div>
      <div class="panel"><h3>絵がら</h3>
        <div class="tpls">${Object.entries(TEMPLATES).map(([k, t]) => `<button data-act="tpl" data-v="${k}" ${attr(c.template === k)}><canvas data-tpl="${k}" width="150" height="222"></canvas>${t.label}</button>`).join('')}
          <button data-act="upload" ${attr(isImg)}><span class="up">＋</span>自分の画像</button></div>
        <input type="file" id="file" accept="image/png,image/jpeg,image/webp" hidden>
        ${isImg ? '<p class="note">Canvaなどで作ったPNG・JPG画像を使っています。「自分の画像」をもう一度押すと差しかえられます。あいさつ文は画像の中に入れておいてください。</p>' : `
        <label class="f">年<input type="number" data-k="year" min="2020" max="2099" value="${esc(c.year)}"></label>
        <label class="f">あいさつ<textarea data-k="greeting" rows="2">${esc(c.greeting)}</textarea></label>
        <label class="f">そえる文<textarea data-k="sub" rows="2">${esc(c.sub)}</textarea></label>
        <label class="f">差出人（{園} と {クラス} は自動で入れかわります）<textarea data-k="sign" rows="2">${esc(c.sign)}</textarea></label>`}
      </div>
      <div class="panel"><h3>コメント欄</h3>
        <label class="ck"><input type="checkbox" data-k="showName" ${c.showName ? 'checked' : ''}>園児の名前を入れる</label>
        <label class="f">名前の書き方（{名前} が園児の呼び名になります）<input type="text" data-k="nameFormat" maxlength="60" value="${esc(c.nameFormat)}"></label>
        <label class="f">文字の種類<select class="in" data-k="font">${opt(Object.entries(FONTS).map(([k, f]) => [k, f.label]), c.font)}</select></label>
        <label class="f">文字の大きさ（長い文は自動で小さくなります）<input type="range" data-k="size" min="30" max="90" value="${esc(c.size)}"></label>
        <label class="f">文字のそろえ方<select class="in" data-k="align">${opt([['left', '左そろえ'], ['center', '中央そろえ']], c.align)}</select></label>
        <label class="f">欄の背景<select class="in" data-k="box">${opt([['white', '白'], ['half', '半透明の白'], ['none', 'なし']], c.box)}</select></label>
        <label class="f">文字の色<input type="color" data-k="color" value="${esc(c.color)}"></label>
      </div>
      <div class="btns"><button class="btn" data-act="saveDesign">このデザインを保存</button>${S.target && findDesign(S.target) ? '<button class="btn sub" data-act="dropDesign">園共通のデザインにもどす</button>' : ''}</div>
    </div></div>`;
  document.querySelectorAll('[data-tpl]').forEach(cv => { const x = cv.getContext('2d'); x.scale(150 / CARD_W, 222 / CARD_H); TEMPLATES[cv.dataset.tpl].draw(x); });
  placeRect(); preview();
}

function placeRect() {
  const el = $('#rect'); if (!el) return;
  const r = S.edit.cfg.rect;
  Object.assign(el.style, { left: r.x * 100 + '%', top: r.y * 100 + '%', width: r.w * 100 + '%', height: r.h * 100 + '%' });
}

document.addEventListener('pointerdown', e => {
  const el = e.target.closest('#rect'); if (!el) return;
  e.preventDefault(); el.setPointerCapture(e.pointerId);
  const box = $('#prev').getBoundingClientRect(), r = S.edit.cfg.rect, o = { ...r }, resize = e.target.tagName === 'B', x0 = e.clientX, y0 = e.clientY;
  const lim = (v, a, b) => Math.min(b, Math.max(a, v));
  el.onpointermove = m => {
    const dx = (m.clientX - x0) / box.width, dy = (m.clientY - y0) / box.height;
    if (resize) { r.w = lim(o.w + dx, .2, 1 - r.x); r.h = lim(o.h + dy, .08, 1 - r.y); }
    else { r.x = lim(o.x + dx, 0, 1 - r.w); r.y = lim(o.y + dy, 0, 1 - r.h); }
    S.dirty = true; placeRect(); previewSoon();
  };
  el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; };
});

async function useFile(file) {
  if (!file) return;
  await run('画像を読み込んでいます…', async () => {
    const url = URL.createObjectURL(file);
    try {
      let im;
      try { im = await toImage(url); } catch (e) { throw new Error('この画像は読み込めません。PNGかJPGで保存し直してください'); }
      const k = Math.min(1, CARD_H / Math.max(im.naturalWidth, im.naturalHeight));
      const cv = document.createElement('canvas');
      cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k);
      const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, cv.width, cv.height);
      let q = .92, data = cv.toDataURL('image/jpeg', q);
      while (data.length > 1.8e6 && q > .5) { q -= .08; data = cv.toDataURL('image/jpeg', q); }
      S.edit.imageData = data; S.edit.image = await toImage(data); S.edit.imageId = '';
      S.edit.cfg.template = 'image'; S.dirty = true;
      renderDesign();
    } finally { URL.revokeObjectURL(url); }
  });
}

async function leaveOk() {
  if (S.page === 'message' && S.childId) return saveMessage();
  if (S.csv) { if (!await confirmBox('CSVの取り込みをやめて移動しますか？', '移動する')) return false; S.csv = null; }
  if (S.page === 'design' && S.dirty) return !!await confirmBox('デザインの変更がまだ保存されていません。保存せずに移動しますか？', '保存せずに移動');
  return true;
}

// ---------- 画像出力 ----------
const safeName = s => s.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim();
// 同じクラスに同姓同名がいるときは、送り先をまちがえないよう呼び名もつける
const twin = c => c.呼び名 && childrenOf(c.クラスid).some(x => x !== c && x.園児名 === c.園児名);
const fileBase = c => safeName(`${c.園児名}${twin(c) ? `（${c.呼び名}）` : ""}_${classOf(c.クラスid).クラス名}_年賀状${designFor(c.クラスid).cfg.year}`);

function renderOutput() {
  if (!S.data.classes.length) { $('#main').innerHTML = noRoster(); return; }
  const list = childrenOf(S.classId), ready = list.filter(c => c.一言 && !isSkip(c)), all = S.data.children.filter(c => c.一言 && !isSkip(c));
  const empty = list.filter(c => !c.一言 && !isSkip(c));
  $('#main').innerHTML = `${classChips()}
    ${empty.length ? `<div class="alert">一言がまだの園児が${empty.length}人います（${empty.map(c => esc(c.園児名)).join('、')}）。この園児の画像は書き出されません。</div>` : ''}
    <div class="panel"><div class="btns"><button class="btn" data-act="zip" data-v="${S.classId}" ${ready.length ? '' : 'disabled'}>${esc(classOf(S.classId).クラス名)}をまとめて書き出す（${ready.length}人）</button>
      <button class="btn sub" data-act="zip" data-v="" ${all.length ? '' : 'disabled'}>全クラスをまとめて書き出す（${all.length}人）</button></div>
      <p class="note" style="margin-top:8px">園児1人につき1枚の画像を、1つのZIPファイルにまとめて書き出します。ファイル名は「園児名_クラス名_年賀状」です。</p></div>
    <ul class="list">${list.map(c => `<li><span class="grow"><span class="name">${esc(c.園児名)}</span><span class="msg" style="display:block">${esc(c.一言)}</span></span>${isSkip(c) ? '<span class="tag">送らない</span>' : c.一言 ? `<button class="btn sub small" data-act="one" data-v="${c.id}">確認・書き出し</button>` : '<span class="tag warn">まだ</span>'}</li>`).join('')}</ul>`;
}

function saveBlob(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
const toJpeg = cv => new Promise((ok, ng) => cv.toBlob(b => (b ? ok(b) : ng(new Error('画像を作れませんでした'))), 'image/jpeg', .93));

async function exportOne(id) {
  const r = await run('画像を作っています…', async () => {
    await load();
    const ch = childById(id);
    if (!ch || !ch.一言 || isSkip(ch)) { render(); throw new Error('この園児の画像は書き出せません。内容を確認してください'); }
    const out = await renderCard(await cardFor(ch));
    return { ...out, blob: await toJpeg(out.canvas), name: fileBase(ch) + '.jpg' };
  });
  if (!r) return;
  const url = URL.createObjectURL(r.blob), file = new File([r.blob], r.name, { type: 'image/jpeg' });
  const share = matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] });
  const v = await ask(`${problem(r) ? `<div class="alert">${problem(r)}</div>` : ''}<img src="${url}" alt="できあがりの年賀状" style="display:block;max-width:100%;max-height:60dvh;margin:0 auto 10px;border:1px solid var(--br)"><p class="note">${esc(r.name)}</p>`,
    [['save', '書き出す'], ...(share ? [['share', '共有・写真に保存', 1]] : []), ['', 'とじる', 1]]);
  if (v === 'save') saveBlob(r.blob, r.name);
  if (v === 'share') navigator.share({ files: [file] }).catch(e => { if (e.name !== 'AbortError') toast('共有できませんでした。「書き出す」をお使いください', true); });
  URL.revokeObjectURL(url);
}
const problem = r => (!r.fits ? '文章がコメント欄に入りきっていません。' : '') + (!r.fontOk ? '文字の種類を読み込めず、別の文字で描かれています。' : '');

async function exportZip(cid) {
  const res = await run('最新の一言を読み込んでいます…', async () => {
    await load();
    const list = S.data.classes.filter(c => !cid || c.id === cid).flatMap(c => childrenOf(c.id)).filter(c => c.一言 && !isSkip(c));
    if (!list.length) throw new Error('書き出せる園児がいません');
    const files = [], bad = [], used = new Set();
    for (const [i, ch] of list.entries()) {
      busy(`画像を作っています… ${i + 1}／${list.length}人`);
      const r = await renderCard(await cardFor(ch));
      if (problem(r)) bad.push(`${ch.園児名}：${problem(r)}`);
      const base = (cid ? '' : safeName(classOf(ch.クラスid).クラス名) + '/') + fileBase(ch);
      let name = base; for (let n = 2; used.has(name); n++) name = `${base}(${n})`; // 同姓同名
      used.add(name);
      files.push({ name: name + '.jpg', blob: await toJpeg(r.canvas) });
      r.canvas.width = r.canvas.height = 0; // iPhoneのメモリ節約
    }
    busy('ZIPにまとめています…');
    return { zip: await makeZip(files), bad, n: files.length };
  });
  if (!res) return;
  render();
  if (res.bad.length && !await confirmBox(`確認が必要な画像があります。\n\n${res.bad.join('\n')}`, 'このまま書き出す')) return;
  saveBlob(res.zip, safeName(`年賀状_${Device.garden}_${cid ? classOf(cid).クラス名 : '全クラス'}`) + '.zip');
  toast(`${res.n}人分を書き出しました`);
}

// ---------- 名簿 ----------
function renderRoster() {
  if (S.csv) return renderCsv();
  const cls = classOf(S.classId), first = !S.data.classes.length;
  $('#main').innerHTML = `
    <form class="panel" id="fullName"><h3>園の正式な名前</h3><div class="btns"><input type="text" name="full" maxlength="40" required value="${esc(S.data.fullName)}" aria-label="園の正式な名前" style="flex:1;width:auto;min-width:0"><button class="btn sub">変更</button></div></form>
    ${first ? `<form class="panel" id="firstClasses"><h3>クラスをまとめて作る</h3>
      <p class="note">同じ年齢に2組あるときは「ゆき組、はな組」のように「、」で区切ります。クラスがない年齢は空欄のままにします。あとから変更・追加もできます。</p>
      <div class="ages">${AGES.map(a => `<label for="age${a}">${a}歳児</label><input type="text" id="age${a}" data-age="${a}" maxlength="120" value="${esc(DEFAULT_CLASSES[Device.garden]?.[a] || '')}">`).join('')}</div><button class="btn">この内容で作る</button></form>` : `
    <div class="panel"><h3>CSVから園児を取り込む</h3><p class="note" style="margin-bottom:10px">全クラスをまとめて取り込めます。読み込んだあと、どの列が名前・クラスかを確認してから登録します。</p>
      <button class="btn" data-act="csvPick">CSVファイルを選ぶ</button><input type="file" id="csvFile" accept=".csv,.txt,text/csv" hidden></div>
    ${classChips()}`}
    ${cls ? `<h2>${esc(classLabel(cls))}（${childrenOf(cls.id).length}人）</h2>
    <div class="btns" style="margin-bottom:12px"><button class="btn sub small" data-act="renameClass">クラス名・年齢を変える</button><button class="btn sub small" data-act="delClass">クラスを削除</button></div>
    <ul class="list">${childrenOf(cls.id).map(c => `<li class="tap"><button data-act="child" data-v="${c.id}"><span class="grow"><span class="name">${esc(c.園児名)}</span><span class="msg" style="display:block">年賀状での呼び名：${esc(callName(c))}</span></span>${isSkip(c) ? '<span class="tag">送らない</span>' : ''}<span class="note">編集</span></button></li>`).join('') || '<li class="note">まだ園児がいません</li>'}</ul>
    <form class="panel" id="addChildren"><h3>${esc(cls.クラス名)}に園児を追加</h3>
      <label class="f">1行に1人ずつ、「園児名、呼び名」の順に書きます。Excelの2列をそのまま貼り付けることもできます。<textarea name="list" rows="6" required placeholder="山田 花子、はなちゃん&#10;佐藤 太郎、たろうくん"></textarea></label>
      <p class="note" style="margin-bottom:10px">呼び名を書かないときは「山田 花子さん」のようになります。</p><button class="btn">追加</button></form>
    <form class="panel" id="addClass"><h3>クラスを追加</h3><p class="note" style="margin-bottom:8px">同じ年齢のクラスをいくつでも作れます。</p><div class="btns"><select class="in" name="age" aria-label="年齢" style="width:auto">${ageOptions('')}</select><input type="text" name="name" maxlength="30" required placeholder="例）はな組" aria-label="クラス名" style="flex:1;width:auto;min-width:120px"><button class="btn">追加</button></div></form>` : ''}`;
}

async function editChild(id) {
  const c = childById(id);
  const v = await ask(`<h2>園児の編集</h2>
    <label class="f">園児名（画像のファイル名に使います）<input type="text" id="cName" maxlength="40" required value="${esc(c.園児名)}"></label>
    <label class="f">呼び名（年賀状に入ります）<input type="text" id="cNick" maxlength="40" value="${esc(c.呼び名)}" placeholder="例）はなちゃん"></label>
    <label class="f">クラス<select class="in" id="cClass">${S.data.classes.map(k => `<option value="${k.id}" ${k.id === c.クラスid ? 'selected' : ''}>${esc(classLabel(k))}</option>`).join('')}</select></label>
    <label class="ck" style="margin-bottom:12px"><input type="checkbox" id="cSkip" ${isSkip(c) ? 'checked' : ''}>年賀状を送らない（喪中など）</label>`,
    [['save', '保存'], ['', 'やめる', 1], ['del', '削除', 1]]);
  if (v === 'save') change('保存しています…', 'updateChild', { id, name: $('#cName').value, nick: $('#cNick').value, classId: $('#cClass').value, skip: $('#cSkip').checked });
  if (v === 'del' && await confirmBox(`${c.園児名}さんを名簿から削除しますか？書いた一言も見られなくなります。`, '削除する')) change('削除しています…', 'deleteChild', { id });
}

// 送信 → 取り直し → 描き直し
const change = (msg, action, body, after) => run(msg, async () => { const r = await call(action, body); after?.(r); await load(); render(); return true; });

// ---------- 操作 ----------
const go = fn => async v => { if (await leaveOk()) { S.dirty = false; S.edit = null; await fn(v); render(); window.scrollTo(0, 0); } };
const step = d => async () => {
  if (!await saveMessage()) return;
  const ch = childById(S.childId), list = childrenOf(ch.クラスid);
  S.childId = list[list.indexOf(ch) + d]?.id || ''; render(); window.scrollTo(0, 0);
};

const ACT = {
  page  : go(async v => { S.page = v; S.childId = ''; await run('読み込んでいます…', load); }),
  class : go(v => { S.classId = v; }),
  target: go(v => { S.target = v; }),
  open  : v => { S.childId = v; render(); window.scrollTo(0, 0); },
  loginKind: () => { S.admin = !S.admin; render(); },
  logout: async () => {
    if (!await leaveOk()) return;
    await run('ログアウトしています…', () => call('logout'));
    Device.token = ''; Object.assign(S, { data: null, childId: '', target: '', edit: null, dirty: false, csv: null, admin: false }); images.clear(); render();
  },
  back  : go(() => { S.childId = ''; }),
  save  : () => saveMessage(),
  next  : step(1),
  prevChild: step(-1),
  mode  : async v => { if (v !== S.data.mode && await leaveOk()) { S.dirty = false; S.edit = null; if (v === 'garden') S.target = ''; change('切り替えています…', 'setMode', { mode: v }); } },
  tpl   : v => { const c = S.edit.cfg; if (c.template === v) return; c.template = v; c.rect = { ...TEMPLATES[v].rect }; S.dirty = true; renderDesign(); },
  upload: () => {
    const e = S.edit;
    if (e.image && e.cfg.template !== 'image') { e.cfg.template = 'image'; S.dirty = true; renderDesign(); } else $('#file').click();
  },
  saveDesign: () => run('デザインを保存しています…', async () => {
    const e = S.edit, isImg = e.cfg.template === 'image';
    await call('saveDesign', { classId: S.target, config: e.cfg, imageId: isImg ? e.imageId : '', imageData: isImg ? e.imageData : '' });
    await load(); S.edit = null; S.dirty = false; render(); toast('デザインを保存しました');
  }),
  dropDesign: async () => { if (await confirmBox('このクラスのデザインを消して、園共通のデザインを使いますか？', '園共通にもどす')) change('もどしています…', 'deleteDesign', { classId: S.target }, () => { S.edit = null; S.dirty = false; }); },
  zip   : exportZip,
  one   : exportOne,
  child : editChild,
  csvPick: () => $('#csvFile').click(),
  csvStop: () => { S.csv = null; render(); },
  csvSave: importCsv,
  csvRest, csvHonor, csvReorder,
  renameClass: async () => {
    const c = classOf(S.classId);
    if (await ask(`<label class="f">クラス名<input type="text" id="kName" maxlength="30" required value="${esc(c.クラス名)}"></label><label class="f">年齢<select class="in" id="kAge">${ageOptions(c.年齢)}</select></label>`, [['yes', '保存'], ['', 'やめる', 1]])) change('保存しています…', 'updateClass', { id: c.id, name: $('#kName').value, age: $('#kAge').value });
  },
  delClass: async () => {
    const c = classOf(S.classId);
    if (childrenOf(c.id).length) return toast('園児が残っているクラスは削除できません', true);
    if (await confirmBox(`「${c.クラス名}」を削除しますか？`, '削除する')) change('削除しています…', 'deleteClass', { id: c.id });
  },
};

document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) ACT[b.dataset.act](b.dataset.v); });

document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'msg') {
    if (t.value.trim() === S.base) localStorage.removeItem(draftKey(S.childId)); else localStorage.setItem(draftKey(S.childId), t.value);
    showCount(); previewSoon();
  } else if (t.dataset.k) {
    S.edit.cfg[t.dataset.k] = t.type === 'checkbox' ? t.checked : t.value; S.dirty = true; previewSoon();
  }
});

document.addEventListener('change', async e => {
  if (e.target.id === 'file') useFile(e.target.files[0]);
  if (e.target.id === 'csvFile') openCsv(e.target.files[0]);
  if (e.target.dataset.csv) setCsv(e.target);
  if (e.target.id === 'loginGarden') { S.loginGarden = e.target.value; render(); }
  if (e.target.id === 'garden') {
    const v = e.target.value;
    if (!await leaveOk()) { e.target.value = Device.garden; return; }
    const old = Device.garden; Device.garden = v;
    if (await run('読み込んでいます…', async () => { await load(); return true; })) { S.childId = S.target = ''; S.edit = null; S.dirty = false; } else Device.garden = old;
    render();
  }
});

document.addEventListener('submit', e => {
  const f = e.target;
  if (f.method === 'dialog') return;
  e.preventDefault();
  if (f.id === 'login') doLogin(f);
  if (f.id === 'addClass') change('追加しています…', 'addClasses', { list: [{ name: f.elements.name.value, age: f.elements.age.value }] }, c => { S.classId = c.id; });
  if (f.id === 'fullName') change('保存しています…', 'setFullName', { name: f.elements.full.value }, () => toast('園の名前を変更しました'));
  if (f.id === 'firstClasses') {
    const list = [...f.querySelectorAll('[data-age]')].flatMap(i => i.value.split(/[、,，]/).map(n => ({ name: n.trim(), age: i.dataset.age }))).filter(x => x.name);
    change('クラスを作っています…', 'addClasses', { list }, c => { S.classId = c.id; });
  }
  if (f.id === 'addChildren') {
    const list = f.elements.list.value.split(/\r?\n/).map(l => l.split(/[\t,、，]/)).map(([name, nick]) => ({ name: (name || '').trim(), nick: (nick || '').trim() })).filter(x => x.name);
    change('追加しています…', 'addChildren', { classId: S.classId, list });
  }
});

window.addEventListener('beforeunload', e => { if (S.dirty) e.preventDefault(); });

async function start() {
  localStorage.removeItem('nenga_pass'); // 以前の合言葉
  if (Device.garden && Device.token) await run('読み込んでいます…', load);
  render();
}
start();
