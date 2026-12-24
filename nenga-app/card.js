// ============================================================
//  年賀状の絵を描く（プレビューも出力も同じ関数を使う）
//  基準サイズ: はがき 100×148mm を 300dpi にした 1181×1748px
// ============================================================
const CARD_W = 1181, CARD_H = 1748;

const FONTS = {
  klee  : { label: 'ペン字風',   css: '"Klee One"',        weight: 600 },
  yomogi: { label: '手書き風',   css: '"Yomogi"',          weight: 400 },
  maru  : { label: '丸ゴシック', css: '"Zen Maru Gothic"', weight: 500 },
  kaisei: { label: '明朝風',     css: '"Kaisei Decol"',    weight: 500 },
};
const fontStr = (key, size) => { const f = FONTS[key] || FONTS.klee; return `${f.weight} ${size}px ${f.css}, "Hiragino Maru Gothic ProN", "Yu Gothic", sans-serif`; };

const nengaYear = () => { const d = new Date(); return d.getMonth() >= 2 ? d.getFullYear() + 1 : d.getFullYear(); };
const kanjiNum = n => { const k = '〇一二三四五六七八九'; return n < 10 ? k[n] : (n >= 20 ? k[Math.floor(n / 10)] : '') + '十' + (n % 10 ? k[n % 10] : ''); };
const wareki = y => (y === 2019 ? '令和元年' : '令和' + kanjiNum(y - 2018) + '年');

// ---------- イラスト部品 ----------
function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); }
function ellipse(c, x, y, rx, ry, rot = 0) { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); }
function roundRect(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

// もこもこの輪郭：丸を並べ、先に線、あとから塗りで中の線を消す
function fluff(c, blobs, fill, line, lw) {
  c.strokeStyle = line; c.lineWidth = lw * 2; c.fillStyle = fill;
  blobs.forEach(([x, y, r]) => { circle(c, x, y, r); c.stroke(); });
  blobs.forEach(([x, y, r]) => { circle(c, x, y, r); c.fill(); });
}

function sheep(c, x, y, s, o = {}) {
  const wool = o.wool || '#FFFDF8', line = o.line || '#8A6A5A', skin = o.skin || '#F6D9C4';
  c.save(); c.translate(x, y); c.scale(s * (o.flip ? -1 : 1), s); c.lineCap = 'round'; c.lineJoin = 'round';
  // 足
  c.strokeStyle = line; c.lineWidth = 5; c.fillStyle = skin;
  [[-46, 88], [46, 88]].forEach(([fx, fy]) => { roundRect(c, fx - 17, fy - 20, 34, 52, 15); c.fill(); c.stroke(); });
  // 体
  const body = [[0, 20, 80]];
  for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2; body.push([Math.cos(a) * 84, 22 + Math.sin(a) * 66, 34]); }
  fluff(c, body, wool, line, 5);
  // 毛のくるくる
  c.strokeStyle = o.curl || '#E9D8C6'; c.lineWidth = 5;
  [[-76, 34], [78, 30], [-48, 74], [50, 76], [2, 82]].forEach(([cx, cy]) => { c.beginPath(); c.arc(cx, cy, 13, Math.PI * .1, Math.PI * 1.25); c.stroke(); });
  // 耳
  c.strokeStyle = line; c.lineWidth = 5; c.fillStyle = skin;
  ellipse(c, -74, -34, 27, 14, -.35); c.fill(); c.stroke();
  ellipse(c, 74, -34, 27, 14, .35); c.fill(); c.stroke();
  // 角
  if (o.horn !== false) [-1, 1].forEach(d => {
    c.fillStyle = '#E3B76B'; circle(c, d * 60, -66, 23); c.fill(); c.stroke();
    c.beginPath(); c.arc(d * 60, -66, 11, d > 0 ? Math.PI * .8 : Math.PI * .2, d > 0 ? Math.PI * 2.1 : -Math.PI * 1.1, d < 0); c.stroke();
  });
  // 顔
  c.fillStyle = skin; ellipse(c, 0, -22, 56, 51); c.fill(); c.stroke();
  // 前髪
  fluff(c, [[-34, -66, 20], [-12, -78, 24], [16, -78, 24], [36, -64, 19], [0, -62, 22]], wool, line, 5);
  // 目・ほっぺ・口
  c.fillStyle = '#4A352D';
  if (o.smile) { c.strokeStyle = '#4A352D'; [-24, 24].forEach(ex => { c.beginPath(); c.arc(ex, -18, 9, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }); }
  else [-24, 24].forEach(ex => { ellipse(c, ex, -22, 6.5, 8.5); c.fill(); });
  c.fillStyle = 'rgba(240,120,110,.45)'; [-37, 37].forEach(ex => { ellipse(c, ex, -3, 11, 7.5); c.fill(); });
  c.strokeStyle = '#4A352D'; c.lineWidth = 4;
  c.beginPath(); c.moveTo(-5, -9); c.lineTo(0, -4); c.lineTo(5, -9); c.moveTo(0, -4); c.lineTo(0, 2); c.stroke();
  c.beginPath(); c.arc(-6, 1, 6, 0, Math.PI * .95); c.stroke(); c.beginPath(); c.arc(6, 1, 6, .05 * Math.PI, Math.PI); c.stroke();
  // 首の鈴
  if (o.bell) {
    c.strokeStyle = '#D2473A'; c.lineWidth = 11; c.beginPath(); c.arc(0, -36, 72, Math.PI * .32, Math.PI * .68); c.stroke();
    c.strokeStyle = line; c.lineWidth = 4; c.fillStyle = '#F2C14E'; circle(c, 0, 46, 14); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-13, 45); c.lineTo(13, 45); c.moveTo(0, 48); c.lineTo(0, 58); c.stroke();
  }
  c.restore();
}

