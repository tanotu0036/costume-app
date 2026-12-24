// ============================================================
//  CSVから園児を取り込む
//  書き出し元で列の並びがちがうため、見出しから列を推測し、画面で直せるようにする
// ============================================================

// 文字コード：UTF-8として正しく読めなければ、Excelで多いShift_JISとみなす
function decodeCsv(buf) {
  const u = new Uint8Array(buf);
  if (u[0] === 0xFF && u[1] === 0xFE) return new TextDecoder('utf-16le').decode(u);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(u); }
  catch (e) { return new TextDecoder('shift_jis').decode(u); }
}

// "" で囲まれた値（中のカンマ・改行・""）にも対応
function parseCsv(str) {
  const head = str.split('\n', 1)[0], sep = !head.includes(',') && head.includes('\t') ? '\t' : ',';
  const out = []; let row = [], v = '', q = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (q) { if (ch !== '"') v += ch; else if (str[i + 1] === '"') { v += '"'; i++; } else q = false; }
    else if (ch === '"' && !v) q = true;
    else if (ch === sep) { row.push(v.trim()); v = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && str[i + 1] === '\n') i++; row.push(v.trim()); out.push(row); row = []; v = ''; }
    else v += ch;
  }
  row.push(v.trim()); out.push(row);
  return out.filter(r => r.some(Boolean));
}

const norm = s => String(s || '').normalize('NFKC').replace(/\s/g, '');
const NOT_CHILD = /保護者|父|母|兄|姉|弟|妹|緊急|担任|職員|園名|施設|かな|カナ|ふり|フリ|ID|番号|コード|名簿|一覧/i;

function guessColumns(cells) {
  const h = cells.map(norm), used = new Set();
  const find = (...res) => {
    for (const re of res) { const i = h.findIndex((x, n) => !used.has(n) && re.test(x) && !NOT_CHILD.test(x)); if (i >= 0) { used.add(i); return i; } }
    return -1;
  };
  const nick = find(/呼び名|愛称|ニックネーム|呼名/);
  const cls = find(/^(クラス|組|クラス名|組名|所属クラス)$/, /クラス|組名|学級/);
  let name = find(/^(園児名|園児氏名|児童名|児童氏名|氏名|名前|お名前|子ども名|子どもの名前)$/), last = -1;
  if (name < 0) { // 姓と名が別の列
    last = find(/^(姓|苗字|名字|氏)$/, /\(姓\)|姓$/);
    if (last >= 0) name = find(/^名$/, /\(名\)|の名$/, /^(園児|児童)?名$/);
    if (name < 0 && last >= 0) { used.delete(last); last = -1; }
  }
  if (name < 0) name = find(/(園児|児童|子ども|こども|お子).*(名|氏)/, /氏名|名前/);
  const birth = h.findIndex(x => /^(生年月日|誕生日)$/.test(x)), kana = h.findIndex(x => /^(園児|児童)?(名前|氏名|名)?\(?(かな|カナ|ふりがな|フリガナ)\)?$/.test(x));
  const sex = h.findIndex(x => /^(園児|児童)?(性別|男女)$/.test(x));
  return { last, name, nick: nick >= 0 ? nick : kana, cls, birth, kana, sex };
}
// はっきり男・女と書いてあるときだけ決める（1・2などの番号は意味が書き出し元でちがうため使わない）
function honorOf(v) {
  const n = norm(v).toLowerCase();
  return /^(男|男性|男子|男児|男の子|m|male)$/.test(n) ? 'くん' : /^(女|女性|女子|女児|女の子|f|female)$/.test(n) ? 'ちゃん' : '';
}