function ume(c, x, y, r, color, core = '#F6D36B') {
  c.save(); c.translate(x, y); c.fillStyle = color;
  for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / 5; circle(c, Math.cos(a) * r * .55, Math.sin(a) * r * .55, r * .48); c.fill(); }
  c.strokeStyle = core; c.fillStyle = core; c.lineWidth = r * .05;
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * r * .42, Math.sin(a) * r * .42); c.stroke(); circle(c, Math.cos(a) * r * .45, Math.sin(a) * r * .45, r * .055); c.fill(); }
  circle(c, 0, 0, r * .13); c.fill(); c.restore();
}

function cloud(c, x, y, s, color) {
  c.fillStyle = color;
  [[-70, 0, 38], [-28, -26, 48], [28, -16, 44], [72, 4, 34]].forEach(([dx, dy, r]) => { circle(c, x + dx * s, y + dy * s, r * s); c.fill(); });
  roundRect(c, x - 106 * s, y - 2 * s, 212 * s, 40 * s, 20 * s); c.fill();
}

function hill(c, y, amp, color, phase = 0) {
  c.fillStyle = color; c.beginPath(); c.moveTo(0, CARD_H); c.lineTo(0, y);
  for (let x = 0; x <= CARD_W; x += 20) c.lineTo(x, y + Math.sin(x / CARD_W * Math.PI * 2 + phase) * amp);
  c.lineTo(CARD_W, CARD_H); c.closePath(); c.fill();
}

function seigaiha(c, top, r, base, line) {
  c.save(); c.beginPath(); c.rect(0, top, CARD_W, CARD_H - top); c.clip();
  c.fillStyle = base; c.fillRect(0, top, CARD_W, CARD_H - top);
  c.lineWidth = 5; c.strokeStyle = line;
  for (let row = 0, y = top + r; y < CARD_H + r * 2; row++, y += r / 2) {
    for (let x = row % 2 ? 0 : -r; x < CARD_W + r * 2; x += r * 2) {
      [1, .7, .4].forEach((k, i) => { circle(c, x, y, r * k - 3); if (!i) { c.fillStyle = base; c.fill(); } c.stroke(); });
    }
  }
  c.restore();
}

function grad(c, stops) {
  const g = c.createLinearGradient(0, 0, 0, CARD_H);
  stops.forEach(([p, col]) => g.addColorStop(p, col)); c.fillStyle = g; c.fillRect(0, 0, CARD_W, CARD_H);
}

// ---------- 用意したデザイン ----------
// greet/sub/year/sign は文字の中心位置、rect はコメント欄（0〜1の割合）
const TEMPLATES = {
  hinode: {
    label: 'ひつじと初日の出', titleFont: 'maru',
    greet: { y: 268, size: 104, color: '#C23B2E' }, sub: { y: 462, size: 36, color: '#7A4A3C' },
    year: { y: 92, size: 46, color: '#C23B2E' }, sign: { y: 1652, size: 40, color: '#FFFFFF' },
    rect: { x: .09, y: .565, w: .82, h: .29 },
    draw(c) {
      grad(c, [[0, '#FFF3D9'], [.45, '#FFD9BF'], [1, '#FFEFD8']]);
      c.save(); c.translate(590, 800); c.fillStyle = 'rgba(255,255,255,.35)';
      for (let i = 0; i < 24; i++) { c.rotate(Math.PI / 12); c.beginPath(); c.moveTo(0, 0); c.lineTo(1500, -90); c.lineTo(1500, 90); c.fill(); }
      c.restore();
      c.fillStyle = '#EE6C4D'; circle(c, 590, 800, 245); c.fill();
      cloud(c, 170, 640, .95, 'rgba(255,255,255,.85)'); cloud(c, 1030, 690, .8, 'rgba(255,255,255,.85)');
      hill(c, 905, 22, '#A9CC8E'); hill(c, 960, 26, '#8DBB78', 2);
      sheep(c, 590, 790, 1.35, { bell: true });
      sheep(c, 315, 850, .85, { horn: false, smile: true }); sheep(c, 865, 850, .85, { horn: false });
      hill(c, 1560, 16, '#5B8F50', 1);
    },
  },
  march: {
    label: 'ひつじの行進', titleFont: 'maru',
    greet: { y: 262, size: 100, color: '#3B6E8F' }, sub: { y: 440, size: 36, color: '#4B6878' },
    year: { y: 92, size: 46, color: '#B84A38' }, sign: { y: 1668, size: 40, color: '#FFFFFF' },
    rect: { x: .09, y: .305, w: .82, h: .36 },
    draw(c) {
      grad(c, [[0, '#CFE9F5'], [.6, '#EAF6F3'], [1, '#FFF6E0']]);
      cloud(c, 130, 90, .8, '#FFFFFF'); cloud(c, 1060, 130, .7, '#FFFFFF'); cloud(c, 60, 480, .55, 'rgba(255,255,255,.8)'); cloud(c, 1130, 470, .5, 'rgba(255,255,255,.8)');
      hill(c, 1370, 26, '#BFE0B4'); hill(c, 1470, 20, '#9CCB92', 2.4);
      const wool = ['#FFFDF8', '#FFE3E1', '#FFF2C9', '#DFF0FF'];
      [[165, 1375, .92], [445, 1345, .98], [735, 1372, .94], [1015, 1350, .96]].forEach(([x, y, s], i) => sheep(c, x, y, s, { wool: wool[i], bell: i === 1, smile: i % 2 === 1, horn: i % 2 === 0 }));
      hill(c, 1575, 14, '#4F8F5C', 1);
      [[70, 1548], [310, 1535], [600, 1548], [880, 1530], [1110, 1540]].forEach(([x, y], i) => ume(c, x, y, 26, ['#FFFFFF', '#F7A8A0', '#FFE08A'][i % 3], '#E8A13A'));
    },
  },
  fuji: {
    label: '富士山', titleFont: 'kaisei',
    greet: { y: 285, size: 100, color: '#22385F' }, sub: { y: 470, size: 35, color: '#3C4B66' },
    year: { y: 110, size: 44, color: '#B8342B' }, sign: { y: 1640, size: 40, color: '#FFFFFF', plate: '#22385F' },
    rect: { x: .09, y: .575, w: .82, h: .285 },
    draw(c) {
      grad(c, [[0, '#FBF6EA'], [.35, '#FBE9D8'], [.55, '#F7D9C6'], [1, '#FBF6EA']]);
      c.fillStyle = '#D2473A'; circle(c, 860, 670, 125); c.fill();
      const side = (x0, y0, x1, y1, bend) => c.quadraticCurveTo((x0 + x1) / 2 + bend, (y0 + y1) / 2 + 60, x1, y1);
      c.fillStyle = '#4A6FA0'; c.beginPath(); c.moveTo(-60, 1010); side(-60, 1010, 470, 600, 60); c.lineTo(620, 600); side(620, 600, 1240, 1010, -70); c.fillStyle = '#4A6FA0'; c.closePath(); c.fill();
      c.save(); c.clip(); c.fillStyle = '#FFFFFF'; c.beginPath(); c.moveTo(250, 560); c.lineTo(840, 560); c.lineTo(790, 770);
      [[735, 725], [690, 800], [630, 735], [565, 815], [505, 738], [440, 795], [385, 735], [320, 775]].forEach(([x, y]) => c.lineTo(x, y)); c.closePath(); c.fill(); c.restore();
      hill(c, 985, 24, '#7C9BC2'); hill(c, 1100, 20, '#9DB6D3', 2);
      cloud(c, 190, 880, 1.05, '#FFFFFF'); cloud(c, 985, 905, 1.15, '#FFFFFF'); 
      seigaiha(c, 1400, 74, '#2E4C7C', '#8FAACF');
      ume(c, 100, 105, 62, '#D2473A'); ume(c, 205, 62, 36, '#F0A09A'); ume(c, 1090, 110, 56, '#F0A09A'); ume(c, 1000, 62, 32, '#D2473A');
    },
  },
  ume: {
    label: '梅のはな', titleFont: 'kaisei',
    greet: { y: 380, size: 100, color: '#A8322F' }, sub: { y: 590, size: 36, color: '#5C4038' },
    year: { y: 210, size: 44, color: '#8C6A2F' }, sign: { y: 1425, size: 40, color: '#5C4038' },
    rect: { x: .11, y: .41, w: .78, h: .36 },
    draw(c) {
      c.fillStyle = '#FCF7EC'; c.fillRect(0, 0, CARD_W, CARD_H);
      c.fillStyle = 'rgba(208,168,84,.38)';
      for (let i = 0; i < 90; i++) { const x = (i * 397) % CARD_W, y = (i * 719) % CARD_H, r = 4 + (i * 7) % 9; c.save(); c.translate(x, y); c.rotate(i); c.fillRect(-r / 2, -r / 2, r, r); c.restore(); }
      const branch = pts => { c.strokeStyle = '#6E4B3A'; c.lineCap = 'round'; c.lineJoin = 'round'; pts.forEach(([w, ...p]) => { c.lineWidth = w; c.beginPath(); c.moveTo(p[0], p[1]); c.quadraticCurveTo(p[2], p[3], p[4], p[5]); c.stroke(); }); };
      const corner = () => {
        branch([[20, -20, 60, 180, 60, 330, 150], [12, 180, 82, 230, 30, 330, 28], [9, 330, 150, 420, 190, 500, 130], [12, 60, 60, 70, 200, 45, 330], [8, 62, 200, 110, 250, 120, 320]]);
        ume(c, 105, 95, 74, '#D2473A'); ume(c, 262, 122, 56, '#F2A7A2'); ume(c, 335, 38, 44, '#D2473A'); ume(c, 58, 245, 52, '#F2A7A2'); ume(c, 428, 172, 36, '#FFFFFF', '#E0A93E'); ume(c, 122, 325, 32, '#D2473A');
        c.fillStyle = '#D2473A'; [[500, 130], [45, 335], [395, 122]].forEach(([x, y]) => { circle(c, x, y, 14); c.fill(); });
      };
      corner(); c.save(); c.translate(CARD_W, CARD_H); c.rotate(Math.PI); corner(); c.restore();
      sheep(c, 235, 1560, 1.05, { bell: true, smile: true });
      c.strokeStyle = 'rgba(184,140,60,.75)'; c.lineWidth = 4; c.strokeRect(34, 34, CARD_W - 68, CARD_H - 68);
    },
  },
};