// 生年月日 → 今年度の何歳児クラスか（4月2日〜翌年4月1日生まれが同じ学年）
function ageClass(v) {
  const m = norm(v).match(/^(\d{4})[-\/.年](\d{1,2})[-\/.月](\d{1,2})日?/);
  if (!m) return '';
  const d = new Date(), year = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  const [y, mo, da] = m.slice(1).map(Number), born = mo > 4 || (mo === 4 && da >= 2) ? y : y - 1;
  const age = Math.max(0, year - born - 1);
  return born <= year && age <= 5 ? String(age) : '';
}
function bornKey(v) { const m = norm(v).match(/^(\d{4})[-\/.年](\d{1,2})[-\/.月](\d{1,2})/); return m ? m[1] + m[2].padStart(2, '0') + m[3].padStart(2, '0') : '99999999'; }
// その年齢のクラスが1つだけなら決まる。2組以上あるときは選んでもらう
function classOfAge(age) { const l = age ? S.data.classes.filter(c => c.年齢 === age) : []; return l.length === 1 ? l[0].id : ''; }
// ふりがなの列を呼び名に使うときは「ひらがなの下の名前＋くん・ちゃん」。性別の列がなければ選んでもらう
const byKana = c => c.map.nick >= 0 && c.map.nick === c.map.kana;
function nickDefaults(c) { c.given = byKana(c); c.suffix = ''; }
const toHira = s => s.normalize('NFKC').replace(/[\u30A1-\u30F6]/g, x => String.fromCharCode(x.charCodeAt(0) - 0x60));
const knownKids = () => new Set(S.data.children.map(c => norm(c.園児名)));
const knownIn = list => { const k = knownKids(); return list.filter(x => k.has(x.key)).length; };
// 登録できる子：まだ名簿になく、クラスと（ふりがなを使うなら）くん・ちゃんが決まっている
function csvReady(list) { const known = knownKids(); return list.filter(x => !known.has(x.key) && x.classId && !x.needHonor); }

// CSVのクラス名 → アプリのクラス。はっきりしないときは空のまま、選んでもらう
function guessClass(v) {
  const n = norm(v), short = s => norm(s).replace(/(組|ぐみ|クラス)$/, '');
  if (!n) return '';
  const only = list => (list.length === 1 ? list[0].id : '');
  const exact = S.data.classes.filter(c => norm(c.クラス名) === n || short(c.クラス名) === short(v));
  if (exact.length) return only(exact);
  const part = S.data.classes.filter(c => n.includes(norm(c.クラス名)));
  if (part.length) return only(part);
  const age = n.match(/^([0-5])歳児?(クラス|組)?$/);
  return age ? only(S.data.classes.filter(c => c.年齢 === age[1])) : '';
}

async function openCsv(file) {
  if (!file) return;
  await run('CSVを読み込んでいます…', async () => {
    if (file.size > 5e6) throw new Error('ファイルが大きすぎます。園児の名簿か確認してください');
    const buf = await file.arrayBuffer(), u = new Uint8Array(buf);
    if (u[0] === 0x50 && u[1] === 0x4B) throw new Error('これはExcelファイルです。Excelで「CSV」として保存し直してください');
    const rows = parseCsv(decodeCsv(buf));
    if (!rows.length) throw new Error('CSVの中身が空です');
    // 見出しの前に題名などの行があることもあるので、上から10行の中で探す
    let head = rows.slice(0, 10).findIndex(r => guessColumns(r).name >= 0);
    const map = head >= 0 ? guessColumns(rows[head]) : { last: -1, name: -1, nick: -1, cls: -1, birth: -1, kana: -1, sex: -1 };
    // 「所属」はクラスとは限らないので、中身がアプリのクラスと合うときだけ使う
    if (map.cls < 0 && head >= 0) {
      const i = rows[head].findIndex(x => norm(x) === '所属');
      if (i >= 0 && rows.slice(head + 1).some(r => guessClass(r[i]))) map.cls = i;
    }
    S.csv = { file: file.name, rows, head, map, suffix: '', cls: {}, assign: {}, honor: {}, open: map.name < 0 };
    nickDefaults(S.csv);
    render(); window.scrollTo(0, 0);
  });
}