// ログイン画面の上の絵（1000×560）
function drawLoginArt(cv) {
  const W = 1000, H = 560, c = cv.getContext('2d');
  c.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#FFF3D9'); g.addColorStop(1, '#FFD9BF'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.save(); c.translate(500, 400); c.fillStyle = 'rgba(255,255,255,.4)';
  for (let i = 0; i < 12; i++) { c.rotate(Math.PI / 6); c.beginPath(); c.moveTo(0, 0); c.lineTo(900, -75); c.lineTo(900, 75); c.fill(); }
  c.restore();
  c.fillStyle = '#EE6C4D'; circle(c, 500, 385, 165); c.fill();
  cloud(c, 150, 330, .7, 'rgba(255,255,255,.9)'); cloud(c, 860, 320, .65, 'rgba(255,255,255,.9)');
  const land = (y, a, col, ph) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 20) c.lineTo(x, y + Math.sin(x / W * Math.PI * 2 + ph) * a); c.lineTo(W, H); c.fill(); };
  land(465, 12, '#A9CC8E', 0);
  sheep(c, 500, 405, .95, { bell: true });
  sheep(c, 305, 440, .62, { horn: false, smile: true }); sheep(c, 695, 440, .62, { horn: false });
  land(528, 8, '#8DBB78', 2);
  ume(c, 62, 58, 62, '#D2473A'); ume(c, 158, 38, 38, '#F2A7A2'); ume(c, 48, 158, 36, '#F2A7A2'); ume(c, 132, 118, 22, '#FFFFFF', '#E0A93E');
  ume(c, 938, 58, 62, '#D2473A'); ume(c, 842, 38, 38, '#F2A7A2'); ume(c, 952, 158, 36, '#F2A7A2'); ume(c, 868, 118, 22, '#FFFFFF', '#E0A93E');
}

const DEFAULT_CONFIG = () => ({
  template: 'hinode', year: nengaYear(),
  greeting: 'あけまして\nおめでとうございます',
  sub: '旧年中は大変お世話になりました\n本年もどうぞよろしくお願いいたします',
  sign: '{園}　{クラス}',
  showName: true, nameFormat: '{名前}へ',
  font: 'klee', size: 50, color: '#4A352D', align: 'left', box: 'white',
  rect: { ...TEMPLATES.hinode.rect },
});

// ---------- 文字組み ----------
const segmenter = window.Intl && Intl.Segmenter ? new Intl.Segmenter('ja', { granularity: 'grapheme' }) : null;
const splitChars = s => (segmenter ? [...segmenter.segment(s)].map(x => x.segment) : Array.from(s));
const NO_START = '、。，．・：；？！?!,.)）］｝」』】〉》〜～ー…ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ々ゝゞ♪☆★♡♥';
const NO_END = '(（［｛「『【〈《';

function wrapText(c, str, width) {
  const out = [];
  str.split('\n').forEach(par => {
    let line = [];
    splitChars(par).forEach(ch => {
      if (line.length && c.measureText(line.join('') + ch).width > width) {
        const next = [ch];
        // 行頭に来てはいけない字は、前の字ごと次の行へ送る（送りすぎは3字まで）
        while (line.length > 1 && next.length < 4 && (NO_START.includes(next[0]) || NO_END.includes(line[line.length - 1]))) next.unshift(line.pop());
        out.push(line.join('')); line = next;
      } else line.push(ch);
    });
    out.push(line.join(''));
  });
  return out;
}

function drawLines(c, str, spec, font, maxW) {
  const lines = str.split('\n').filter(Boolean);
  if (!lines.length) return;
  let size = spec.size;
  c.font = fontStr(font, size);
  const widest = Math.max(...lines.map(l => c.measureText(l).width));
  if (widest > maxW) { size = size * maxW / widest; c.font = fontStr(font, size); }
  const lh = size * 1.4, top = spec.y - lh * (lines.length - 1) / 2;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  if (spec.plate) {
    const w = Math.min(widest, maxW) + 90, h = lh * lines.length + 30;
    c.fillStyle = spec.plate; roundRect(c, CARD_W / 2 - w / 2, spec.y - h / 2, w, h, h / 2); c.fill();
  }
  c.fillStyle = spec.color;
  lines.forEach((l, i) => c.fillText(l, CARD_W / 2, top + lh * i));
}

// コメント欄。入りきるまで文字を小さくする。最小でも入らなければ false
const MIN_TEXT = 26;
function drawComment(c, cfg, W, H, name, message) {
  const b = { x: cfg.rect.x * W, y: cfg.rect.y * H, w: cfg.rect.w * W, h: cfg.rect.h * H };
  if (cfg.box !== 'none') {
    c.fillStyle = cfg.box === 'white' ? '#FFFFFF' : 'rgba(255,255,255,.72)';
    roundRect(c, b.x, b.y, b.w, b.h, 34); c.fill();
  }
  const pad = cfg.box === 'none' ? 10 : Math.min(48, b.w * .06, b.h * .12), w = b.w - pad * 2, h = b.h - pad * 2;
  let size = Math.max(MIN_TEXT, Number(cfg.size) || 50), lines, nameSize, headH, lh, fits;
  for (;; size -= 1) {
    c.font = fontStr(cfg.font, size); lh = size * 1.5;
    lines = message ? wrapText(c, message, w) : [];
    nameSize = size * 1.08; headH = name ? nameSize * 1.75 : 0;
    fits = headH + lines.length * lh <= h;
    if (fits || size <= MIN_TEXT) break;
  }
  c.save(); c.beginPath(); c.rect(b.x, b.y, b.w, b.h); c.clip();
  c.fillStyle = cfg.color; c.textBaseline = 'middle';
  let y = b.y + pad + Math.max(0, (h - headH - lines.length * lh) / 2);
  if (name) {
    c.font = fontStr(cfg.font, nameSize);
    const nw = c.measureText(name).width;
    if (nw > w) c.font = fontStr(cfg.font, nameSize * w / nw);
    c.textAlign = 'left'; c.fillText(name, b.x + pad, y + nameSize * .7); y += headH;
  }
  c.font = fontStr(cfg.font, size); c.textAlign = cfg.align === 'center' ? 'center' : 'left';
  lines.forEach((l, i) => c.fillText(l, cfg.align === 'center' ? b.x + b.w / 2 : b.x + pad, y + lh * (i + .5)));
  c.restore();
  return fits;
}