function csvList() {
  const { rows, head, map, suffix, given, cls, assign, honor } = S.csv, kanaMode = byKana(S.csv), at = (r, i) => (i >= 0 ? r[i] || '' : '');
  const people = new Map(); // 登降園の記録のように1人が何行もあるCSVは、1人にまとめる
  rows.slice(head + 1).forEach(r => {
    const full = at(r, map.nick), raw = at(r, map.cls), age = ageClass(at(r, map.birth));
    let nick = given ? (/\s/.test(full) ? full.split(/\s+/).pop() : '') : full; // 姓と名の区切りがなければ使わない
    if (kanaMode) nick = toHira(nick);
    const name = [at(r, map.last), at(r, map.name)].filter(Boolean).join(' ').replace(/\s+/g, ' ');
    if (!name) return;
    const key = norm(name) + '\n' + raw, had = people.get(key);
    if (had) { had.count++; return; }
    const id = norm(name), kana = kanaMode && !!nick, hon = kana ? honor[id] || honorOf(at(r, map.sex)) : '';
    const base = map.cls < 0 ? classOfAge(age) : cls[raw] ?? guessClass(raw); // base = 自動の判定、classId = 手直し後
    people.set(key, { key: id, name, kana, honor: hon, needHonor: kana && !hon, nick: nick ? nick + (kana ? hon : suffix) : '',
      raw, count: 1, base, classId: assign[id] ?? base, order: toHira(at(r, map.kana)) || name, born: bornKey(at(r, map.birth)) });
  });
  // 月齢の高い順（生まれが早い順）。同じ日や生年月日がないときは、あいうえお順
  return [...people.values()].sort((a, b) => a.born.localeCompare(b.born) || a.order.localeCompare(b.order, 'ja'));
}

// クラスごとの列（0歳児が左）に園児を並べる。組と、くん・ちゃんはカードの中で直せる
function boardHTML(list) {
  const { map } = S.csv, known = knownKids(), kids = list.filter(x => !known.has(x.key)), wait = kids.filter(x => x.needHonor).length, none = kids.filter(x => !x.classId);
  const card = x => `<li class="kid"><b>${esc(x.name)}</b><small>${esc(callName({ 園児名: x.name, 呼び名: x.nick }))}</small>
    ${x.kana ? `<div class="pair" role="group" aria-label="${esc(x.name)}の呼び方">${['くん', 'ちゃん'].map(h => `<button data-act="csvHonor" data-v="${h}${esc(x.key)}" ${attr(x.honor === h)}>${h}</button>`).join('')}</div>` : ''}
    <select data-csv="move" data-key="${esc(x.key)}" aria-label="${esc(x.name)}の組"><option value="">組を選ぶ</option>${S.data.classes.map(c => `<option value="${c.id}" ${c.id === x.classId ? 'selected' : ''}>${esc(c.クラス名)}</option>`).join('')}</select></li>`;
  const col = (title, sub, l, cls = '') => `<section class="col ${cls}"><h4>${title}<small>${sub}　${l.length}人</small></h4><ul>${l.map(card).join('')}</ul></section>`;
  return `<div class="panel"><h3>クラス分け${wait ? `（くん・ちゃんがまだ：${wait}人）` : ''}</h3>
    <p class="note" style="margin-bottom:10px">${map.birth >= 0 && map.cls < 0 ? '生年月日から組を決めました。' : ''}組がちがう子は、名前の下の欄で変えられます。${kids.some(x => x.kana) ? (map.sex >= 0 ? 'くん・ちゃんは性別から付けました。押すと変えられます。' : 'このCSVには性別がないので、くん・ちゃんを選んでください。') : ''}</p>
    ${wait ? `<div class="btns" style="margin-bottom:12px"><span class="note">まだの${wait}人を全員</span><button class="btn sub small" data-act="csvRest" data-v="くん">くんにする</button><button class="btn sub small" data-act="csvRest" data-v="ちゃん">ちゃんにする</button></div>` : ''}
    ${list.length > kids.length ? `<div class="alert">${list.length - kids.length}人はもう名簿にいるので、ここには出していません。${map.birth >= 0 ? '<br><button class="btn sub small" style="margin-top:8px" data-act="csvReorder">名簿を月齢の高い順に並べ直す</button>' : ''}</div>` : ''}
    ${kids.length ? `<div class="board" id="board">${none.length ? col('組がまだ', '', none, 'none') : ''}${S.data.classes.map(c => col(esc(c.クラス名), ageLabel(c), kids.filter(x => x.classId === c.id))).join('')}</div>` : ''}</div>`;
}
function csvHonor(v) {
  const h = v.startsWith('くん') ? 'くん' : 'ちゃん';
  S.csv.honor[v.slice(h.length)] = h; redrawCsv();
}
// 少ないほうだけ押して、残りをまとめて決められるように
function csvRest(h) {
  const known = knownKids();
  csvList().forEach(x => { if (x.needHonor && !known.has(x.key)) S.csv.honor[x.key] = h; }); redrawCsv();
}
function redrawCsv() {
  const y = window.scrollY, x = $('#board')?.scrollLeft || 0;
  S.csv.open = !!$('#csvCols')?.open;
  renderCsv(); if ($('#board')) $('#board').scrollLeft = x; window.scrollTo(0, y);
}