// 日本語のWebフォントは文字ごとに分割配信されるため、使う文字を渡して読み込む
async function loadFonts(cfg, str) {
  const keys = new Set([cfg.font]);
  if (cfg.template !== 'image') keys.add(TEMPLATES[cfg.template].titleFont);
  const wait = Promise.all([...keys].map(k => document.fonts.load(`${FONTS[k].weight} 40px ${FONTS[k].css}`, str || 'あ')));
  try {
    const got = await Promise.race([wait, new Promise((_, ng) => setTimeout(() => ng(new Error('timeout')), 15000))]);
    return got.every(f => f.length > 0);
  } catch (e) { return false; }
}

const callName = ch => ch.呼び名 || ch.園児名 + 'さん';

// card = { cfg, image, child, garden, className } → { canvas, fits, fontOk }
// 毎回新しいcanvasに描くので、前の園児の内容が残ることはない
async function renderCard(card, width) {
  const cfg = card.cfg, isImg = cfg.template === 'image';
  const fill = s => String(s || '').replaceAll('{園}', card.garden).replaceAll('{クラス}', card.className);
  const name = cfg.showName ? String(cfg.nameFormat || '{名前}へ').replaceAll('{名前}', callName(card.child)) : '';
  const message = card.child.一言 || '';
  const greeting = fill(cfg.greeting), sub = fill(cfg.sub), sign = fill(cfg.sign), year = `${cfg.year}　${wareki(Number(cfg.year))}`;
  const fontOk = await loadFonts(cfg, name + message + greeting + sub + sign + year);

  let W = CARD_W, H = CARD_H;
  if (isImg) {
    if (!card.image) throw new Error('背景の画像がまだ読み込まれていません');
    const k = CARD_H / Math.max(card.image.naturalWidth, card.image.naturalHeight);
    W = Math.round(card.image.naturalWidth * k); H = Math.round(card.image.naturalHeight * k);
  }
  const scale = width ? width / W : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale);
  const c = canvas.getContext('2d'); c.scale(scale, scale);
  if (isImg) c.drawImage(card.image, 0, 0, W, H);
  else {
    const t = TEMPLATES[cfg.template];
    c.save(); t.draw(c); c.restore();
    drawLines(c, year, t.year, t.titleFont, W * .8);
    drawLines(c, greeting, t.greet, t.titleFont, W * .84);
    drawLines(c, sub, t.sub, t.titleFont, W * .84);
    drawLines(c, sign, t.sign, t.titleFont, W * .8);
  }
  const fits = drawComment(c, cfg, W, H, name, message);
  return { canvas, fits, fontOk };
}

// ---------- ZIP（無圧縮。JPEGは圧縮済みなのでこれで十分） ----------
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function crc32(u8) { let x = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) x = CRC[(x ^ u8[i]) & 255] ^ (x >>> 8); return (x ^ 0xFFFFFFFF) >>> 0; }

async function makeZip(files) {
  const parts = [], dir = [], d = new Date();
  const time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, date = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate();
  let pos = 0;
  for (const f of files) {
    const name = new TextEncoder().encode(f.name), data = new Uint8Array(await f.blob.arrayBuffer()), crc = crc32(data);
    const common = v => { // 日本語ファイル名はUTF-8（フラグ0x800）
      [[20, 2], [0x800, 2], [0, 2], [time, 2], [date, 2], [crc, 4], [data.length, 4], [data.length, 4], [name.length, 2], [0, 2]]
        .forEach(([n, size]) => { size === 2 ? v.dv.setUint16(v.p, n, true) : v.dv.setUint32(v.p, n, true); v.p += size; });
    };
    const lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); common({ dv: lh, p: 4 });
    const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); common({ dv: ch, p: 6 }); ch.setUint32(42, pos, true);
    parts.push(lh.buffer, name, data); dir.push(ch.buffer, name);
    pos += 30 + name.length + data.length;
  }
  const size = dir.reduce((n, x) => n + x.byteLength, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, size, true); end.setUint32(16, pos, true);
  return new Blob([...parts, ...dir, end.buffer], { type: 'application/zip' });
}