function renderCsv() {
  const { rows, head, map, suffix, given, file } = S.csv;
  const width = Math.max(...rows.map(r => r.length));
  const cols = Array.from({ length: width }, (_, i) => (head >= 0 && rows[head][i]) || `${i + 1}列目（${(rows[head + 1] || [])[i] || '空'}）`);
  const sel = (k, label, none) => `<label class="f">${label}<select class="in" data-csv="${k}"><option value="-1">${none}</option>${cols.map((c, i) => `<option value="${i}" ${map[k] === i ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>`;
  const classOpts = cur => `<option value="">取り込まない</option>${S.data.classes.map(c => `<option value="${c.id}" ${c.id === cur ? 'selected' : ''}>${esc(classLabel(c))}</option>`).join('')}`;
  const list = map.name >= 0 ? csvList() : [], ok = csvReady(list);
  const counts = list.map(x => x.count).sort((a, b) => a - b), usual = counts[Math.floor(counts.length / 2)];
  const many = list.filter(x => x.count > usual);
  const merged = counts.some(n => n > 1) ? `<div class="alert">同じ名前の行をまとめて、${list.length}人として読み取りました。${many.length ? `次の子は行数がほかの子より多く、同姓同名の2人かもしれません：${esc(many.map(x => x.name).join('、'))}` : ''}</div>` : '';
  const raws = map.cls >= 0 ? [...new Set(list.map(x => x.raw))] : [];
  $('#main').innerHTML = `<h2>CSVから園児を取り込む</h2>
    ${merged}
    <details class="panel" id="csvCols" ${S.csv.open ? 'open' : ''}><summary>読み取り方を直す（${esc(file)}）</summary>
      <label class="f">見出しの行<select class="in" data-csv="head"><option value="-1">見出しなし</option>${rows.slice(0, 10).map((r, i) => `<option value="${i}" ${i === head ? 'selected' : ''}>${i + 1}行目：${esc(r.filter(Boolean).slice(0, 4).join('・').slice(0, 40))}</option>`).join('')}</select></label>
      ${sel('name', '園児の名前の列（姓と名が分かれているときは「名」の列）', '選んでください')}
      ${sel('last', '姓の列（姓と名が分かれているときだけ）', '使わない')}
      ${sel('nick', '呼び名の列（年賀状に入る名前）', '使わない')}
      ${map.nick >= 0 ? `<label class="ck" style="margin-bottom:8px"><input type="checkbox" data-csv="given" ${given ? 'checked' : ''}>下の名前だけを使う（姓と名が空白で区切られているとき）</label>
      ${byKana(S.csv) ? '' : `<label class="f">呼び名のうしろに付ける文字<input type="text" data-csv="suffix" maxlength="10" value="${esc(suffix)}" placeholder="例）さん"></label>`}` : ''}
      ${sel('birth', '生年月日の列（クラスの自動判定だけに使い、保存しません）', '使わない')}
      ${sel('sex', '性別の列（くん・ちゃんを付けるのに使い、保存しません）', '使わない')}
      ${sel('cls', 'クラスの列', 'なし（このあと画面でクラス分けする）')}</details>
    ${raws.length ? `<div class="panel"><h3>クラスの対応</h3>${raws.length > 40 ? '<div class="alert">種類が多すぎます。クラスの列が正しいか確認してください。</div>' : raws.map((r, i) => `<label class="f">CSVの「${esc(r || '空欄')}」（${list.filter(x => x.raw === r).length}人）<select class="in" data-csv="cls" data-i="${i}">${classOpts(list.find(x => x.raw === r).base)}</select></label>`).join('')}</div>` : ''}
    ${list.length ? boardHTML(list) : '<div class="alert">園児の名前の列が分かりません。「読み取り方を直す」で選んでください。</div>'}
    ${list.length > ok.length + knownIn(list) ? `<div class="alert">${list.length - ok.length - knownIn(list)}人は、組かくん・ちゃんがまだなので取り込みません。</div>` : ""}
    <div class="btns"><button class="btn" data-act="csvSave" ${ok.length ? '' : 'disabled'}>${ok.length}人を取り込む</button><button class="btn sub" data-act="csvStop">やめる</button></div>`;
  S.csv.raws = raws;
}

function setCsv(el) {
  const c = S.csv, k = el.dataset.csv;
  if (k === 'suffix') c[k] = el.value;
  else if (k === 'given') c.given = el.checked;
  else if (k === 'move') c.assign[el.dataset.key] = el.value;
  else if (k === 'cls' && el.dataset.i !== undefined) c.cls[c.raws[el.dataset.i]] = el.value;
  else if (k === 'head') { c.head = Number(el.value); if (c.head >= 0) { c.map = guessColumns(c.rows[c.head]); nickDefaults(c); } c.cls = {}; }
  else { c.map[k] = Number(el.value); if (k === 'cls') c.cls = {}; if (k === 'nick') nickDefaults(c); }
  redrawCsv();
}

// 登録ずみの子の順番だけを直す。一言や呼び名は変えない
async function csvReorder() {
  const ids = csvList().filter(x => x.born !== '99999999').flatMap(x => S.data.children.filter(c => norm(c.園児名) === x.key).map(c => c.id));
  const n = await run('並べ直しています…', async () => { const r = await call('reorderChildren', { ids: [...new Set(ids)] }); await load(); return r; });
  if (n === undefined) return;
  S.csv = null; render(); window.scrollTo(0, 0); toast(`${n}人を月齢の高い順に並べ直しました`);
}

async function importCsv() {
  const all = csvList(), wait = all.filter(x => x.classId && x.needHonor && !knownKids().has(x.key)).length;
  if (wait && !await confirmBox(`くん・ちゃんを選んでいない子が${wait}人います。この子たちを除いて取り込みますか？`, '除いて取り込む')) return;
  const list = csvReady(all).map(({ name, nick, classId }) => ({ name, nick, classId }));
  const r = await run('名簿に登録しています…', async () => { const x = await call('importChildren', { list }); await load(); return x; });
  if (!r) return;
  S.csv = null; render(); window.scrollTo(0, 0);
  if (r.skipped.length) await ask(`<p>${r.added}人を登録しました。</p><p>次の${r.skipped.length}人は、同じ名前がすでにあるため登録していません。同姓同名の別の子の場合は、名簿の「園児を追加」から登録してください。\n\n${esc(r.skipped.join('、'))}</p>`, [['ok', 'わかりました']]);
  else toast(`${r.added}人を登録しました`);
}
