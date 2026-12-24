// ============================================================
//  保育園 衣装管理アプリ — app.js（高速版）
//  画面切り替えはローカルキャッシュのみ使用→即時表示
//  APIコールは登録・更新・削除時のみ
// ============================================================

const App = document.getElementById('app');

const S = {
  costumes:[], photos:[], repertoires:[], usages:[], settings:{},
  gardenOrder:['西新','原','たの津','ちくし野'], myGarden:'西新',
  nav:'costumes', stack:[],
  declarations:[], happiouDates:{},
  fStatus:'', fCat:'', fAge:'', fYear:'', fGarden:'',
  curCostume:null, curRep:null,
  loaded:false, listMode:'grid', // 'grid' or 'list'
  scheduleConflictOnly:false,
  staffMap:{'西新':[],'原':[],'たの津':[],'ちくし野':[]},
  rehearsalDates:{'西新':[],'原':[],'たの津':[],'ちくし野':[]},
};
const GARDENS=['西新','原','たの津','ちくし野'];
const CATS=['オールインワン','パンツ','トップス','スカート','頭飾り','その他'];
const CAT_ICON={'オールインワン':'shirt-sport','パンツ':'wash-dry-p','トップス':'shirt','スカート':'diamond','頭飾り':'crown','その他':'dots'};
const CAT_CODE={'オールインワン':'A','パンツ':'P','トップス':'T','スカート':'S','頭飾り':'H','その他':'O'};
const AGES=['0歳児','1歳児','2歳児','3歳児','4歳児','5歳児'];
const AGE_COLOR={
  '0歳児':{bg:'#FFD6D6',color:'#B84444'},
  '1歳児':{bg:'#FFE8CC',color:'#B86622'},
  '2歳児':{bg:'#E8F8D0',color:'#4A8822'},
  '3歳児':{bg:'#D0F0E8',color:'#227766'},
  '4歳児':{bg:'#D0E4FF',color:'#2255AA'},
  '5歳児':{bg:'#EDD0FF',color:'#7733AA'},
};
function ageBadge(age,padding='2px 7px',fontSize='10px'){
  if(!age)return '';
  const c=AGE_COLOR[age]||{bg:'#F7F0E0',color:'#8A6A2E'};
  return `<span style="font-size:${fontSize};background:${c.bg};color:${c.color};border-radius:5px;padding:${padding};font-weight:700;white-space:nowrap">${esc(age)}</span>`;
}

// 年度セレクトHTML生成
function yearSelectHTML(id, selectedYear){
  const cur = selectedYear || new Date().getFullYear();
  return `<select id="${id}" style="width:100%;height:38px;border:0.5px solid var(--br2);border-radius:var(--r-sm);padding:0 10px;font-size:14px;font-weight:600;font-family:inherit;background:var(--bg2);color:var(--gr);cursor:pointer;outline:none">
    ${YEARS.map(y=>`<option value="${y}" ${y===cur?'selected':''}>${y}年度</option>`).join('')}
  </select>`;
}

function gBadge(n){const c={'西新':'nishi','原':'hara','たの津':'tano','ちくし野':'chiku'}[n];return n?`<span class="badge badge-${c}">${n}</span>`:'';}
function sBadge(s){const c=s==='現役'?'active':s==='修繕中'?'repair':'retire';return `<span class="badge badge-${c}">${s||''}</span>`;}
function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
// 演目のメイン写真URLを取得
function getRepMainPhotoURL(repId){
  const photos=S.photos.filter(p=>p.演目id===repId&&String(p.削除フラグ)!=='1');
  const main=photos.find(p=>p.種別==='メイン')||photos[0];
  return main?main.URL:'';
}

function orderedGardens(){return [S.myGarden,...S.gardenOrder.filter(g=>g!==S.myGarden)];}

// 発表会開催日の昇順で園を並べ替え（未設定の園は末尾）
function gardensByHappiouDate(gardens){
  return [...gardens].sort((a,b)=>{
    const ta=S.happiouDates[a]?new Date(S.happiouDates[a]).getTime():NaN;
    const tb=S.happiouDates[b]?new Date(S.happiouDates[b]).getTime():NaN;
    const va=isNaN(ta),vb=isNaN(tb);
    if(va&&vb)return gardens.indexOf(a)-gardens.indexOf(b);
    if(va)return 1;
    if(vb)return -1;
    return ta-tb;
  });
}

// ============================================================
//  localStorageキャッシュ（2回目以降の起動を高速化）
// ============================================================
const CACHE_KEY='costumeApp_v2';

function saveCache(d){
  try{localStorage.setItem(CACHE_KEY,JSON.stringify({t:Date.now(),...d}));}catch(e){}
}

function loadCache(){
  try{
    const s=localStorage.getItem(CACHE_KEY);
    if(!s)return null;
    const d=JSON.parse(s);
    if(Date.now()-d.t>30*60*1000)return null; // 30分で無効
    return d;
  }catch(e){return null;}
}

function applyData(d){
  S.costumes=(d.costumes||[]).filter(r=>String(r.削除フラグ)!=='1');
  S.photos=(d.photos||[]).filter(r=>String(r.削除フラグ)!=='1');
  S.repertoires=(d.repertoires||[]).filter(r=>String(r.削除フラグ)!=='1');
  S.usages=(d.usages||[]).filter(r=>String(r.削除フラグ)!=='1');
  S.declarations=(d.declarations||[]).filter(r=>String(r.取消フラグ)!=='1');
  S.happiouDates=d.happiouDates||{};
  S.settings=d.settings||{};
  S.staffMap=d.staffMap||{'西新':[],'原':[],'たの津':[],'ちくし野':[]};
  S.rehearsalDates=d.rehearsalDates||{'西新':[],'原':[],'たの津':[],'ちくし野':[]};
  // マイ園・表示順は端末ローカル設定（localStorage）を優先。なければデフォルト
  const localMy=localStorage.getItem('myGarden_local');
  const localOrder=localStorage.getItem('gardenOrder_local');
  S.myGarden=localMy||'西新';
  S.gardenOrder=(localOrder||'西新,原,たの津,ちくし野').split(',');
}

// 写真削除マーク共通関数（×押下でマーク、再押下で取消、保存で確定）
// 写真の長押しドラッグ並び替え（メイン入替を含む）
function bindPhotoDelBtns(selector, pendingSet, lblId, root){
  const scope=root||document.getElementById('activeModal')||document;
  scope.querySelectorAll(selector).forEach(btn=>{
    // 既存のonclickを上書き
    btn.onclick=null;
    btn.addEventListener('click',e=>{
      e.stopPropagation();
      const pid=btn.dataset.delph||btn.dataset.drp;
      if(!pid){console.warn('pid not found',btn);return;}
      const wrap=btn.closest('div[style]');
      if(pendingSet.has(pid)){
        pendingSet.delete(pid);
        if(wrap)wrap.style.opacity='1';
        btn.style.background='var(--rd)';
        btn.innerHTML='<i class="ti ti-x"></i>';
      }else{
        pendingSet.add(pid);
        if(wrap)wrap.style.opacity='0.3';
        btn.style.background='var(--gd)';
        btn.innerHTML='<i class="ti ti-rotate-clockwise"></i>';
      }
      const lbl=document.getElementById(lblId);
      if(lbl)lbl.textContent=pendingSet.size>0?`${pendingSet.size}件を削除予定（保存で確定）`:'';
    });
  });
}

// ============================================================
//  園のパスワード（入れるまでデータを出さない）
// ============================================================
let gateAsk=null; // 入力待ちのPromise
function askGate(){
  if(getGate())return Promise.resolve();
  if(gateAsk)return gateAsk;
  try{localStorage.removeItem(CACHE_KEY);}catch(e){}
  gateAsk=new Promise(ok=>{
    const el=document.createElement('div');
    el.id='gate';el.className='gate';
    let garden=localStorage.getItem('myGarden_local')||'';
    if(!GARDENS.includes(garden))garden='';
    el.innerHTML=`<form class="gate-box">
      <div class="gate-icon"><i class="ti ti-hanger"></i></div>
      <div class="gate-title">衣装管理</div>
      <div class="gate-note">園を選んで、園のパスワードを入力してください</div>
      <div class="chip-grid">${GARDENS.map(g=>`<button type="button" class="chip ${g===garden?'on':''}" data-g="${g}">${g}</button>`).join('')}</div>
      <input type="password" id="gatePass" autocomplete="off" placeholder="園のパスワード" aria-label="園のパスワード">
      <div class="gate-err" id="gateErr" role="alert"></div>
      <button class="btn-primary" id="gateBtn">進む</button>
    </form>`;
    document.body.appendChild(el);
    const pass=el.querySelector('#gatePass'),err=el.querySelector('#gateErr'),btn=el.querySelector('#gateBtn');
    el.querySelectorAll('.chip').forEach(b=>b.onclick=()=>{
      garden=b.dataset.g;err.textContent='';
      el.querySelectorAll('.chip').forEach(x=>x.classList.toggle('on',x===b));
      pass.focus();
    });
    el.querySelector('form').onsubmit=async e=>{
      e.preventDefault();
      if(btn.disabled)return;
      const g=garden,v=pass.value.trim();
      if(!g){err.textContent='園を選んでください';return;}
      if(!v){err.textContent='園のパスワードを入力してください';return;}
      err.textContent='';btn.disabled=true;btn.textContent='確認中...';
      try{
        const d=await post({action:'openGate',gateGarden:g,pass:v});
        if(!d.ok){err.textContent=d.error||'確認できませんでした';return;}
        setGate({garden:g,gate:d.data.gate});
        // はじめての端末は、選んだ園をマイ園にする
        try{if(!localStorage.getItem('myGarden_local')){localStorage.setItem('myGarden_local',g);S.myGarden=g;}}catch(e2){}
        el.remove();gateAsk=null;ok();
      }catch(e2){err.textContent='通信できませんでした。もう一度お試しください';}
      finally{btn.disabled=false;btn.textContent='進む';}
    };
  });
  return gateAsk;
}

let toastTimer;
function toast(msg,dur=2500){
  let t=document.getElementById('toast');
  if(!t){t=document.createElement('div');t.id='toast';t.className='toast';App.appendChild(t);}
  t.textContent=msg;t.classList.add('show');
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),dur);
}

// ============================================================
//  データ（起動時1回のみ取得、以降はローカル操作）
// ============================================================
async function loadAll(){
  await askGate();
  // まずキャッシュから即時表示
  const cache=loadCache();
  if(cache){
    applyData(cache);
    S.loaded=true;
    render(); // キャッシュで即時描画
  }
  // バックグラウンドで最新データを取得
  try{
    const d=await AllAPI.get();
    applyData(d);
    saveCache(d);
    S.loaded=true;
    render(); // 最新データで再描画
  }catch(e){
    console.error(e);
    if(!S.loaded) toast('データ取得失敗。再読み込みしてください');
  }
}

// ローカルキャッシュに衣装を追加
function localAddCostume(costume){S.costumes.unshift(costume);}
function localUpdateCostume(id,obj){const i=S.costumes.findIndex(c=>c.id===id);if(i>=0)Object.assign(S.costumes[i],obj);}
function localDeleteCostume(id){S.costumes=S.costumes.filter(c=>c.id!==id);S.photos=S.photos.filter(p=>p.衣装id!==id);}
function localAddPhoto(photo){S.photos.push(photo);const c=S.costumes.find(x=>x.id===photo.衣装id);if(c){if(photo.種別==='メイン'&&!c.メイン写真URL)c.メイン写真URL=photo.URL;c.写真枚数=(c.写真枚数||0)+1;}}
function localDeletePhoto(id){const ph=S.photos.find(p=>p.id===id);S.photos=S.photos.filter(p=>p.id!==id);if(ph){const c=S.costumes.find(x=>x.id===ph.衣装id);if(c){c.写真枚数=Math.max(0,(c.写真枚数||1)-1);if(c.メイン写真URL===ph.URL){const next=S.photos.find(p=>p.衣装id===ph.衣装id);c.メイン写真URL=next?next.URL:'';}}}if(S.curCostume?.id===ph?.衣装id)S.curCostume.写真=(S.curCostume.写真||[]).filter(p=>p.id!==id);}
function localAddRep(rep){S.repertoires.unshift(rep);}
function localUpdateRep(id,obj){const i=S.repertoires.findIndex(r=>r.id===id);if(i>=0)Object.assign(S.repertoires[i],obj);}
function localDeleteRep(id){S.repertoires=S.repertoires.filter(r=>r.id!==id);S.usages=S.usages.filter(u=>u.演目id!==id);}
function localAddUsage(u){S.usages.push(u);const r=S.repertoires.find(x=>x.id===u.演目id);if(r)r.衣装数=(r.衣装数||0)+1;if(S.curRep?.id===u.演目id){S.usages=S.usages.filter(x=>x.演目id===S.curRep.id);}}
function localDeleteUsage(id){const u=S.usages.find(x=>x.id===id);S.usages=S.usages.filter(x=>x.id!==id);if(u){const r=S.repertoires.find(x=>x.id===u.演目id);if(r)r.衣装数=Math.max(0,(r.衣装数||1)-1);}}

// ============================================================
//  ルーター（HTMLを最小限だけ更新）
// ============================================================
function render(){
  const isSub=S.stack.length>0;
  const page=isSub?S.stack[S.stack.length-1]:S.nav;
  App.innerHTML=shellHTML(page,isSub)+modalsHTML();
  bindShell();
  const body=document.getElementById('pageBody');
  if(page==='costumes') renderCostumes(body); // bodyを渡すが内部で再取得もする
  else if(page==='repertoires') renderReps(body);
  else if(page==='schedules') renderSchedules(body);
  else if(page==='settings') renderSettings(body);
  else if(page==='costume-detail') renderCostumeDetail(body);
  else if(page==='costume-add') initCostumeAdd(body);
  else if(page==='rep-detail') renderRepDetail(body);
  else if(page==='rep-add') initRepAdd(body);
}

const TITLES={costumes:'<i class="ti ti-hanger"></i> 衣装一覧',repertoires:'<i class="ti ti-theater"></i> 演目一覧',schedules:'<i class="ti ti-calendar-event"></i> 使用予定',settings:'<i class="ti ti-settings"></i> 設定','costume-detail':'<i class="ti ti-hanger"></i> 衣装詳細','costume-add':'<i class="ti ti-plus"></i> 衣装登録','rep-detail':'<i class="ti ti-theater"></i> 演目詳細','rep-add':'<i class="ti ti-plus"></i> 演目登録'};

function shellHTML(page,isSub){
  const showMenu=['costume-detail','rep-detail'].includes(page);
  const showListToggle=page==='costumes';
  return `
    <div class="hdr">
      ${isSub?'<button class="hdr-back" id="btnBack"><i class="ti ti-arrow-left"></i></button>':''}
      <span class="hdr-title">${TITLES[page]||''}</span>
      ${showListToggle?`<button class="hdr-icon" id="btnToggleList" title="表示切替"><i class="ti ti-${S.listMode==='grid'?'list':'layout-grid'}"></i></button>`:''}
      ${showMenu?'<button class="hdr-icon" id="btnMenu"><i class="ti ti-dots-vertical"></i></button>':''}
    </div>
    <div class="page active" id="pageBody"></div>
    ${navHTML()}
    ${(!isSub&&(page==='costumes'||page==='repertoires'))?'<button class="fab" id="btnFab"><i class="ti ti-plus"></i></button>':''}`;
}

function navHTML(){
  const n=(id,icon,label)=>`<button class="nav-btn ${S.nav===id?'active':''}" data-nav="${id}"><i class="ti ti-${icon}"></i>${label}</button>`;
  return `<div class="bottom-nav">${n('costumes','hanger','衣装一覧')}${n('repertoires','theater','演目一覧')}${n('schedules','calendar-event','使用予定')}${n('settings','settings','設定')}</div>`;
}

function bindShell(){
  const back=document.getElementById('btnBack');if(back)back.onclick=goBack;
  const fab=document.getElementById('btnFab');if(fab)fab.onclick=onFab;
  const menu=document.getElementById('btnMenu');if(menu)menu.onclick=toggleMenu;
  const tog=document.getElementById('btnToggleList');if(tog)tog.onclick=()=>{S.listMode=S.listMode==='grid'?'list':'grid';render();};
  document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>{S.nav=b.dataset.nav;S.stack=[];render();});
}

function pushPage(p){S.stack.push(p);render();}
function goBack(){S.stack.pop();render();}
function onFab(){if(S.nav==='costumes')pushPage('costume-add');else if(S.nav==='repertoires')pushPage('rep-add');}
// 現在年度取得
function currentYear(){return new Date().getFullYear();}

// ============================================================
//  3点メニュー
// ============================================================
function toggleMenu(){
  const ex=document.getElementById('menuPop');if(ex){ex.remove();return;}
  const page=S.stack[S.stack.length-1];
  const pop=document.createElement('div');pop.id='menuPop';pop.className='menu-pop';
  if(page==='costume-detail'){
    pop.innerHTML=`<div class="menu-item" id="miEdit"><i class="ti ti-pencil"></i>編集する</div><div class="menu-item danger" id="miDel"><i class="ti ti-trash"></i>この衣装を削除</div>`;
  }else if(page==='rep-detail'){
    pop.innerHTML=`<div class="menu-item" id="miEditR"><i class="ti ti-pencil"></i>編集する</div><div class="menu-item danger" id="miDelR"><i class="ti ti-trash"></i>この演目を削除</div>`;
  }
  App.appendChild(pop);
  setTimeout(()=>document.addEventListener('click',closeMenuOut),10);
  const e1=document.getElementById('miEdit');if(e1)e1.onclick=openEditCostume;
  const d1=document.getElementById('miDel');if(d1)d1.onclick=confirmDeleteCostume;
  const e2=document.getElementById('miEditR');if(e2)e2.onclick=openEditRep;
  const d2=document.getElementById('miDelR');if(d2)d2.onclick=confirmDeleteRep;
}
function closeMenuOut(ev){const p=document.getElementById('menuPop');if(p&&!p.contains(ev.target)&&ev.target.id!=='btnMenu'){p.remove();document.removeEventListener('click',closeMenuOut);}}
function closeMenu(){const p=document.getElementById('menuPop');if(p){p.remove();document.removeEventListener('click',closeMenuOut);}}

// ============================================================
//  衣装一覧（グリッド / リスト切替）
// ============================================================
function renderCostumes(body){
  if(!body) body=document.getElementById('pageBody');
  if(!body) return;
  const statusPills=['','現役','修繕中','廃棄'].map(s=>`<button class="filter-pill ${S.fStatus===s?'on':''}" data-fs="${s}">${s||'すべて'}</button>`).join('');
  const catPills=['',...CATS].map(c=>`<button class="filter-pill ${S.fCat===c?'on':''}" data-fc="${c}">${c||'全カテゴリー'}</button>`).join('');
  const agePills=['',...AGES].map(a=>{
    const c=AGE_COLOR[a];
    const sel=S.fAge===a;
    let style='';
    if(a&&c){
      style=sel
        ? `background:${c.color};color:#fff;border-color:${c.color};font-weight:700`
        : `background:${c.bg};color:${c.color};border-color:${c.bg};font-weight:600`;
    }
    return `<button class="filter-pill ${!a&&!S.fAge?'on':''}" data-fa="${a}" style="${style}">${a||'全年齢'}</button>`;
  }).join('');
  body.innerHTML=`<div class="filter-bar">${statusPills}</div><div class="filter-bar">${catPills}</div><div class="filter-bar">${agePills}</div><div id="cosWrap" style="flex:1;overflow-y:auto"></div>`;
  body.querySelectorAll('[data-fs]').forEach(b=>b.onclick=()=>{S.fStatus=b.dataset.fs;renderCostumes();});
  body.querySelectorAll('[data-fc]').forEach(b=>b.onclick=()=>{S.fCat=b.dataset.fc;renderCostumes();});
  body.querySelectorAll('[data-fa]').forEach(b=>b.onclick=()=>{S.fAge=b.dataset.fa;renderCostumes();});

  let list=S.costumes;
  if(S.fStatus)list=list.filter(c=>c.状態===S.fStatus);
  if(S.fCat)list=list.filter(c=>c.カテゴリー===S.fCat);
  if(S.fAge)list=list.filter(c=>c.対象年齢===S.fAge);

  const wrap=document.getElementById('cosWrap');
  if(!wrap) return;
  if(!S.loaded){wrap.innerHTML='<div class="loading"><i class="ti ti-loader-2"></i>読み込み中...</div>';return;}
  if(!list.length){wrap.innerHTML='<div class="empty"><i class="ti ti-hanger"></i><p>衣装がありません</p></div>';return;}

  if(S.listMode==='grid'){
    wrap.innerHTML=`<div class="costume-grid">${list.map(c=>{
      const dot=c.状態==='現役'?'sdot-active':c.状態==='修繕中'?'sdot-repair':'sdot-retire';
      const img=c.メイン写真URL?`<img src="${esc(c.メイン写真URL)}" loading="lazy" alt="" class="grid-photo" data-cid="${c.id}" style="cursor:zoom-in">`:'<i class="ti ti-hanger"></i>';
      const pc=c.写真枚数>1?`<div class="pcount"><i class="ti ti-camera" style="font-size:10px"></i>${c.写真枚数}</div>`:'';
      return `<div class="costume-card" data-id="${c.id}">
        <div class="costume-img"><div class="sdot ${dot}"></div>${img}${pc}</div>
        <div class="costume-meta"><div class="costume-code">${esc(c.衣装ID)}</div><div class="costume-name">${esc(c.衣装名)||'（名称未設定）'}</div><div style="display:flex;align-items:center;justify-content:space-between;margin-top:2px"><div class="costume-loc" style="margin-top:0"><i class="ti ti-map-pin"></i>${esc(c.移動先||c.保管場所)}</div>${ageBadge(c.対象年齢)}</div></div>
      </div>`;
    }).join('')}</div>`;
  }else{
    // リスト表示
    wrap.innerHTML=`<div>${list.map(c=>{
      const dot=c.状態==='現役'?'sdot-active':c.状態==='修繕中'?'sdot-repair':'sdot-retire';
      const img=c.メイン写真URL?`<img src="${esc(c.メイン写真URL)}" loading="lazy" alt="" style="width:100%;height:100%;object-fit:cover">`:'<i class="ti ti-hanger" style="font-size:28px;color:var(--br2)"></i>';
      return `<div class="costume-list-item" data-id="${c.id}">
        <div class="cli-img"><div class="sdot ${dot}" style="top:4px;left:4px"></div>${img}</div>
        <div class="cli-info">
          <div class="costume-code">${esc(c.衣装ID)}${c.対象年齢?' '+ageBadge(c.対象年齢,'1px 5px','9px'):''}</div>
          <div style="font-size:13px;font-weight:500;margin-bottom:3px">${esc(c.衣装名)||'（名称未設定）'}</div>
          <div style="font-size:11px;color:var(--tx2);display:flex;gap:8px;flex-wrap:wrap">
            ${sBadge(c.状態)}
            <span><i class="ti ti-map-pin" style="font-size:11px"></i>${esc(c.移動先||c.保管場所)}</span>
            ${c.写真枚数?`<span><i class="ti ti-camera" style="font-size:11px"></i>${c.写真枚数}枚</span>`:''}
          </div>
          ${c.メモ?`<div style="font-size:11px;color:var(--tx3);margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.メモ)}</div>`:''}
        </div>
        <i class="ti ti-chevron-right" style="font-size:18px;color:var(--tx3);flex-shrink:0"></i>
      </div>`;
    }).join('')}</div>`;
  }
  wrap.querySelectorAll('[data-id]').forEach(el=>el.onclick=()=>openCostumeDetail(el.dataset.id));
  wrap.querySelectorAll('.grid-photo').forEach(img=>{
    img.onclick=(e)=>{
      e.stopPropagation();
      const c=S.costumes.find(x=>x.id===img.dataset.cid);
      const photos=S.photos.filter(p=>p.衣装id===img.dataset.cid);
      if(photos.length)openLightbox(photos,0);
    };
  });
}

// ============================================================
//  衣装詳細（ローカルデータで即時表示、写真はバックグラウンド取得）
// ============================================================
let detailPhotoIdx=0;

function openCostumeDetail(id){
  // ローカルキャッシュで即時表示
  S.curCostume=S.costumes.find(c=>c.id===id)||{id};
  // ローカルから写真も取得
  // メインを先頭、残りは順番順
  const allP=S.photos.filter(p=>p.衣装id===id&&String(p.削除フラグ)!=='1');
  // 種別='メイン' または 順番=1 または 最初の1枚をメイン扱い
  const mainP=allP.find(p=>p.種別==='メイン')||allP.find(p=>String(p.順番)==='1')||allP[0];
  const otherP=allP.filter(p=>p!==mainP).sort((a,b)=>(a.順番||0)-(b.順番||0));
  S.curCostume.写真=mainP?[mainP,...otherP]:otherP;
  S.curCostume.使用履歴=S.usages.filter(u=>u.衣装id===id).sort((a,b)=>(b.年度||0)-(a.年度||0));
  detailPhotoIdx=0;
  pushPage('costume-detail');
}

function renderCostumeDetail(body){
  const c=S.curCostume;if(!c)return;
  const photos=c.写真||[];
  const mainPhoto=photos[detailPhotoIdx];
  body.innerHTML=`
    <div style="flex:1;overflow-y:auto">
      <div class="photo-main" id="photoMain">
        ${mainPhoto?.URL?`<img src="${esc(mainPhoto.URL)}" alt="">`:'<i class="ti ti-hanger"></i>'}
      </div>
      <div class="thumb-row" id="thumbRow"></div>
      <div class="section"><div class="section-title"><i class="ti ti-building-warehouse"></i>保管・状態</div></div>
      <div class="card">
        ${rowHTML('保管場所',esc(c.保管場所))}
        <div class="row">
          <span class="row-label">移動先</span>
          <select id="inlineDestSel" style="height:30px;border:0.5px solid var(--br2);border-radius:var(--r-sm);padding:0 8px;font-size:13px;font-family:inherit;background:var(--bg2);color:var(--tx);outline:none;max-width:62%">
            <option value="">（未設定）</option>
            ${['西新','原','たの津','ちくし野','原倉庫','たの津倉庫'].map(l=>`<option value="${l}" ${c.移動先===l?'selected':''}>${l}</option>`).join('')}
          </select>
        </div>
        ${rowHTML('状態',sBadge(c.状態))}
      </div>
      <div class="section"><div class="section-title"><i class="ti ti-calendar-event"></i>使用予定</div></div>
      <div class="card" style="padding:10px 12px">
        <div id="declBadges" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px"></div>
        <button class="btn-sub" id="btnDeclare" style="font-size:12px"><i class="ti ti-plus"></i>使用表明する</button>
      </div>
      <div class="section"><div class="section-title"><i class="ti ti-info-circle"></i>基本情報</div></div>
      <div class="card">
        ${rowHTML('衣装ID',esc(c.衣装ID))}${rowHTML('カテゴリー',esc(c.カテゴリー))}${rowHTML('対象年齢',ageBadge(c.対象年齢,'3px 10px','12px'))}${rowHTML('衣装名',esc(c.衣装名)||'（未設定）')}${rowHTML('個数',c.個数?esc(c.個数)+'着':'')}${rowHTML('製作園',esc(c.製作園))}${rowHTML('メモ',esc(c.メモ))}
      </div>
      <div class="section"><div class="section-title"><i class="ti ti-history"></i>使用履歴</div></div>
      <div class="card" style="padding:0"><div class="timeline" id="histList"></div></div>
      <div style="padding:12px"><button class="btn-primary" id="btnLinkRep"><i class="ti ti-plus"></i>演目に紐づける</button></div>
      <div style="height:20px"></div>
    </div>`;

  // サムネイル
  const tr=document.getElementById('thumbRow');
  tr.innerHTML=photos.map((p,i)=>`
    <div class="thumb-item ${i===detailPhotoIdx?'active':''}" data-idx="${i}">
      ${p.URL?`<img src="${esc(p.URL)}" alt="">`:'<i class="ti ti-photo"></i>'}
    </div>`).join('')+`<button class="thumb-item thumb-add" id="thumbAdd"><i class="ti ti-plus"></i></button>`;
  tr.querySelectorAll('.thumb-item[data-idx]').forEach(t=>t.onclick=()=>{detailPhotoIdx=parseInt(t.dataset.idx);renderCostumeDetail(document.getElementById('pageBody'));});
  // メイン写真タップで拡大
  const mainEl=document.getElementById('photoMain');
  if(mainEl&&photos.length){
    mainEl.style.cursor='zoom-in';
    mainEl.onclick=()=>openLightbox(photos,detailPhotoIdx);
  }
  document.getElementById('thumbAdd').onclick=selectPhotoForDetail;

  // 使用履歴
  const hist=c.使用履歴||[];
  document.getElementById('histList').innerHTML=hist.length?hist.map(h=>`
    <div class="tl-item">
      <span class="tl-year">${esc(h.年度)}</span>
      <div class="tl-info">
        <div class="tl-title">${esc(h.演目名)}</div>
        <div class="tl-sub">${gBadge(h.園)}${h.役柄?`<span>${esc(h.役柄)}</span>`:''}</div>
        ${h.メモ?`<div class="tl-memo"><i class="ti ti-note" style="font-size:11px"></i> ${esc(h.メモ)}</div>`:''}
      </div>
      <button class="hdr-icon" style="color:var(--tx3)" data-eu="${h.id}" data-memo="${esc(h.メモ)}" data-role="${esc(h.役柄)}"><i class="ti ti-pencil"></i></button>
    </div>`).join(''):'<div style="padding:12px;text-align:center;font-size:12px;color:var(--tx3)">使用履歴なし</div>';
  document.getElementById('histList').querySelectorAll('[data-eu]').forEach(b=>b.onclick=()=>openEditUsageFromCostume(b.dataset.eu,b.dataset.role,b.dataset.memo));
  document.getElementById('btnLinkRep').onclick=openLinkRepModal;

  // 使用予定バッジ表示 & ボタンバインド
  const year=S.scheduleYear||CURRENT_YEAR;
  const cDecls=S.declarations.filter(d=>d.衣装id===c.id&&String(d.年度)===String(year));
  const declBadges=document.getElementById('declBadges');
  if(declBadges){
    if(cDecls.length===0){
      declBadges.innerHTML=`<span style="font-size:12px;color:var(--tx3)">まだ表明されていません</span>`;
    }else{
      declBadges.innerHTML=cDecls.map(d=>{
        const gc={'西新':'nishi','原':'hara','たの津':'tano','ちくし野':'chiku'}[d.園]||'nishi';
        const dateStr=S.happiouDates[d.園]?` ${formatDate(S.happiouDates[d.園])}`:'';
        const nameStr=d.担当者?` ${d.担当者}`:'';
        const bikouStr=d.備考?` (${d.備考})`:'';
        return `<span class="badge badge-${gc}" style="font-size:12px;padding:4px 10px">${d.園}${dateStr}${nameStr}${bikouStr}</span>`;
      }).join('');
    }
  }
  document.getElementById('btnDeclare').onclick=()=>openDeclarationModal(c.id);

  // 移動先インライン変更
  const inlineDest=document.getElementById('inlineDestSel');
  if(inlineDest){
    inlineDest.onchange=async()=>{
      const newDest=inlineDest.value;
      inlineDest.disabled=true;
      try{
        await CostumeAPI.update({id:c.id,移動先:newDest});
        localUpdateCostume(c.id,{移動先:newDest});
        S.curCostume.移動先=newDest;
        saveCache({costumes:S.costumes,photos:S.photos,repertoires:S.repertoires,usages:S.usages,settings:S.settings,declarations:S.declarations,happiouDates:S.happiouDates,rehearsalDates:S.rehearsalDates,staffMap:S.staffMap});
        toast('移動先を更新しました');
      }catch(e){toast('更新失敗: '+e.message);}finally{inlineDest.disabled=false;}
    };
  }
}

function rowHTML(l,v){return `<div class="row"><span class="row-label">${l}</span><span class="row-value">${v||''}</span></div>`;}

// ============================================================
//  写真アップロード
// ============================================================
function selectPhotoForDetail(){
  const input=document.createElement('input');input.type='file';input.accept='image/*';
  input.onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    const photos=S.curCostume.写真||[];
    await doUploadPhoto(file,photos.length===0?'メイン':'アングル',S.curCostume.id,S.curCostume.衣装ID,photos.length+1);
  };
  input.click();
}

function selectPhotoForRep(){
  const input=document.createElement('input');
  input.type='file';input.accept='image/*';
  input.onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    const rPhotos=S.curRep.写真||[];
    const 種別=rPhotos.length===0?'メイン':'アングル';
    await doUploadRepPhoto(file,種別,S.curRep.id,rPhotos.length+1);
  };
  input.click();
}

async function doUploadRepPhoto(file,種別,repId,順番){
  toast('写真を処理中...');
  try{
    const base64=await resizeToBase64(file);
    toast('アップロード中...');
    await PhotoAPI.add({
      演目id:repId, 衣装id:'', base64, mimeType:'image/jpeg',
      fileName:'rep_'+repId+'_'+Date.now()+'.jpg',
      種別, アングル名:種別==='アングル'?('アングル'+順番):'', 順番,
    });
    toast('写真を保存しました');
    await refreshRepPhotos(repId);
  }catch(e){toast('アップロード失敗: '+e.message);console.error(e);}
}

async function refreshRepPhotos(repId){
  try{
    const fresh=await RepertoireAPI.get(repId);
    // freshの写真（削除済み除外済み）でS.photosを更新
    const freshPhotos=(fresh.写真||[]).filter(p=>String(p.削除フラグ)!=='1');
    S.curRep.写真=freshPhotos;
    // 既存のrepId分を完全に入れ替え
    S.photos=S.photos.filter(p=>p.演目id!==repId);
    S.photos.push(...freshPhotos);
    const idx=S.repertoires.findIndex(r=>r.id===repId);
    if(idx>=0){
      const m=S.curRep.写真.find(p=>p.種別==='メイン')||S.curRep.写真[0];
      S.repertoires[idx].メイン写真URL=m?m.URL:'';
    }
    saveCache({costumes:S.costumes,photos:S.photos,repertoires:S.repertoires,usages:S.usages,settings:S.settings,declarations:S.declarations,happiouDates:S.happiouDates,rehearsalDates:S.rehearsalDates,staffMap:S.staffMap});
    renderRepDetail(document.getElementById('pageBody'));
  }catch(e){console.error(e);}
}

async function doUploadPhoto(file,種別,costumeId,costumeID,順番){
  toast('写真アップロード中...',10000);
  try{
    const base64=await resizeToBase64(file);
    const res=await PhotoAPI.add({衣装id:costumeId,base64,mimeType:'image/jpeg',fileName:(costumeID||'photo')+'_'+Date.now()+'.jpg',種別,アングル名:種別==='アングル'?('アングル'+順番):'',順番});
    // ローカルに追加
    const newPhoto={id:res.photoId,衣装id:costumeId,URL:res.url,種別,順番};
    localAddPhoto(newPhoto);
    if(S.curCostume?.id===costumeId){
      S.curCostume.写真=[...(S.curCostume.写真||[]),newPhoto];
      detailPhotoIdx=S.curCostume.写真.length-1;
      renderCostumeDetail(document.getElementById('pageBody'));
    }
    toast('写真を保存しました');
  }catch(e){console.error(e);toast('アップロード失敗: '+e.message);}
}

function resizeToBase64(file,maxSize=1280,quality=0.78){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=e=>{
      const img=new Image();
      img.onload=()=>{
        let w=img.width,h=img.height;
        if(w>maxSize||h>maxSize){if(w>h){h=Math.round(h*maxSize/w);w=maxSize;}else{w=Math.round(w*maxSize/h);h=maxSize;}}
        const cv=document.createElement('canvas');cv.width=w;cv.height=h;
        cv.getContext('2d').drawImage(img,0,0,w,h);
        resolve(cv.toDataURL('image/jpeg',quality).split(',')[1]);
      };
      img.onerror=reject;img.src=e.target.result;
    };
    reader.onerror=reject;reader.readAsDataURL(file);
  });
}

// ============================================================
//  衣装 編集（写真削除含む）
// ============================================================
function openEditCostume(){
  closeMenu();
  const c=S.curCostume;
  const photos=c.写真||[];
  const pendingDelPhotos=new Set();
  window._pendingDelPhotos=pendingDelPhotos;
  const photoSection=photos.length?`
    <div class="field">
      <div class="field-label"><i class="ti ti-photo"></i>写真管理</div>
      <div style="font-size:11px;color:var(--tx3);margin-bottom:6px">×でマーク → 保存で確定 <span id="ecPhotoLbl" style="color:var(--gd);font-weight:700"></span></div>
      <div style="display:flex;flex-wrap:wrap;gap:8px" id="ecPhotos">
        ${photos.map(p=>`
          <div style="position:relative" data-pid="${p.id}">
            <div style="width:72px;height:72px;border-radius:8px;overflow:hidden;border:${p.種別==='メイン'?'2px solid var(--gr)':'0.5px solid var(--br)'};background:var(--bg3);display:flex;align-items:center;justify-content:center;cursor:pointer" data-setmain="${p.id}">
              ${p.URL?`<img src="${esc(p.URL)}" style="width:100%;height:100%;object-fit:cover" alt="">`:'<i class="ti ti-photo" style="font-size:24px;color:var(--br2)"></i>'}
            </div>
            <div style="position:absolute;top:-6px;right:-6px;width:22px;height:22px;background:var(--rd);color:#fff;border-radius:50%;border:2px solid #fff;font-size:11px;display:flex;align-items:center;justify-content:center;cursor:pointer;z-index:2" data-delph="${p.id}">
              <i class="ti ti-x"></i>
            </div>
            <div style="font-size:9px;text-align:center;margin-top:2px;color:${p.種別==='メイン'?'var(--gr)':'var(--tx3)'};font-weight:${p.種別==='メイン'?'700':'400'}">${p.種別==='メイン'?'★メイン':esc(p.種別)}</div>
          </div>`).join('')}
        ${photos.length>1?`<div style="font-size:10px;color:var(--tx3);width:100%;margin-top:2px"><i class="ti ti-info-circle" style="font-size:11px"></i> 写真をタップしてメインに設定</div>`:''}
      </div>
    </div>`:'';

  openModal('衣装を編集',`
    ${photoSection}
    <div class="field"><div class="field-label">衣装名</div><input id="ecName" value="${esc(c.衣装名)}"></div>
    <div class="field"><div class="field-label"><i class="ti ti-users"></i>対象年齢</div>
      <select id="ecAge" style="width:100%;height:38px;border:0.5px solid var(--br2);border-radius:var(--r-sm);padding:0 10px;font-size:14px;font-family:inherit;background:var(--bg2)">
        <option value="">未設定</option>
        ${AGES.map(a=>`<option value="${a}" ${c.対象年齢===a?'selected':''}>${a}</option>`).join('')}
      </select>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
      <div class="field"><div class="field-label">個数</div><input type="number" id="ecCount" value="${esc(c.個数)}"></div>
      <div class="field"><div class="field-label">製作園</div>${selHTML('ecMade',['',...GARDENS],c.製作園)}</div>
    </div>
    <div class="field"><div class="field-label">保管場所</div>${selHTML('ecStorage',[...GARDENS,'原倉庫','たの津倉庫'],c.保管場所)}</div>
    <div class="field"><div class="field-label">移動先</div>${selHTML('ecDest',['',...GARDENS,'原倉庫','たの津倉庫'],c.移動先)}</div>
    <div class="field"><div class="field-label">状態</div>
      <div class="chip-grid-3" id="ecStatus">
        ${['現役','修繕中','廃棄'].map(s=>`<button class="chip ${c.状態===s?'on':''}" data-s="${s}">${s}</button>`).join('')}
      </div>
    </div>
    <div class="field"><div class="field-label">メモ</div><textarea id="ecMemo">${esc(c.メモ)}</textarea></div>
  `,'保存する',saveEditCostume,(ov)=>{
    bindPhotoDelBtns('[data-delph]', pendingDelPhotos, 'ecPhotoLbl', ov);
    // メインに設定イベント（タップ）
    ov.querySelectorAll('[data-setmain]').forEach(el=>{
      el.onclick=async(e)=>{
        e.stopPropagation();
        const pid=el.dataset.setmain;
        const photo=photos.find(p=>p.id===pid);
        if(!photo||photo.種別==='メイン')return;
        try{
          // 既存のメインをアングルに変更し、選択した写真をメインに変更
          const oldMain=photos.find(p=>p.種別==='メイン');
          if(oldMain) await api('updatePhoto',{id:oldMain.id,種別:'アングル'});
          await api('updatePhoto',{id:pid,種別:'メイン',順番:1});
          toast('メイン写真を変更しました');
          // ローカルデータ更新（APIから最新を取得）
          const freshC=await CostumeAPI.get(S.curCostume.id);
          S.curCostume=freshC;
          // S.photosのこの衣装分を最新に入れ替え
          S.photos=S.photos.filter(p=>p.衣装id!==freshC.id);
          S.photos.push(...(freshC.写真||[]));
          // 一覧のメイン写真も更新
          const ci=S.costumes.findIndex(c=>c.id===freshC.id);
          const newMain=freshC.写真.find(p=>p.種別==='メイン')||freshC.写真[0];
          if(ci>=0) S.costumes[ci].メイン写真URL=newMain?newMain.URL:'';
          saveCache({costumes:S.costumes,photos:S.photos,repertoires:S.repertoires,usages:S.usages,settings:S.settings,declarations:S.declarations,happiouDates:S.happiouDates,rehearsalDates:S.rehearsalDates,staffMap:S.staffMap});
          closeModal();
          // detailPhotoIdxを0にリセットしてからre-render
          detailPhotoIdx=0;
          renderCostumeDetail(document.getElementById('pageBody'));
          setTimeout(openEditCostume,50);
        }catch(e2){toast('変更失敗: '+e2.message);}
      };
    });
  });

  let selSt=c.状態;
  document.querySelectorAll('#ecStatus .chip').forEach(b=>{
    b.onclick=()=>{document.querySelectorAll('#ecStatus .chip').forEach(x=>x.classList.remove('on'));b.classList.add('on');selSt=b.dataset.s;};
  });
  window._ecSt=()=>selSt;
}

async function saveEditCostume(){
  const c=S.curCostume;
  const btn=document.getElementById('mOk');
  setBtn(btn,'<i class="ti ti-loader-2" style="animation:spin 1s linear infinite"></i> 保存中...',true);
  const body={id:c.id,衣装名:document.getElementById('ecName').value,対象年齢:document.getElementById('ecAge')?.value||'',個数:document.getElementById('ecCount').value,製作園:document.getElementById('ecMade').value,保管場所:document.getElementById('ecStorage').value,移動先:document.getElementById('ecDest').value,状態:window._ecSt(),メモ:document.getElementById('ecMemo').value};
  try{
    // 削除予定写真を一括処理
    if(window._pendingDelPhotos&&window._pendingDelPhotos.size>0){
      for(const pid of window._pendingDelPhotos){
        await PhotoAPI.delete(pid);
        localDeletePhoto(pid);
      }
      window._pendingDelPhotos=null;
    }
    await CostumeAPI.update(body);
    localUpdateCostume(c.id,body);
    Object.assign(S.curCostume,body);
    setBtn(btn,'<i class="ti ti-circle-check"></i> 保存完了！',false,'var(--gr2)');
    toast('保存しました');
    setTimeout(()=>{closeModal();renderCostumeDetail(document.getElementById('pageBody'));},700);
  }catch(e){setBtn(btn,'<i class="ti ti-device-floppy"></i> 保存する',false);toast('保存失敗: '+e.message);}
}

function confirmDeleteCostume(){
  closeMenu();
  showConfirm('この衣装を削除しますか？\n関連する写真も削除されます。',async()=>{
    try{await CostumeAPI.delete(S.curCostume.id);localDeleteCostume(S.curCostume.id);toast('削除しました');goBack();}
    catch(e){toast('削除失敗: '+e.message);}
  });
}

// ============================================================
//  衣装登録
// ============================================================
let acState={cat:'',code:'',status:'現役',photoFile:null};
function initCostumeAdd(body){
  acState={cat:'',code:'',status:'現役',photoFile:null};
  body.innerHTML=`
    <div style="flex:1;overflow-y:auto;padding:10px 12px 80px">
      <div class="field"><div class="field-label"><i class="ti ti-tag"></i>カテゴリー <span class="req">必須</span></div>
        <div class="chip-grid" id="acCat">
          ${CATS.map(c=>`<button class="chip" data-cat="${c}" data-code="${CAT_CODE[c]}"><i class="ti ti-${CAT_ICON[c]}"></i>${c}</button>`).join('')}
        </div>
      </div>
      <div class="field"><div class="field-label"><i class="ti ti-id-badge-2"></i>衣装ID（自動採番）</div>
        <div style="background:var(--bg3);border:0.5px solid var(--br);border-radius:var(--r-sm);padding:8px 12px;display:flex;align-items:center;justify-content:space-between">
          <span style="font-size:11px;color:var(--tx3)">カテゴリー選択後に生成</span>
          <span id="acId" style="font-size:20px;font-weight:700;color:var(--gr)">——</span>
        </div>
      </div>
      <div class="field"><div class="field-label"><i class="ti ti-forms"></i>衣装名</div><input id="acName" placeholder="例：赤ずきんワンピース"></div>
      <div class="field"><div class="field-label"><i class="ti ti-users"></i>対象年齢</div>
        <select id="acAge" style="width:100%;height:38px;border:0.5px solid var(--br2);border-radius:var(--r-sm);padding:0 10px;font-size:14px;font-family:inherit;background:var(--bg2)">
          <option value="">選択してください</option>
          ${AGES.map(a=>`<option value="${a}">${a}</option>`).join('')}
        </select>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        <div class="field"><div class="field-label"><i class="ti ti-hash"></i>個数 <span class="req">必須</span></div><input type="number" id="acCount" value="1" min="1"></div>
        <div class="field"><div class="field-label"><i class="ti ti-building"></i>製作園</div>${selHTML('acMade',['',...GARDENS],'')}</div>
      </div>
      <div class="field"><div class="field-label"><i class="ti ti-building-warehouse"></i>保管場所 <span class="req">必須</span></div>${selHTML('acStorage',['',...GARDENS,'原倉庫','たの津倉庫'],'')}</div>
      <div class="field"><div class="field-label"><i class="ti ti-toggle-right"></i>状態 <span class="req">必須</span></div>
        <div class="chip-grid-3" id="acStatus">
          ${['現役','修繕中','廃棄'].map((s,i)=>`<button class="chip ${i===0?'on':''}" data-s="${s}">${s}</button>`).join('')}
        </div>
      </div>
      <div class="field"><div class="field-label"><i class="ti ti-note"></i>メモ</div><textarea id="acMemo" placeholder="色展開・サイズ・素材など…"></textarea></div>
      <div class="field"><div class="field-label"><i class="ti ti-calendar"></i>初使用年度</div>
        ${yearSelectHTML('acYear', new Date().getFullYear())}
      </div>
      <div class="field"><div class="field-label"><i class="ti ti-photo"></i>写真（後から追加も可）</div>
        <div id="acPhotoPrev" style="display:none;margin-bottom:6px"><img id="acPhotoImg" style="width:100%;border-radius:var(--r);max-height:160px;object-fit:cover"></div>
        <div id="acPhotoBtn" style="background:var(--bg3);border:1px dashed var(--br2);border-radius:var(--r);padding:20px;text-align:center;cursor:pointer;color:var(--tx3)">
          <i class="ti ti-cloud-upload" style="font-size:28px;display:block;margin-bottom:6px"></i>
          <div style="font-size:12px" id="acPhotoLabel">タップして写真を選択</div>
        </div>
      </div>
    </div>
    <div style="padding:10px 12px 14px;border-top:0.5px solid var(--br);background:var(--bg2);flex-shrink:0;display:flex;gap:8px">
      <button class="btn-sub" style="flex:0 0 80px" id="acCancel">キャンセル</button>
      <button class="btn-primary" id="acSubmit"><i class="ti ti-device-floppy"></i>登録する</button>
    </div>`;

  body.querySelectorAll('#acCat .chip').forEach(b=>b.onclick=()=>{
    body.querySelectorAll('#acCat .chip').forEach(x=>x.classList.remove('on'));b.classList.add('on');
    acState.cat=b.dataset.cat;acState.code=b.dataset.code;
    const maxN=S.costumes.filter(c=>c.カテゴリー===acState.cat).reduce((m,c)=>Math.max(m,parseInt(String(c.衣装ID||'').slice(1))||0),0);
    document.getElementById('acId').textContent=acState.code+String(maxN+1).padStart(3,'0');
  });
  body.querySelectorAll('#acStatus .chip').forEach(b=>b.onclick=()=>{body.querySelectorAll('#acStatus .chip').forEach(x=>x.classList.remove('on'));b.classList.add('on');acState.status=b.dataset.s;});
  document.getElementById('acPhotoBtn').onclick=()=>{
    const inp=document.createElement('input');inp.type='file';inp.accept='image/*';
    inp.onchange=e=>{const f=e.target.files[0];if(!f)return;acState.photoFile=f;const r=new FileReader();r.onload=ev=>{document.getElementById('acPhotoImg').src=ev.target.result;document.getElementById('acPhotoPrev').style.display='block';document.getElementById('acPhotoLabel').textContent=f.name;};r.readAsDataURL(f);};
    inp.click();
  };
  document.getElementById('acCancel').onclick=goBack;
  document.getElementById('acSubmit').onclick=submitCostume;
}

async function submitCostume(){
  if(!acState.cat){toast('カテゴリーを選択してください');return;}
  if(!document.getElementById('acStorage').value){toast('保管場所を選択してください');return;}
  const btn=document.getElementById('acSubmit');
  setBtn(btn,'<i class="ti ti-loader-2" style="animation:spin 1s linear infinite"></i> 登録中...',true);
  try{
    const res=await CostumeAPI.add({カテゴリー:acState.cat,衣装名:document.getElementById('acName').value,個数:document.getElementById('acCount').value,製作園:document.getElementById('acMade').value,保管場所:document.getElementById('acStorage').value,状態:acState.status,メモ:document.getElementById('acMemo').value});
    // ローカルに追加
    const newC={id:res.id,衣装ID:res.衣装ID,カテゴリー:acState.cat,衣装名:document.getElementById('acName').value,個数:document.getElementById('acCount').value,保管場所:document.getElementById('acStorage').value,状態:acState.status,メモ:document.getElementById('acMemo').value,メイン写真URL:'',写真枚数:0};
    if(acState.photoFile){
      setBtn(btn,'<i class="ti ti-loader-2" style="animation:spin 1s linear infinite"></i> 写真保存中...',true);
      const base64=await resizeToBase64(acState.photoFile);
      const pr=await PhotoAPI.add({衣装id:res.id,base64,mimeType:'image/jpeg',fileName:res.衣装ID+'_'+Date.now()+'.jpg',種別:'メイン',順番:1});
      newC.メイン写真URL=pr.url;newC.写真枚数=1;
    }
    localAddCostume(newC);
    saveCache({costumes:S.costumes,photos:S.photos,repertoires:S.repertoires,usages:S.usages,settings:S.settings,declarations:S.declarations,happiouDates:S.happiouDates,rehearsalDates:S.rehearsalDates,staffMap:S.staffMap});
    setBtn(btn,'<i class="ti ti-circle-check"></i> 登録完了！',false,'var(--gr2)');
    toast(res.衣装ID+' を登録しました');
    setTimeout(goBack,700);
  }catch(e){setBtn(btn,'<i class="ti ti-device-floppy"></i> 登録する',false);toast('登録失敗: '+e.message);}
}

// ============================================================
//  演目一覧
// ============================================================
function renderReps(body){
  const years=[...new Set(S.repertoires.map(r=>r.年度))].sort((a,b)=>b-a);
  const yearPills=['',...years].map(y=>`<button class="filter-pill ${String(S.fYear)===String(y)?'on':''}" data-fy="${y}">${y?y+'年度':'全年度'}</button>`).join('');
  const gardenPills=['',...GARDENS].map(g=>`<button class="filter-pill ${S.fGarden===g?'on':''}" data-fg="${g}">${g||'全園'}</button>`).join('');
  body.innerHTML=`<div class="filter-bar">${yearPills}</div><div class="filter-bar">${gardenPills}</div><div id="repWrap" style="flex:1;overflow-y:auto"></div>`;
  body.querySelectorAll('[data-fy]').forEach(b=>b.onclick=()=>{S.fYear=b.dataset.fy;renderReps(body);});
  body.querySelectorAll('[data-fg]').forEach(b=>b.onclick=()=>{S.fGarden=b.dataset.fg;renderReps(body);});

  let list=S.repertoires;
  if(S.fYear)list=list.filter(r=>String(r.年度)===String(S.fYear));
  if(S.fGarden)list=list.filter(r=>String(r.園||'').indexOf(S.fGarden)>=0);

  const wrap=document.getElementById('repWrap');
  if(!S.loaded){wrap.innerHTML='<div class="loading"><i class="ti ti-loader-2"></i>読み込み中...</div>';return;}
  if(!list.length){wrap.innerHTML='<div class="empty"><i class="ti ti-theater"></i><p>演目がありません</p></div>';return;}

  const groups={};list.forEach(r=>{const y=r.年度||'不明';(groups[y]=groups[y]||[]).push(r);});
  const order=orderedGardens();
  wrap.innerHTML=Object.keys(groups).sort((a,b)=>b-a).map(year=>`
    <div>
      <div class="rep-year-hdr"><i class="ti ti-calendar"></i>${year}年度</div>
      <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;padding:8px 12px">
        ${groups[year].sort((a,b)=>order.indexOf(a.園)-order.indexOf(b.園)).map(r=>{
          const repImgURL=getRepMainPhotoURL(r.id);
          const gc={'西新':'nishi','原':'hara','たの津':'tano','ちくし野':'chiku'}[r.園]||'nishi';
          const icon=r.種別==='劇・劇遊び'?'masks-theater':'music';
          return `<div class="costume-card" data-id="${r.id}">
            <div class="costume-img">
              ${repImgURL
                ? `<img src="${esc(repImgURL)}" loading="lazy" alt="" style="width:100%;height:100%;object-fit:cover">`
                : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:var(--gr-l)"><i class="ti ti-${icon}" style="font-size:40px;color:var(--gr)"></i></div>`
              }
            </div>
            <div class="costume-meta">
              <div style="margin-bottom:3px">${gBadge(r.園)}</div>
              <div class="costume-name">${esc(r.演目名)}</div>
              <div class="costume-loc"><i class="ti ti-hanger"></i>衣装 ${r.衣装数||0}件${r.クラス?' · '+esc(r.クラス):''}</div>
            </div>
          </div>`;
        }).join('')}
      </div>
    </div>`).join('');
  wrap.querySelectorAll('.costume-card[data-id]').forEach(it=>it.onclick=()=>openRepDetail(it.dataset.id));
}

// ============================================================
//  演目詳細（ローカルデータで即時表示）
// ============================================================
function openRepDetail(id){
  S.curRep=S.repertoires.find(r=>r.id===id)||{id};
  // 削除済み（削除フラグ='1'）を除外してメインを先頭に
  const repAllPhotos=S.photos.filter(p=>p.演目id===id&&String(p.削除フラグ)!=='1');
  const repMain=repAllPhotos.find(p=>p.種別==='メイン');
  const repOthers=repAllPhotos.filter(p=>p.種別!=='メイン').sort((a,b)=>(a.順番||0)-(b.順番||0));
  S.curRep.写真=repMain?[repMain,...repOthers]:repOthers;
  // ローカルからusagesを取得（衣装情報も付与）
  const repUsages=S.usages.filter(u=>u.演目id===id);
  repUsages.forEach(u=>{
    const c=S.costumes.find(x=>x.id===u.衣装id)||{};
    u.衣装ID_表示=c.衣装ID||'';u.衣装名=c.衣装名||'';u.写真URL=c.メイン写真URL||'';
  });
  S.curRepUsages=repUsages;
  pushPage('rep-detail');
}

function renderRepDetail(body){
  const r=S.curRep;if(!r)return;
  const usages=S.curRepUsages||[];
  const repPhotos=r.写真||[];
  const repMain=repPhotos[0];
  body.innerHTML=`
    <div style="flex:1;overflow-y:auto">
      ${repMain?`
        <div class="photo-main" id="repPhotoMain" style="cursor:zoom-in">
          <img src="${esc(repMain.URL)}" alt="">
        </div>
        <div class="thumb-row" id="repThumbRow">
          ${repPhotos.map((p,i)=>`<div class="thumb-item ${i===0?'active':''}" data-ridx="${i}">
            <img src="${esc(p.URL)}" alt="">
          </div>`).join('')}
          <button class="thumb-item thumb-add" id="repAddPhoto"><i class="ti ti-plus"></i></button>
        </div>`
      :`<div style="padding:8px 12px 0">
          <button class="btn-primary" id="repAddPhoto" style="height:36px;font-size:12px;width:auto;padding:0 16px">
            <i class="ti ti-camera-plus"></i>写真を追加
          </button>
        </div>`}
      <div style="padding:12px 14px;border-bottom:0.5px solid var(--br);background:var(--bg2)">
        <div style="display:flex;align-items:flex-start;gap:10px">
          <div class="rep-icon-wrap" style="width:44px;height:44px"><i class="ti ti-${r.種別==='劇・劇遊び'?'masks-theater':'music'}" style="font-size:22px"></i></div>
          <div style="flex:1">
            <div style="font-size:15px;font-weight:700">${esc(r.演目名)}</div>
            <div style="font-size:12px;color:var(--tx2);margin-top:4px;display:flex;gap:6px;flex-wrap:wrap;align-items:center">${gBadge(r.園)}<span>${esc(r.年度)}年度</span>${r.クラス?`<span>${esc(r.クラス)}</span>`:''}</div>
            ${r.備考?`<div style="font-size:11px;color:var(--tx2);margin-top:4px">${esc(r.備考)}</div>`:''}
          </div>
        </div>
      </div>
      <div style="padding:8px 12px;border-bottom:0.5px solid var(--br);background:var(--bg2)">
        <button class="btn-primary" style="height:38px;font-size:13px" id="btnLC"><i class="ti ti-plus"></i>衣装を紐づける</button>
      </div>
      <div class="section"><div class="section-title"><i class="ti ti-hanger"></i>使用衣装</div></div>
      <div class="card" style="padding:0" id="usageList"></div>
      <div style="height:20px"></div>
    </div>`;

  const ul=document.getElementById('usageList');
  ul.innerHTML=usages.length?`<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;padding:10px 12px">${usages.map(u=>{
    const dot=S.costumes.find(c=>c.id===u.衣装id)?.状態==='修繕中'?'sdot-repair':S.costumes.find(c=>c.id===u.衣装id)?.状態==='廃棄'?'sdot-retire':'sdot-active';
    return `<div class="costume-card" data-eu="${u.id}" data-memo="${esc(u.メモ)}" data-role="${esc(u.役柄)}">
      <div class="costume-img">
        <div class="sdot ${dot}"></div>
        ${u.写真URL?`<img src="${esc(u.写真URL)}" loading="lazy" alt="" class="usage-photo" data-cid="${u.衣装id}" style="cursor:zoom-in">`:'<i class="ti ti-hanger"></i>'}
        <div style="position:absolute;top:5px;right:5px;display:flex;gap:4px">
          <button class="icon-sm" data-eu="${u.id}" data-memo="${esc(u.メモ)}" data-role="${esc(u.役柄)}"><i class="ti ti-pencil"></i></button>
          <button class="icon-sm danger" data-du="${u.id}"><i class="ti ti-trash"></i></button>
        </div>
      </div>
      <div class="costume-meta">
        <div class="costume-code">${esc(u.衣装ID_表示)}</div>
        <div class="costume-name">${esc(u.衣装名)||'（名称未設定）'}</div>
        ${u.役柄?`<div style="font-size:10px;color:var(--tx2);display:flex;align-items:center;gap:3px"><i class="ti ti-user" style="font-size:10px"></i>${esc(u.役柄)}</div>`:''}
        ${u.メモ?`<div class="tl-memo" style="margin-top:3px;font-size:10px"><i class="ti ti-note" style="font-size:10px"></i> ${esc(u.メモ)}</div>`:''}
      </div>
    </div>`;
  }).join('')}</div>`:'<div class="empty" style="padding:20px"><i class="ti ti-hanger" style="font-size:28px;margin-bottom:6px"></i><p>衣装未登録</p></div>';

  document.getElementById('btnLC').onclick=openLinkCostumeModal;

  // 演目写真イベント
  let repPhotoIdx=0;
  const repMainEl=document.getElementById('repPhotoMain');
  if(repMainEl){
    repMainEl.onclick=()=>openLightbox(repPhotos,repPhotoIdx);
    document.querySelectorAll('[data-ridx]').forEach(t=>{
      t.onclick=()=>{
        repPhotoIdx=parseInt(t.dataset.ridx);
        document.querySelectorAll('[data-ridx]').forEach(x=>x.classList.remove('active'));
        t.classList.add('active');
        repMainEl.querySelector('img').src=repPhotos[repPhotoIdx].URL;
      };
    });
  }
  const repAddEl=document.getElementById('repAddPhoto');
  if(repAddEl) repAddEl.onclick=()=>selectPhotoForRep();
  ul.querySelectorAll('.icon-sm[data-eu]').forEach(b=>{b.onclick=(e)=>{e.stopPropagation();openEditUsage(b.dataset.eu,b.dataset.role,b.dataset.memo);};});
  ul.querySelectorAll('.icon-sm[data-du]').forEach(b=>{b.onclick=(e)=>{e.stopPropagation();confirmDeleteUsage(b.dataset.du);};});
  ul.querySelectorAll('.usage-photo').forEach(img=>{
    img.onclick=(e)=>{
      e.stopPropagation();
      const photos=S.photos.filter(p=>p.衣装id===img.dataset.cid);
      if(photos.length)openLightbox(photos,0);
    };
  });
}

// ============================================================
//  演目 編集・削除
// ============================================================
function openEditRep(){
  closeMenu();const r=S.curRep;
  const repPhotos=r.写真||[];
  const pendingDelRepPhotos=new Set();
  const repPhotoSection=repPhotos.length?`
    <div class="field">
      <div class="field-label"><i class="ti ti-photo"></i>写真管理</div>
      <div style="font-size:11px;color:var(--tx3);margin-bottom:6px">×でマーク → 保存で確定 <span id="erPhotoLbl" style="color:var(--gd);font-weight:700"></span></div>
      <div style="display:flex;flex-wrap:wrap;gap:6px">
        ${repPhotos.map(p=>`
          <div style="position:relative" data-pid="${p.id}">
            <div style="width:72px;height:72px;border-radius:8px;overflow:hidden;border:${p.種別==='メイン'?'2px solid var(--gr)':'0.5px solid var(--br)'};background:var(--bg3);display:flex;align-items:center;justify-content:center;cursor:pointer" data-setrep="${p.id}">
              ${p.URL?`<img src="${esc(p.URL)}" style="width:100%;height:100%;object-fit:cover" alt="">`:'<i class="ti ti-photo" style="font-size:24px;color:var(--br2)"></i>'}
            </div>
            <div data-drp="${p.id}" style="position:absolute;top:-6px;right:-6px;width:22px;height:22px;background:var(--rd);color:#fff;border-radius:50%;border:2px solid #fff;font-size:11px;display:flex;align-items:center;justify-content:center;cursor:pointer;z-index:2">
              <i class="ti ti-x"></i>
            </div>
            <div style="font-size:9px;text-align:center;margin-top:2px;color:${p.種別==='メイン'?'var(--gr)':'var(--tx3)'};font-weight:${p.種別==='メイン'?'700':'400'}">${p.種別==='メイン'?'★メイン':esc(p.種別)}</div>
          </div>`).join('')}
        ${repPhotos.length>1?'<div style="font-size:10px;color:var(--tx3);width:100%;margin-top:2px">写真をタップしてメインに設定</div>':''}
      </div>
    </div>`:'';
  openModal('演目を編集',`
    ${repPhotoSection}
    <div class="field"><div class="field-label">演目名</div><input id="erName" value="${esc(r.演目名)}"></div>
    <div class="field"><div class="field-label">クラス</div><input id="erClass" value="${esc(r.クラス)}"></div>
    <div class="field"><div class="field-label">備考</div><textarea id="erMemo">${esc(r.備考)}</textarea></div>
  `,'保存する',async()=>{
    const btn=document.getElementById('mOk');
    setBtn(btn,'<i class="ti ti-loader-2" style="animation:spin 1s linear infinite"></i> 保存中...',true);
    const body={id:r.id,演目名:document.getElementById('erName').value,クラス:document.getElementById('erClass').value,備考:document.getElementById('erMemo').value};
    try{
      // 削除予定写真を一括処理
      if(pendingDelRepPhotos.size>0){
        for(const pid of pendingDelRepPhotos){
          await PhotoAPI.delete(pid);
          S.curRep.写真=(S.curRep.写真||[]).filter(p=>p.id!==pid);
          S.photos=S.photos.filter(p=>p.id!==pid);
        }
      }
      await RepertoireAPI.update(body);localUpdateRep(r.id,body);Object.assign(S.curRep,body);
      saveCache({costumes:S.costumes,photos:S.photos,repertoires:S.repertoires,usages:S.usages,settings:S.settings,declarations:S.declarations,happiouDates:S.happiouDates,rehearsalDates:S.rehearsalDates,staffMap:S.staffMap});
      setBtn(btn,'<i class="ti ti-circle-check"></i> 保存完了！',false,'var(--gr2)');
      toast('保存しました');
      setTimeout(()=>{closeModal();renderRepDetail(document.getElementById('pageBody'));},700);
    }catch(e){setBtn(btn,'<i class="ti ti-device-floppy"></i> 保存する',false);toast('保存失敗: '+e.message);}
  },(ov)=>{
    bindPhotoDelBtns('[data-drp]', pendingDelRepPhotos, 'erPhotoLbl', ov);
    // メインに設定イベント（タップ）
    ov.querySelectorAll('[data-setrep]').forEach(el=>{
      el.onclick=async(e)=>{
        e.stopPropagation();
        const pid=el.dataset.setrep;
        const photo=repPhotos.find(p=>p.id===pid);
        if(!photo||photo.種別==='メイン')return;
        try{
          const oldMain=repPhotos.find(p=>p.種別==='メイン');
          if(oldMain) await api('updatePhoto',{id:oldMain.id,種別:'アングル'});
          await api('updatePhoto',{id:pid,種別:'メイン',順番:1});
          toast('メイン写真を変更しました');
          await refreshRepPhotos(r.id);
          closeModal();
          setTimeout(openEditRep,50);
        }catch(e2){toast('変更失敗: '+e2.message);}
      };
    });
  });
}

function confirmDeleteRep(){
  closeMenu();
  showConfirm('この演目を削除しますか？\n衣装の紐づけも削除されます。',async()=>{
    try{await RepertoireAPI.delete(S.curRep.id);localDeleteRep(S.curRep.id);toast('削除しました');goBack();}
    catch(e){toast('削除失敗: '+e.message);}
  });
}

// ============================================================
//  演目登録
// ============================================================
let arState={type:'劇・劇遊び',gardens:[]};
let drumIdx=0;
function initRepAdd(body){
  arState={type:'劇・劇遊び',gardens:[],photoFile:null};
  body.innerHTML=`
    <div style="flex:1;overflow-y:auto;padding:10px 12px 80px">
      <div class="field"><div class="field-label"><i class="ti ti-music"></i>演目名 <span class="req">必須</span></div><input id="arName" placeholder="例：【1歳児】劇遊び（どんないろがすき）"></div>
      <div class="field"><div class="field-label"><i class="ti ti-category"></i>種別</div>
        <div class="chip-grid-3" id="arType">
          ${[['劇・劇遊び','masks-theater'],['遊戯・ダンス','music'],['その他','dots']].map(([t,ic],i)=>`<button class="chip ${i===0?'on':''}" data-t="${t}"><i class="ti ti-${ic}"></i>${t}</button>`).join('')}
        </div>
      </div>
      <div class="field"><div class="field-label"><i class="ti ti-users"></i>クラス</div><input id="arClass" placeholder="例：1歳児、うみ組"></div>
      <div class="field"><div class="field-label"><i class="ti ti-calendar"></i>年度 <span class="req">必須</span></div>
        ${yearSelectHTML('arYearSel', new Date().getFullYear())}
      </div>
      <div class="field"><div class="field-label"><i class="ti ti-building"></i>実施園 <span class="req">必須</span></div>
        <div class="chip-grid" id="arGarden">${GARDENS.map(g=>`<button class="chip" data-g="${g}"><i class="ti ti-circle"></i>${g}</button>`).join('')}</div>
      </div>
      <div class="field"><div class="field-label"><i class="ti ti-note"></i>備考</div><textarea id="arMemo"></textarea></div>
      <div class="field"><div class="field-label"><i class="ti ti-photo"></i>写真（後から追加も可）</div>
        <div id="arPhotoPrev" style="display:none;margin-bottom:6px"><img id="arPhotoImg" style="width:100%;border-radius:var(--r);max-height:160px;object-fit:cover"></div>
        <div id="arPhotoBtn" style="background:var(--bg3);border:1px dashed var(--br2);border-radius:var(--r);padding:16px;text-align:center;cursor:pointer;color:var(--tx3)">
          <i class="ti ti-cloud-upload" style="font-size:24px;display:block;margin-bottom:4px"></i>
          <div style="font-size:12px" id="arPhotoLabel">タップして写真を選択</div>
        </div>
      </div>
    </div>
    <div style="padding:10px 12px 14px;border-top:0.5px solid var(--br);background:var(--bg2);flex-shrink:0;display:flex;gap:8px">
      <button class="btn-sub" style="flex:0 0 80px" id="arCancel">キャンセル</button>
      <button class="btn-primary" id="arSubmit"><i class="ti ti-device-floppy"></i>登録する</button>
    </div>`;

  // 写真選択
  arState.photoFile=null;
  document.getElementById('arPhotoBtn').onclick=()=>{
    const inp=document.createElement('input');inp.type='file';inp.accept='image/*';
    inp.onchange=e=>{const f=e.target.files[0];if(!f)return;arState.photoFile=f;
      const rd=new FileReader();rd.onload=ev=>{document.getElementById('arPhotoImg').src=ev.target.result;document.getElementById('arPhotoPrev').style.display='block';document.getElementById('arPhotoLabel').textContent=f.name;};rd.readAsDataURL(f);};
    inp.click();
  };

  body.querySelectorAll('#arType .chip').forEach(b=>b.onclick=()=>{body.querySelectorAll('#arType .chip').forEach(x=>x.classList.remove('on'));b.classList.add('on');arState.type=b.dataset.t;});
  body.querySelectorAll('#arGarden .chip').forEach(b=>b.onclick=()=>{b.classList.toggle('on');const g=b.dataset.g,ic=b.querySelector('i');if(b.classList.contains('on')){arState.gardens.push(g);ic.className='ti ti-circle-check';}else{arState.gardens=arState.gardens.filter(x=>x!==g);ic.className='ti ti-circle';}});
  document.getElementById('arCancel').onclick=goBack;
  document.getElementById('arSubmit').onclick=submitRep;
  // drumIdxはsubmit時にarYearSelから直接取得するため初期化不要
}

async function submitRep(){
  if(!document.getElementById('arName').value){toast('演目名を入力してください');return;}
  if(!arState.gardens.length){toast('実施園を選択してください');return;}
  const btn=document.getElementById('arSubmit');
  setBtn(btn,'<i class="ti ti-loader-2" style="animation:spin 1s linear infinite"></i> 登録中...',true);
  try{
    const res=await RepertoireAPI.add({演目名:document.getElementById('arName').value,種別:arState.type,クラス:document.getElementById('arClass').value,年度:parseInt(document.getElementById('arYearSel')?.value||new Date().getFullYear()),園:arState.gardens.join('・'),備考:document.getElementById('arMemo').value});
    // 写真があればアップロード
    if(arState.photoFile){
      setBtn(btn,'<i class="ti ti-loader-2" style="animation:spin 1s linear infinite"></i> 写真保存中...',true);
      try{
        const base64=await resizeToBase64(arState.photoFile);
        await PhotoAPI.add({演目id:res.id,衣装id:'',base64,mimeType:'image/jpeg',fileName:'rep_'+res.id+'_'+Date.now()+'.jpg',種別:'メイン',順番:1});
      }catch(pe){console.warn('写真アップロード失敗:',pe);}
    }
    const newR={id:res.id,演目名:document.getElementById('arName').value,種別:arState.type,クラス:document.getElementById('arClass').value,年度:parseInt(document.getElementById('arYearSel')?.value||new Date().getFullYear()),園:arState.gardens.join('・'),備考:document.getElementById('arMemo').value,衣装数:0};
    localAddRep(newR);
    setBtn(btn,'<i class="ti ti-circle-check"></i> 登録完了！',false,'var(--gr2)');
    toast('演目を登録しました');
    setTimeout(goBack,700);
  }catch(e){setBtn(btn,'<i class="ti ti-device-floppy"></i> 登録する',false);toast('登録失敗: '+e.message);}
}

// ドラムロール
const YEARS=[];for(let y=2018;y<=2048;y++)YEARS.push(y);
function initDrum(){
  drumIdx=YEARS.indexOf(new Date().getFullYear());if(drumIdx<0)drumIdx=0;
  const dl=document.getElementById('arDL');if(!dl)return;
  // セレクトボックスのイベント
  setTimeout(()=>{
    const sel=document.getElementById('arYearSel');
    if(sel) sel.onchange=e=>{drumIdx=YEARS.indexOf(parseInt(e.target.value));};
  },0);
}

// ============================================================
//  紐づけモーダル（演目→衣装）
// ============================================================
function openLinkCostumeModal(){
  const checked=new Set();
  openModal('衣装を選んで追加',`
    <div style="position:relative;margin-bottom:8px">
      <i class="ti ti-search" style="position:absolute;left:10px;top:50%;transform:translateY(-50%);font-size:16px;color:var(--tx3)"></i>
      <input id="lcS" placeholder="衣装IDや名称で絞り込み…" style="width:100%;height:34px;border:0.5px solid var(--br2);border-radius:17px;padding:0 12px 0 34px;font-size:13px;background:var(--bg3);font-family:inherit;outline:none">
    </div>
    <div class="sel-list" id="lcList" style="max-height:220px"></div>
    <div class="sel-bar"><span id="lcCnt">0件選択中</span><span style="font-size:10px;opacity:.8">タップで選択</span></div>
    <div class="field" style="margin-top:10px;margin-bottom:0"><div class="field-label"><i class="ti ti-note"></i>この演目での使い方メモ</div><textarea id="lcMemo" placeholder="役柄・使用色・注意事項など" style="height:60px"></textarea></div>
  `,'紐づける',async()=>{
    if(!checked.size){toast('衣装を選択してください');return;}
    const btn=document.getElementById('mOk');
    setBtn(btn,'<i class="ti ti-loader-2" style="animation:spin 1s linear infinite"></i> 処理中...',true);
    const memo=document.getElementById('lcMemo').value;
    try{
      for(const cid of checked){
        const res=await UsageAPI.add({演目id:S.curRep.id,衣装id:cid,メモ:memo});
        const c=S.costumes.find(x=>x.id===cid)||{};
        const u={id:res.id,演目id:S.curRep.id,衣装id:cid,メモ:memo,衣装ID_表示:c.衣装ID||'',衣装名:c.衣装名||'',写真URL:c.メイン写真URL||''};
        S.usages.push(u);
        if(!S.curRepUsages)S.curRepUsages=[];
        S.curRepUsages.push(u);
        localAddUsage(u);
      }
      toast(checked.size+'件を紐づけました');closeModal();
      renderRepDetail(document.getElementById('pageBody'));
    }catch(e){setBtn(btn,'<i class="ti ti-link"></i> 紐づける',false);toast('失敗: '+e.message);}
  });
  const renderL=(q='')=>{
    const list=S.costumes.filter(c=>c.状態==='現役'&&`${c.衣装ID}${c.衣装名}`.toLowerCase().includes(q.toLowerCase()));
    document.getElementById('lcList').innerHTML=list.map(c=>`
      <div class="sel-item ${checked.has(c.id)?'checked':''}" data-id="${c.id}">
        <div class="sel-check"><i class="ti ti-check"></i></div>
        <div class="sel-thumb">${c.メイン写真URL?`<img src="${esc(c.メイン写真URL)}" alt="">`:'<i class="ti ti-hanger"></i>'}</div>
        <div style="flex:1;min-width:0"><div style="font-size:10px;color:var(--tx3)">${esc(c.衣装ID)}</div><div style="font-size:12px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.衣装名)||'（名称未設定）'}</div><div style="font-size:10px;color:var(--tx2)"><i class="ti ti-map-pin" style="font-size:10px"></i> ${esc(c.保管場所)}</div></div>
      </div>`).join('')||'<div style="padding:16px;text-align:center;font-size:12px;color:var(--tx3)">該当なし</div>';
    document.querySelectorAll('#lcList .sel-item').forEach(it=>it.onclick=()=>{const id=it.dataset.id;if(checked.has(id)){checked.delete(id);it.classList.remove('checked');}else{checked.add(id);it.classList.add('checked');}document.getElementById('lcCnt').textContent=checked.size+'件選択中';});
  };
  renderL();document.getElementById('lcS').oninput=e=>renderL(e.target.value);
}

// ============================================================
//  紐づけモーダル（衣装→演目）
// ============================================================
function openLinkRepModal(){
  const checked=new Set();
  openModal('演目を選んで紐づける',`
    <div style="display:flex;gap:6px;margin-bottom:8px">
      <select id="lrY" style="flex:1;height:32px;font-size:12px;border:0.5px solid var(--br2);border-radius:var(--r-sm);font-family:inherit;background:var(--bg3)"><option value="">全年度</option></select>
      <select id="lrG" style="flex:1;height:32px;font-size:12px;border:0.5px solid var(--br2);border-radius:var(--r-sm);font-family:inherit;background:var(--bg3)"><option value="">全園</option>${GARDENS.map(g=>`<option>${g}</option>`).join('')}</select>
    </div>
    <div class="sel-list" id="lrList" style="max-height:220px"></div>
    <div class="sel-bar"><span id="lrCnt">0件選択中</span><span style="font-size:10px;opacity:.8">タップで選択</span></div>
    <div class="field" style="margin-top:10px;margin-bottom:0"><div class="field-label"><i class="ti ti-note"></i>この衣装の使い方メモ</div><textarea id="lrMemo" placeholder="役柄・使用色・注意事項など" style="height:60px"></textarea></div>
  `,'紐づける',async()=>{
    if(!checked.size){toast('演目を選択してください');return;}
    const btn=document.getElementById('mOk');
    setBtn(btn,'<i class="ti ti-loader-2" style="animation:spin 1s linear infinite"></i> 処理中...',true);
    const memo=document.getElementById('lrMemo').value;
    try{
      for(const rid of checked){
        const res=await UsageAPI.add({演目id:rid,衣装id:S.curCostume.id,メモ:memo});
        const r=S.repertoires.find(x=>x.id===rid)||{};
        const u={id:res.id,演目id:rid,衣装id:S.curCostume.id,メモ:memo,演目名:r.演目名||'',園:r.園||'',年度:r.年度||'',役柄:''};
        S.usages.push(u);
        if(!S.curCostume.使用履歴)S.curCostume.使用履歴=[];
        S.curCostume.使用履歴.unshift(u);
        localAddUsage(u);
      }
      toast(checked.size+'件を紐づけました');closeModal();
      renderCostumeDetail(document.getElementById('pageBody'));
    }catch(e){setBtn(btn,'<i class="ti ti-link"></i> 紐づける',false);toast('失敗: '+e.message);}
  });
  const years=[...new Set(S.repertoires.map(r=>r.年度))].sort((a,b)=>b-a);
  const ys=document.getElementById('lrY');years.forEach(y=>{const o=document.createElement('option');o.value=y;o.textContent=y+'年度';ys.appendChild(o);});
  const renderL=()=>{
    const yv=document.getElementById('lrY').value,gv=document.getElementById('lrG').value;
    let list=S.repertoires;if(yv)list=list.filter(r=>String(r.年度)===String(yv));if(gv)list=list.filter(r=>String(r.園||'').indexOf(gv)>=0);
    document.getElementById('lrList').innerHTML=list.map(r=>`
      <div class="sel-item ${checked.has(r.id)?'checked':''}" data-id="${r.id}">
        <div class="sel-check"><i class="ti ti-check"></i></div>
        <div style="flex:1;min-width:0"><div style="font-size:10px;display:flex;gap:4px;align-items:center">${gBadge(r.園)}<span style="color:var(--tx3)">${esc(r.年度)}年度</span></div><div style="font-size:12px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px">${esc(r.演目名)}</div></div>
      </div>`).join('')||'<div style="padding:16px;text-align:center;font-size:12px;color:var(--tx3)">該当なし</div>';
    document.querySelectorAll('#lrList .sel-item').forEach(it=>it.onclick=()=>{const id=it.dataset.id;if(checked.has(id)){checked.delete(id);it.classList.remove('checked');}else{checked.add(id);it.classList.add('checked');}document.getElementById('lrCnt').textContent=checked.size+'件選択中';});
  };
  renderL();document.getElementById('lrY').onchange=renderL;document.getElementById('lrG').onchange=renderL;
}

// ============================================================
//  メモ・役柄編集
// ============================================================
function openEditUsage(uid,role,memo){
  openModal('衣装の使い方を編集',`
    <div class="field"><div class="field-label"><i class="ti ti-user"></i>役柄</div><input id="euR" value="${esc(role)}" placeholder="例：うさぎ"></div>
    <div class="field" style="margin-bottom:0"><div class="field-label"><i class="ti ti-note"></i>メモ</div><textarea id="euM" style="height:80px">${esc(memo)}</textarea></div>
  `,'保存する',async()=>{
    const btn=document.getElementById('mOk');
    setBtn(btn,'<i class="ti ti-loader-2" style="animation:spin 1s linear infinite"></i> 保存中...',true);
    try{
      const newRole=document.getElementById('euR').value,newMemo=document.getElementById('euM').value;
      await UsageAPI.update({id:uid,役柄:newRole,メモ:newMemo});
      // ローカル更新
      const u=S.usages.find(x=>x.id===uid);if(u){u.役柄=newRole;u.メモ=newMemo;}
      if(S.curRepUsages){const cu=S.curRepUsages.find(x=>x.id===uid);if(cu){cu.役柄=newRole;cu.メモ=newMemo;}}
      if(S.curCostume?.使用履歴){const ch=S.curCostume.使用履歴.find(x=>x.id===uid);if(ch){ch.役柄=newRole;ch.メモ=newMemo;}}
      setBtn(btn,'<i class="ti ti-circle-check"></i> 保存完了！',false,'var(--gr2)');
      toast('保存しました');
      setTimeout(()=>{closeModal();renderRepDetail(document.getElementById('pageBody'));},700);
    }catch(e){setBtn(btn,'<i class="ti ti-device-floppy"></i> 保存する',false);toast('保存失敗: '+e.message);}
  });
}

function openEditUsageFromCostume(uid,role,memo){
  openModal('衣装の使い方を編集',`
    <div class="field"><div class="field-label"><i class="ti ti-user"></i>役柄</div><input id="euR" value="${esc(role)}" placeholder="例：うさぎ"></div>
    <div class="field" style="margin-bottom:0"><div class="field-label"><i class="ti ti-note"></i>メモ</div><textarea id="euM" style="height:80px">${esc(memo)}</textarea></div>
  `,'保存する',async()=>{
    const btn=document.getElementById('mOk');
    setBtn(btn,'<i class="ti ti-loader-2" style="animation:spin 1s linear infinite"></i> 保存中...',true);
    try{
      const newRole=document.getElementById('euR').value,newMemo=document.getElementById('euM').value;
      await UsageAPI.update({id:uid,役柄:newRole,メモ:newMemo});
      const u=S.usages.find(x=>x.id===uid);if(u){u.役柄=newRole;u.メモ=newMemo;}
      if(S.curCostume?.使用履歴){const ch=S.curCostume.使用履歴.find(x=>x.id===uid);if(ch){ch.役柄=newRole;ch.メモ=newMemo;}}
      setBtn(btn,'<i class="ti ti-circle-check"></i> 保存完了！',false,'var(--gr2)');
      toast('保存しました');
      setTimeout(()=>{closeModal();renderCostumeDetail(document.getElementById('pageBody'));},700);
    }catch(e){setBtn(btn,'<i class="ti ti-device-floppy"></i> 保存する',false);toast('保存失敗: '+e.message);}
  });
}

function confirmDeleteUsage(uid){
  showConfirm('この紐づけを解除しますか？',async()=>{
    try{
      await UsageAPI.delete(uid);localDeleteUsage(uid);
      if(S.curRepUsages)S.curRepUsages=S.curRepUsages.filter(u=>u.id!==uid);
      toast('解除しました');renderRepDetail(document.getElementById('pageBody'));
    }catch(e){toast('失敗: '+e.message);}
  });
}

// ============================================================
//  設定
// ============================================================
function renderSettings(body){
  body.innerHTML=`
    <div style="flex:1;overflow-y:auto;padding-bottom:20px">
      <div class="section"><div class="settings-section-title"><i class="ti ti-building"></i>マイ園設定</div></div>
      <div style="font-size:11px;color:var(--tx3);padding:0 12px 6px"><i class="ti ti-device-mobile" style="font-size:12px"></i> この端末だけの設定です（他の人には影響しません）</div>
      <div class="card" style="padding:10px 12px">
        <div class="chip-grid" id="mgChips">${GARDENS.map(g=>`<button class="chip ${S.myGarden===g?'on':''}" data-g="${g}">${g}</button>`).join('')}</div>
      </div>
      <div class="section"><div class="settings-section-title"><i class="ti ti-arrows-sort"></i>園の表示順</div></div>
      <div style="font-size:11px;color:var(--tx3);padding:0 12px 6px">マイ園が自動で先頭になります</div>
      <div style="padding:0 12px" id="orderList"></div>
      <div style="padding:12px"><button class="btn-primary" id="btnSaveS"><i class="ti ti-device-floppy"></i>設定を保存</button></div>

      <div class="section"><div class="settings-section-title"><i class="ti ti-calendar-event"></i>発表会日設定（${new Date().getFullYear()}年度）</div></div>
      <div class="card" style="padding:0">
        ${GARDENS.map(g=>`
          <div style="display:flex;align-items:center;gap:10px;padding:10px 12px;border-bottom:0.5px solid var(--br)">
            <div style="min-width:70px;font-size:13px;font-weight:700;color:var(--tx)">${g}</div>
            <input type="date" id="hdate_${g}" value="${toDateInput(S.happiouDates[g]||'')}" style="flex:1;height:34px;font-size:13px">
          </div>`).join('')}
        <div style="padding:10px 12px">
          <button class="btn-primary" id="btnSaveHDates" style="background:var(--gr)"><i class="ti ti-device-floppy"></i>発表会日を保存</button>
        </div>
      </div>

      <div class="section"><div class="settings-section-title"><i class="ti ti-calendar-time"></i>リハーサル日設定（${new Date().getFullYear()}年度）</div></div>
      <div class="card" style="padding:0">
        ${GARDENS.map(g=>{
          const rdates=S.rehearsalDates[g]||[];
          return `
          <div style="padding:10px 12px;border-bottom:0.5px solid var(--br)">
            <div style="font-size:13px;font-weight:700;color:var(--tx);margin-bottom:6px">${g}</div>
            <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px">
              ${rdates.map(d=>`<span style="display:inline-flex;align-items:center;gap:4px;background:var(--gr-l);border:0.5px solid var(--gr-b);border-radius:12px;padding:2px 8px;font-size:11px">${formatDate(d)}<button data-del-rdate="${g}" data-rdate="${d}" style="background:none;border:none;cursor:pointer;font-size:11px;color:var(--tx3);padding:0;line-height:1"><i class="ti ti-x"></i></button></span>`).join('')}
              ${!rdates.length?`<span style="font-size:11px;color:var(--tx3)">未設定</span>`:''}
            </div>
            <div style="display:flex;gap:4px;margin-bottom:6px">
              <button class="rdate-mode-btn on" data-mode="single" data-garden="${g}" style="flex:1;height:28px;border-radius:var(--r-sm);border:0.5px solid var(--gr);background:var(--gr);color:#fff;font-size:11px;cursor:pointer;font-family:inherit">個別追加</button>
              <button class="rdate-mode-btn" data-mode="range" data-garden="${g}" style="flex:1;height:28px;border-radius:var(--r-sm);border:0.5px solid var(--br2);background:var(--bg3);color:var(--tx2);font-size:11px;cursor:pointer;font-family:inherit">範囲指定</button>
            </div>
            <div id="rdate_single_${g}" style="display:flex;gap:6px">
              <input type="date" id="rdate_input_${g}" style="flex:1;height:32px;border:0.5px solid var(--br2);border-radius:var(--r-sm);padding:0 8px;font-size:12px">
              <button data-add-rdate="${g}" style="height:32px;padding:0 12px;border-radius:var(--r-sm);border:none;background:var(--gr);color:#fff;font-size:12px;cursor:pointer;font-family:inherit">追加</button>
            </div>
            <div id="rdate_range_${g}" style="display:none;gap:6px;flex-wrap:wrap;align-items:center">
              <input type="date" id="rdate_from_${g}" style="flex:1;min-width:100px;height:32px;border:0.5px solid var(--br2);border-radius:var(--r-sm);padding:0 8px;font-size:12px">
              <span style="font-size:12px;color:var(--tx2)">〜</span>
              <input type="date" id="rdate_to_${g}" style="flex:1;min-width:100px;height:32px;border:0.5px solid var(--br2);border-radius:var(--r-sm);padding:0 8px;font-size:12px">
              <button data-add-rdate-range="${g}" style="width:100%;height:32px;margin-top:4px;border-radius:var(--r-sm);border:none;background:var(--gr);color:#fff;font-size:12px;cursor:pointer;font-family:inherit">一括追加</button>
            </div>
          </div>`;
        }).join('')}
      </div>

      <div class="section"><div class="settings-section-title"><i class="ti ti-printer"></i>衣装ID ラベル印刷</div></div>
      <div class="card" style="padding:12px">
        <div style="font-size:11px;color:var(--tx3);margin-bottom:10px">ジップロックに入れる衣装ID紙をA4横向きで印刷します</div>
        <button class="btn-primary" id="btnOpenLabelPrint" style="background:var(--gr)"><i class="ti ti-printer"></i>ラベルを作成</button>
      </div>

      <div class="section"><div class="settings-section-title"><i class="ti ti-users"></i>職員名マスタ</div></div>
      <div style="font-size:11px;color:var(--tx3);padding:0 12px 6px">使用表明時のプルダウン候補を園ごとに管理できます</div>
      <div class="card" style="padding:10px 12px" id="staffMasterCard">
        <div class="chip-grid" id="staffGardenChips" style="margin-bottom:10px">
          ${GARDENS.map((g,i)=>`<button class="chip ${i===0?'on':''}" data-sg="${g}">${g}</button>`).join('')}
        </div>
        <div id="staffListWrap"></div>
        <div style="display:flex;gap:6px;margin-top:8px">
          <input id="staffNameInput" placeholder="職員名を入力" style="flex:1;height:36px;border:0.5px solid var(--br2);border-radius:var(--r-sm);padding:0 10px;font-size:13px;font-family:inherit;background:var(--bg);color:var(--tx);outline:none">
          <button id="btnAddStaff" style="height:36px;padding:0 14px;border-radius:var(--r-sm);border:none;background:var(--gr);color:#fff;font-size:13px;font-weight:700;cursor:pointer;font-family:inherit"><i class="ti ti-plus"></i></button>
        </div>
      </div>

      <div class="section"><div class="settings-section-title"><i class="ti ti-tools"></i>データ修復</div></div>
      <div class="card" style="padding:12px">
        <div style="font-size:11px;color:var(--tx3);margin-bottom:10px">IDが壊れた衣装データを自動検出・修復します</div>
        <button class="btn-primary" id="btnRepairData" style="background:var(--gd)"><i class="ti ti-tools"></i>データを修復する</button>
        <div id="repairStatus" style="margin-top:8px;font-size:12px;color:var(--tx2)"></div>
      </div>

      <div class="section"><div class="settings-section-title"><i class="ti ti-restore"></i>削除済み衣装</div></div>
      <div class="card" style="padding:12px">
        <div style="font-size:11px;color:var(--tx3);margin-bottom:10px">削除した衣装を復活させることができます</div>
        <button class="btn-primary" id="btnShowDeleted" style="background:var(--tx2)"><i class="ti ti-eye"></i>削除済み衣装を見る</button>
      </div>
    </div>`;
  const renderOrder=()=>{
    const order=orderedGardens();
    document.getElementById('orderList').innerHTML=order.map((g,i)=>`
      <div class="order-item ${i===0?'mine':''}" data-g="${g}" draggable="${i>0}" style="${i>0?'cursor:grab':'cursor:default'}">
        <span class="drag-handle"><i class="ti ti-grip-vertical"></i></span>
        <span style="min-width:20px;font-size:11px;color:var(--tx3)">${i+1}</span>
        <span style="flex:1">${g}</span>
        ${i===0?'<span class="badge badge-active" style="margin-left:4px">マイ園</span>':''}
      </div>`).join('');
    bindOrderDrag();
  };
  renderOrder();

  // ドラッグ＆ドロップで並び替え（マイ園=先頭は固定、残り3園のみ可動）
  function bindOrderDrag(){
    const list=document.getElementById('orderList');
    let dragG=null;

    list.querySelectorAll('.order-item[draggable="true"]').forEach(el=>{
      el.addEventListener('dragstart',e=>{
        dragG=el.dataset.g;
        el.style.opacity='0.4';
        e.dataTransfer.effectAllowed='move';
      });
      el.addEventListener('dragend',()=>{el.style.opacity='1';});
      el.addEventListener('dragover',e=>{
        e.preventDefault();
        if(el.dataset.g===dragG)return;
        const rect=el.getBoundingClientRect();
        const before=(e.clientY-rect.top)<rect.height/2;
        el.style.borderTop=before?'2px solid var(--gr)':'';
        el.style.borderBottom=!before?'2px solid var(--gr)':'';
      });
      el.addEventListener('dragleave',()=>{el.style.borderTop='';el.style.borderBottom='';});
      el.addEventListener('drop',e=>{
        e.preventDefault();
        el.style.borderTop='';el.style.borderBottom='';
        if(!dragG||el.dataset.g===dragG)return;
        const rect=el.getBoundingClientRect();
        const before=(e.clientY-rect.top)<rect.height/2;
        // S.gardenOrderから一旦除外して、目的の位置に挿入
        S.gardenOrder=S.gardenOrder.filter(x=>x!==dragG);
        const targetIdx=S.gardenOrder.indexOf(el.dataset.g);
        S.gardenOrder.splice(before?targetIdx:targetIdx+1,0,dragG);
        renderOrder();
      });
    });

    // タッチ対応（長押しドラッグ）
    let touchDragEl=null, touchStartY=0, longPressT=null;
    list.querySelectorAll('.order-item[draggable="true"]').forEach(el=>{
      el.addEventListener('touchstart',e=>{
        touchStartY=e.touches[0].clientY;
        longPressT=setTimeout(()=>{
          touchDragEl=el;
          el.style.opacity='0.5';
          el.style.background='var(--gr-l)';
        },300);
      },{passive:true});
      el.addEventListener('touchmove',e=>{
        if(longPressT && Math.abs(e.touches[0].clientY-touchStartY)>10){clearTimeout(longPressT);longPressT=null;}
        if(!touchDragEl)return;
        e.preventDefault();
        const y=e.touches[0].clientY;
        const items=Array.from(list.querySelectorAll('.order-item[draggable="true"]'));
        for(const item of items){
          if(item===touchDragEl)continue;
          const rect=item.getBoundingClientRect();
          if(y>rect.top && y<rect.bottom){
            const before=(y-rect.top)<rect.height/2;
            const dragG2=touchDragEl.dataset.g;
            S.gardenOrder=S.gardenOrder.filter(x=>x!==dragG2);
            const targetIdx=S.gardenOrder.indexOf(item.dataset.g);
            S.gardenOrder.splice(before?targetIdx:targetIdx+1,0,dragG2);
            renderOrder();
            // 再描画後、同じ要素を再取得してドラッグ継続
            setTimeout(()=>{
              const newEl=list.querySelector(`[data-g="${dragG2}"]`);
              if(newEl){touchDragEl=newEl;newEl.style.opacity='0.5';newEl.style.background='var(--gr-l)';}
            },0);
            break;
          }
        }
      },{passive:false});
      el.addEventListener('touchend',()=>{
        if(longPressT){clearTimeout(longPressT);longPressT=null;}
        if(touchDragEl){touchDragEl.style.opacity='1';touchDragEl.style.background='';touchDragEl=null;}
      });
    });
  }
  body.querySelectorAll('#mgChips .chip').forEach(b=>b.onclick=()=>{body.querySelectorAll('#mgChips .chip').forEach(x=>x.classList.remove('on'));b.classList.add('on');S.myGarden=b.dataset.g;renderOrder();});
  document.getElementById('btnOpenLabelPrint').onclick=openLabelPrintModal;
  document.getElementById('btnSaveHDates').onclick=async()=>{
    const btn=document.getElementById('btnSaveHDates');
    setBtn(btn,'<i class="ti ti-loader-2" style="animation:spin 1s linear infinite"></i> 保存中...',true);
    try{
      for(const g of GARDENS){
        const v=document.getElementById('hdate_'+g)?.value||'';
        await api('setSetting',{key:'happyouDate_'+g,value:v});
        S.happiouDates[g]=v;
      }
      setBtn(btn,'<i class="ti ti-circle-check"></i> 保存完了！',false,'var(--gr2)');
      toast('発表会日を保存しました');
      setTimeout(()=>setBtn(btn,'<i class="ti ti-device-floppy"></i>発表会日を保存',false,''),2000);
    }catch(e){toast('保存失敗: '+e.message);}
  };
  document.getElementById('btnShowDeleted').onclick=openDeletedCostumesModal;
  document.getElementById('btnRepairData').onclick=openRepairModal;

  // リハーサル日の追加・削除
  const saveRehearsalDates=async(g,dates)=>{
    await apiPost('setSetting',{key:'rehearsalDates_'+g,value:JSON.stringify(dates)});
    S.rehearsalDates[g]=dates;
    saveCache({costumes:S.costumes,photos:S.photos,repertoires:S.repertoires,usages:S.usages,settings:S.settings,declarations:S.declarations,happiouDates:S.happiouDates,rehearsalDates:S.rehearsalDates,staffMap:S.staffMap});
  };
  // リハーサル日モード切り替え（個別/範囲）
  document.querySelectorAll('.rdate-mode-btn').forEach(btn=>{
    btn.onclick=()=>{
      const mode=btn.dataset.mode;
      const g=btn.dataset.garden;
      // ボタンの見た目切り替え
      document.querySelectorAll(`.rdate-mode-btn[data-garden="${g}"]`).forEach(b=>{
        const on=b.dataset.mode===mode;
        b.style.background=on?'var(--gr)':'var(--bg3)';
        b.style.color=on?'#fff':'var(--tx2)';
        b.style.borderColor=on?'var(--gr)':'var(--br2)';
      });
      // 入力欄切り替え
      document.getElementById('rdate_single_'+g).style.display=mode==='single'?'flex':'none';
      document.getElementById('rdate_range_'+g).style.display=mode==='range'?'flex':'none';
    };
  });

  // 範囲指定で一括追加
  document.querySelectorAll('[data-add-rdate-range]').forEach(btn=>{
    btn.onclick=async()=>{
      const g=btn.dataset.addRdateRange;
      const fromVal=document.getElementById('rdate_from_'+g)?.value;
      const toVal=document.getElementById('rdate_to_'+g)?.value;
      if(!fromVal||!toVal){toast('開始日と終了日を選択してください');return;}
      if(fromVal>toVal){toast('開始日は終了日より前にしてください');return;}
      // 開始日〜終了日の全日付を生成
      const dates=S.rehearsalDates[g]||[];
      const newDates=new Set(dates);
      const cur=new Date(fromVal);
      const end=new Date(toVal);
      let count=0;
      while(cur<=end){
        const d=cur.toISOString().slice(0,10);
        newDates.add(d);
        cur.setDate(cur.getDate()+1);
        count++;
        if(count>60){toast('範囲が広すぎます（最大60日）');return;}
      }
      btn.disabled=true;
      try{
        const sorted=[...newDates].sort();
        await saveRehearsalDates(g,sorted);
        toast(`${g}に${count}日分のリハーサル日を追加しました`);
        renderSettings(document.getElementById('pageBody'));
      }catch(e){toast('追加失敗: '+e.message);}finally{btn.disabled=false;}
    };
  });

  document.querySelectorAll('[data-add-rdate]').forEach(btn=>{
    btn.onclick=async()=>{
      const g=btn.dataset.addRdate;
      const val=document.getElementById('rdate_input_'+g)?.value;
      if(!val){toast('日付を選択してください');return;}
      const dates=S.rehearsalDates[g]||[];
      if(dates.includes(val)){toast('すでに登録済みです');return;}
      btn.disabled=true;
      try{
        const newDates=[...dates,val].sort();
        await saveRehearsalDates(g,newDates);
        toast(`${g}のリハーサル日を追加しました`);
        renderSettings(document.getElementById('pageBody'));
      }catch(e){toast('追加失敗: '+e.message);}finally{btn.disabled=false;}
    };
  });
  document.querySelectorAll('[data-del-rdate]').forEach(btn=>{
    btn.onclick=async()=>{
      const g=btn.dataset.delRdate;
      const d=btn.dataset.rdate;
      const dates=(S.rehearsalDates[g]||[]).filter(x=>x!==d);
      try{
        await saveRehearsalDates(g,dates);
        toast('リハーサル日を削除しました');
        renderSettings(document.getElementById('pageBody'));
      }catch(e){toast('削除失敗: '+e.message);}
    };
  });

  // 職員名マスタ（GAS経由で全端末共有）
  let staffGarden=GARDENS[0];

  const renderStaffList=()=>{
    const list=S.staffMap[staffGarden]||[];
    const wrap=document.getElementById('staffListWrap');
    if(!wrap)return;
    if(!list.length){
      wrap.innerHTML=`<div style="font-size:12px;color:var(--tx3);padding:8px 0 4px">登録された職員名はありません</div>`;
      return;
    }
    // idが必要なのでstaffMapにはidも保持（GASから受け取る形式に変更済み）
    wrap.innerHTML=`<div style="border:0.5px solid var(--br);border-radius:var(--r-sm);overflow:hidden;margin-bottom:2px">${list.map(item=>{
      const name=typeof item==='string'?item:(item.職員名||'');
      const id=typeof item==='string'?'':String(item.id||'');
      return `<div style="display:flex;align-items:center;gap:10px;padding:10px 12px;border-bottom:0.5px solid var(--br);background:var(--bg2)">
        <i class="ti ti-user" style="font-size:15px;color:var(--gr);flex-shrink:0"></i>
        <span style="flex:1;font-size:13px">${esc(name)}</span>
        <button data-del-staff-id="${esc(id)}" data-del-staff-name="${esc(name)}" style="width:32px;height:32px;border-radius:var(--r-sm);border:0.5px solid var(--br2);background:var(--bg3);color:var(--tx3);font-size:14px;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0"><i class="ti ti-trash"></i></button>
      </div>`;
    }).join('')}</div>`;
    wrap.querySelectorAll('[data-del-staff-id]').forEach(btn=>{
      btn.onclick=async()=>{
        const id=btn.dataset.delStaffId;
        const name=btn.dataset.delStaffName;
        btn.disabled=true;
        try{
          await api('deleteStaff',{id});
          S.staffMap[staffGarden]=(S.staffMap[staffGarden]||[]).filter(item=>String(typeof item==='string'?'':item.id)!==id);
          renderStaffList();
          toast(`「${name}」を削除しました`);
        }catch(e){toast('削除失敗: '+e.message);}
      };
    });
  };

  document.getElementById('staffGardenChips').querySelectorAll('.chip').forEach(b=>{
    b.onclick=()=>{
      document.getElementById('staffGardenChips').querySelectorAll('.chip').forEach(x=>x.classList.remove('on'));
      b.classList.add('on');
      staffGarden=b.dataset.sg;
      document.getElementById('staffNameInput').value='';
      renderStaffList();
    };
  });

  document.getElementById('btnAddStaff').onclick=async()=>{
    const name=document.getElementById('staffNameInput').value.trim();
    if(!name){toast('職員名を入力してください');return;}
    const list=S.staffMap[staffGarden]||[];
    const names=list.map(item=>typeof item==='string'?item:item.職員名);
    if(names.includes(name)){toast('すでに登録されています');return;}
    const btn=document.getElementById('btnAddStaff');
    btn.disabled=true;
    try{
      const res=await api('addStaff',{園:staffGarden,職員名:name});
      if(!S.staffMap[staffGarden])S.staffMap[staffGarden]=[];
      S.staffMap[staffGarden].push({id:res.id,職員名:name});
      document.getElementById('staffNameInput').value='';
      renderStaffList();
      toast(`${staffGarden}に「${name}」を追加しました`);
    }catch(e){toast('追加失敗: '+e.message);}finally{btn.disabled=false;}
  };
  document.getElementById('staffNameInput').onkeydown=e=>{if(e.key==='Enter')document.getElementById('btnAddStaff').click();};
  renderStaffList();
  document.getElementById('btnSaveS').onclick=async()=>{
    const btn=document.getElementById('btnSaveS');
    setBtn(btn,'<i class="ti ti-loader-2" style="animation:spin 1s linear infinite"></i> 保存中...',true);
    try{
      // この端末だけの設定として保存（他の人には影響しません）
      localStorage.setItem('myGarden_local',S.myGarden);
      localStorage.setItem('gardenOrder_local',S.gardenOrder.join(','));
      setBtn(btn,'<i class="ti ti-circle-check"></i> 保存完了！',false,'var(--gr2)');
      toast('この端末の設定を保存しました');
      setTimeout(()=>setBtn(btn,'<i class="ti ti-device-floppy"></i> 設定を保存',false,''),2000);
    }
    catch(e){setBtn(btn,'<i class="ti ti-device-floppy"></i> 設定を保存',false);toast('保存失敗: '+e.message);}
  };
}


// ============================================================
//  削除済み衣装の復活
// ============================================================
async function openRepairModal(){
  const ov=document.createElement('div');
  ov.id='repairPage';
  ov.style.cssText='position:fixed;inset:0;background:var(--bg);z-index:100;display:flex;flex-direction:column';
  ov.innerHTML=`
    <div class="hdr">
      <button class="hdr-back" id="rpBack"><i class="ti ti-arrow-left"></i></button>
      <span class="hdr-title"><i class="ti ti-tools"></i> データ修復</span>
    </div>
    <div style="flex:1;overflow-y:auto;padding:12px">
      <div style="font-size:12px;color:var(--tx2);margin-bottom:12px">IDが壊れた衣装データを検出して修復します。</div>
      <div id="rpBody">
        <div class="loading"><i class="ti ti-loader-2"></i>検索中...</div>
      </div>
    </div>`;
  App.appendChild(ov);
  document.getElementById('rpBack').onclick=()=>ov.remove();

  try{
    const result=await api('repairIds');
    const body=document.getElementById('rpBody');
    if(!result||result.fixed===0){
      body.innerHTML=`<div class="empty"><i class="ti ti-circle-check" style="font-size:36px;color:var(--gr)"></i><p>壊れたデータは見つかりませんでした</p></div>`;
      return;
    }
    body.innerHTML=`
      <div style="background:var(--gr-l);border:0.5px solid var(--gr-b);border-radius:var(--r);padding:12px;margin-bottom:12px">
        <div style="font-size:13px;font-weight:700;color:var(--gr2);margin-bottom:6px"><i class="ti ti-circle-check"></i> ${result.fixed}件のデータを修復しました</div>
        <div style="font-size:11px;color:var(--tx2)">ページを再読み込みして確認してください</div>
      </div>
      <div style="font-size:12px;font-weight:700;color:var(--tx);margin-bottom:8px">修復した衣装：</div>
      ${result.details.map(d=>`
        <div style="padding:8px 10px;background:var(--bg2);border:0.5px solid var(--br);border-radius:var(--r-sm);margin-bottom:6px;font-size:12px">
          <div style="font-weight:700">${esc(d.衣装ID)} ${esc(d.衣装名)}</div>
          <div style="color:var(--tx3);font-size:10px;margin-top:2px">ID修復：${esc(d.oldId)} → ${esc(d.newId)}</div>
          <div style="color:var(--tx3);font-size:10px">写真 ${d.photos}件も更新</div>
        </div>`).join('')}
      <button class="btn-primary" style="margin-top:12px" onclick="location.reload()"><i class="ti ti-refresh"></i>再読み込み</button>`;
  }catch(e){
    document.getElementById('rpBody').innerHTML=`<div class="empty"><p>修復失敗: ${esc(e.message)}</p></div>`;
  }
}

async function openDeletedCostumesModal(){
  // モーダルを使わず専用ページとして表示
  const ov=document.createElement('div');
  ov.id='deletedPage';
  ov.style.cssText='position:fixed;inset:0;background:var(--bg);z-index:100;display:flex;flex-direction:column';
  ov.innerHTML=`
    <div class="hdr">
      <button class="hdr-back" id="dpBack"><i class="ti ti-arrow-left"></i></button>
      <span class="hdr-title"><i class="ti ti-restore"></i> 削除済み衣装</span>
    </div>
    <div style="flex:1;overflow-y:auto;padding:12px">
      <div id="dpBody" style="display:flex;flex-direction:column;gap:8px">
        <div class="loading"><i class="ti ti-loader-2"></i>読み込み中...</div>
      </div>
    </div>`;
  App.appendChild(ov);
  document.getElementById('dpBack').onclick=()=>ov.remove();

  // データ取得
  let deleted=[];
  try{
    deleted=await api('getDeletedCostumes');
  }catch(e){
    document.getElementById('dpBody').innerHTML=`<div class="empty"><p>取得失敗: ${esc(e.message)}</p></div>`;
    return;
  }

  const body=document.getElementById('dpBody');
  if(!deleted.length){
    body.innerHTML='<div class="empty"><i class="ti ti-circle-check" style="font-size:36px;color:var(--rd)"></i><p>削除済みの衣装はありません</p></div>';
    return;
  }

  body.innerHTML=`
    <div style="font-size:11px;color:var(--tx3);margin-bottom:4px">「復活」を押すと衣装一覧に戻ります</div>
    ${deleted.map(c=>`
      <div style="display:flex;align-items:center;gap:10px;padding:12px;background:var(--bg2);border:0.5px solid var(--br);border-radius:var(--r);box-shadow:1px 1px 0 var(--br2)">
        <div style="flex:1;min-width:0">
          <div style="font-size:14px;font-weight:700;color:var(--tx)">${esc(c.衣装ID)}</div>
          <div style="font-size:12px;color:var(--tx2);margin-top:2px">${esc(c.カテゴリー||'')} ${esc(c.衣装名||'')}</div>
          <div style="font-size:11px;color:var(--tx3)">${esc(c.保管場所||'')} ${c.状態?'・'+esc(c.状態):''}</div>
        </div>
        <button id="restore_${c.id}" style="flex-shrink:0;height:36px;padding:0 14px;border-radius:var(--r-sm);border:none;background:var(--rd);color:#fff;font-size:12px;font-weight:700;font-family:inherit;cursor:pointer;display:flex;align-items:center;gap:4px">
          <i class="ti ti-restore"></i>復活
        </button>
      </div>`).join('')}`;

  // 復活ボタンにイベントを直接バインド
  deleted.forEach(c=>{
    const btn=document.getElementById('restore_'+c.id);
    if(!btn)return;
    btn.addEventListener('click',async()=>{
      if(!window.confirm(`「${c.衣装ID} ${c.衣装名||''}」を復活させますか？`))return;
      btn.disabled=true;
      btn.innerHTML='<i class="ti ti-loader-2" style="animation:spin 1s linear infinite"></i>';
      try{
        await api('restoreCostume',{id:c.id});
        toast('復活しました！');
        await loadAll();
        ov.remove();
      }catch(e){
        toast('復活失敗: '+e.message);
        btn.disabled=false;
        btn.innerHTML='<i class="ti ti-restore"></i>復活';
      }
    });
  });
}

// ============================================================
//  衣装IDラベル印刷
// ============================================================
const CAT_INITIALS=[
  {label:'オールインワン (A)',code:'A'},
  {label:'パンツ (P)',code:'P'},
  {label:'トップス (T)',code:'T'},
  {label:'スカート (S)',code:'S'},
  {label:'頭飾り (H)',code:'H'},
  {label:'その他 (O)',code:'O'},
];

function openLabelPrintModal(){
  openModal('衣装IDラベル印刷',`
    <div class="field">
      <div class="field-label"><i class="ti ti-tag"></i>イニシャル（カテゴリー）</div>
      <select id="lpCode" style="width:100%;height:38px;border:0.5px solid var(--br2);border-radius:var(--r-sm);padding:0 10px;font-size:14px;font-family:inherit;background:var(--bg2)">
        ${CAT_INITIALS.map(c=>`<option value="${c.code}">${c.label}</option>`).join('')}
      </select>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
      <div class="field"><div class="field-label">開始番号</div><input type="number" id="lpFrom" value="1" min="1"></div>
      <div class="field"><div class="field-label">終了番号</div><input type="number" id="lpTo" value="10" min="1"></div>
    </div>
    <div style="font-size:11px;color:var(--tx3);margin-top:4px"><i class="ti ti-info-circle" style="font-size:12px"></i> A4横向き・4枚/ページ（切り取り線付き）で印刷されます</div>
  `,'プレビューを開く',()=>{
    const code=document.getElementById('lpCode').value;
    const from=parseInt(document.getElementById('lpFrom').value)||1;
    const to=parseInt(document.getElementById('lpTo').value)||1;
    const digits=3;
    if(to<from){toast('終了番号は開始番号以上にしてください');return;}
    if(to-from>199){toast('一度に印刷できるのは200件までです');return;}
    closeModal();
    openLabelPreview(code,from,to,digits);
  });
}

function openLabelPreview(code,from,to,digits){
  const ids=[];
  for(let n=from;n<=to;n++) ids.push(code+String(n).padStart(digits,'0'));
  const catLabel=CAT_INITIALS.find(c=>c.code===code)?.label.replace(/\s*\(.\)$/,'')||'';

  const ov=document.createElement('div');
  ov.id='labelPreview';
  ov.style.cssText='position:fixed;inset:0;background:#fff;z-index:300;display:flex;flex-direction:column';
  ov.innerHTML=`
    <div class="hdr" style="flex-shrink:0">
      <button class="hdr-back" id="lpClose"><i class="ti ti-arrow-left"></i></button>
      <span class="hdr-title">ラベル印刷（${ids.length}枚）</span>
      <button class="hdr-icon" id="lpPdfBtn"><i class="ti ti-file-download"></i></button>
    </div>
    <div style="flex:1;overflow-y:auto;background:#e8e8e8;padding:16px" id="lpPages"></div>
    <div style="padding:12px;border-top:0.5px solid var(--br);background:var(--bg2);flex-shrink:0">
      <button class="btn-primary" id="lpGenBtn"><i class="ti ti-file-download"></i>PDFを作成してダウンロード</button>
      <div id="lpGenStatus" style="text-align:center;font-size:11px;color:var(--tx3);margin-top:6px"></div>
    </div>
  `;
  document.body.appendChild(ov);

  const PER_PAGE=4;
  const pages=[];
  for(let i=0;i<ids.length;i+=PER_PAGE) pages.push(ids.slice(i,i+PER_PAGE));

  document.getElementById('lpPages').innerHTML=pages.map(pageIds=>`
    <div class="label-page" style="width:297mm;height:210mm;background:#fff;margin:0 auto 16px;box-shadow:0 1px 6px rgba(0,0,0,.25);display:grid;grid-template-columns:repeat(2,1fr);grid-template-rows:repeat(2,1fr);position:relative">
      ${pageIds.map((id,i)=>`
        <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;border-right:${(i%2===0)?'1px dashed #aaa':'none'};border-bottom:${(i<2)?'1px dashed #aaa':'none'}">
          <span style="font-size:88px;font-family:'Noto Sans JP',sans-serif;color:#111;letter-spacing:.02em;line-height:1">${id}</span>
          <span style="font-size:28px;font-family:'Noto Sans JP',sans-serif;color:#444;letter-spacing:.05em">${catLabel}</span>
        </div>`).join('')}
      ${Array.from({length:PER_PAGE-pageIds.length}).map(()=>'<div></div>').join('')}
    </div>`).join('');

  document.getElementById('lpClose').onclick=()=>ov.remove();
  document.getElementById('lpPdfBtn').onclick=document.getElementById('lpGenBtn').onclick=()=>generateLabelPDF(pages,catLabel);
}

// Canvas経由でPDFを生成（日本語フォントもそのまま描画できる確実な方式）
async function generateLabelPDF(pages, catLabel){
  const statusEl=document.getElementById('lpGenStatus');
  const btn=document.getElementById('lpGenBtn');
  if(btn){btn.disabled=true;btn.innerHTML='<i class="ti ti-loader-2" style="animation:spin 1s linear infinite"></i> 作成中...';}

  // フォントの読み込みを保証（未ロードだと文字が豆腐化する）
  try{
    await document.fonts.load('bold 80px "Noto Sans JP"');
    await document.fonts.load('28px "Noto Sans JP"');
    await document.fonts.ready;
  }catch(e){}

  // mm→px換算（300dpi基準: 1mm=11.81px）
  const DPI_SCALE=11.81;
  const PAGE_W=297*DPI_SCALE, PAGE_H=210*DPI_SCALE;

  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ orientation:'landscape', unit:'mm', format:'a4' });

  for(let pIdx=0; pIdx<pages.length; pIdx++){
    if(statusEl) statusEl.textContent=`ページ ${pIdx+1}/${pages.length} を作成中...`;
    const pageIds=pages[pIdx];

    const canvas=document.createElement('canvas');
    canvas.width=PAGE_W; canvas.height=PAGE_H;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff'; ctx.fillRect(0,0,PAGE_W,PAGE_H);

    const colW=PAGE_W/2, rowH=PAGE_H/2;

    // 切り取り線（点線）
    ctx.strokeStyle='#aaa'; ctx.setLineDash([6,6]); ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(colW,0); ctx.lineTo(colW,PAGE_H); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0,rowH); ctx.lineTo(PAGE_W,rowH); ctx.stroke();

    // フォントサイズはmm単位で指定し、DPI_SCALEでpx変換（プレビューのpx指定とは無関係に直接計算）
    const idFontMM=24;     // ID文字の高さ(mm相当)
    const catFontMM=8;     // カテゴリー文字の高さ(mm相当)
    const idFontPx=idFontMM*DPI_SCALE;
    const catFontPx=catFontMM*DPI_SCALE;

    pageIds.forEach((id,i)=>{
      const col=i%2, row=Math.floor(i/2);
      const cx=colW*col+colW/2, cy=rowH*row+rowH/2;
      ctx.fillStyle='#111';
      ctx.font=`bold ${idFontPx}px "Noto Sans JP",sans-serif`;
      ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillText(id, cx, cy-idFontPx*0.5);
      ctx.fillStyle='#444';
      ctx.font=`${catFontPx}px "Noto Sans JP",sans-serif`;
      ctx.fillText(catLabel, cx, cy+idFontPx*0.55);
    });

    const imgData=canvas.toDataURL('image/jpeg',0.95);
    if(pIdx>0) pdf.addPage();
    pdf.addImage(imgData,'JPEG',0,0,297,210);
  }

  if(statusEl) statusEl.textContent='ダウンロードを準備しています...';
  pdf.save(`衣装IDラベル_${new Date().getTime()}.pdf`);

  if(btn){btn.disabled=false;btn.innerHTML='<i class="ti ti-file-download"></i>PDFを作成してダウンロード</button>'.replace('</button>','');btn.innerHTML='<i class="ti ti-file-download"></i>PDFを作成してダウンロード';}
  if(statusEl) statusEl.textContent='PDFをダウンロードしました。PDFビューアから印刷してください。';
  toast('PDFを作成しました');
}

// ============================================================
//  写真ライトボックス（拡大表示）
// ============================================================
function openLightbox(photos, startIdx=0){
  let idx=startIdx;
  const ov=document.createElement('div');
  ov.id='lightbox';
  ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.92);z-index:200;display:flex;flex-direction:column;align-items:center;justify-content:center;touch-action:none';

  const render=()=>{
    const p=photos[idx];
    ov.innerHTML=`
      <div style="position:absolute;top:0;left:0;right:0;height:52px;display:flex;align-items:center;justify-content:space-between;padding:0 14px;z-index:1">
        <span style="color:rgba(255,255,255,.7);font-size:13px">${idx+1} / ${photos.length}</span>
        <button id="lbClose" style="background:rgba(255,255,255,.15);border:none;color:#fff;width:34px;height:34px;border-radius:50%;font-size:20px;cursor:pointer;display:flex;align-items:center;justify-content:center"><i class="ti ti-x"></i></button>
      </div>
      <img src="${esc(p.URL||p)}" style="max-width:100%;max-height:calc(100dvh - 120px);object-fit:contain;border-radius:4px;user-select:none" draggable="false" id="lbImg">
      <div style="display:flex;gap:10px;margin-top:12px;align-items:center">
        <button id="lbPrev" style="background:rgba(255,255,255,.15);border:none;color:#fff;width:38px;height:38px;border-radius:50%;font-size:20px;cursor:pointer;display:flex;align-items:center;justify-content:center;${idx===0?'opacity:.3':''}" ${idx===0?'disabled':''}><i class="ti ti-chevron-left"></i></button>
        <div style="display:flex;gap:6px">
          ${photos.map((_,i)=>`<div style="width:7px;height:7px;border-radius:50%;background:${i===idx?'#fff':'rgba(255,255,255,.4)'}"></div>`).join('')}
        </div>
        <button id="lbNext" style="background:rgba(255,255,255,.15);border:none;color:#fff;width:38px;height:38px;border-radius:50%;font-size:20px;cursor:pointer;display:flex;align-items:center;justify-content:center;${idx===photos.length-1?'opacity:.3':''}" ${idx===photos.length-1?'disabled':''}><i class="ti ti-chevron-right"></i></button>
      </div>
      ${p.種別?`<div style="color:rgba(255,255,255,.5);font-size:11px;margin-top:6px">${esc(p.種別)}${p.アングル名?' · '+esc(p.アングル名):''}</div>`:''}
    `;
    document.getElementById('lbClose').onclick=()=>ov.remove();
    const prev=document.getElementById('lbPrev');
    const next=document.getElementById('lbNext');
    if(prev) prev.onclick=()=>{if(idx>0){idx--;render();}};
    if(next) next.onclick=()=>{if(idx<photos.length-1){idx++;render();}};
  };

  // スワイプ＋ピンチズーム対応
  let tx=0,ty=0,pinching=false,startDist=0,curScale=1;

  function getDist(t){return Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);}

  ov.addEventListener('touchstart',e=>{
    if(e.touches.length===2){
      pinching=true;startDist=getDist(e.touches);
    }else if(e.touches.length===1){
      tx=e.touches[0].clientX;ty=e.touches[0].clientY;
    }
  },{passive:true});

  ov.addEventListener('touchmove',e=>{
    if(pinching&&e.touches.length===2){
      const d=getDist(e.touches);
      const scale=Math.max(0.5,Math.min(4,curScale*(d/startDist)));
      const img=document.getElementById('lbImg');
      if(img)img.style.transform=`scale(${scale})`;
    }
  },{passive:true});

  ov.addEventListener('touchend',e=>{
    if(pinching){
      if(e.touches.length<2){
        pinching=false;
        const img=document.getElementById('lbImg');
        if(img){
          const m=img.style.transform.match(/scale\(([\d.]+)\)/);
          curScale=m?parseFloat(m[1]):1;
          // 1未満なら戻す
          if(curScale<1){curScale=1;img.style.transform='scale(1)';}
        }
      }
      return;
    }
    if(curScale>1.1)return; // ズーム中はスワイプ無効
    const dx=e.changedTouches[0].clientX-tx;
    const dy=e.changedTouches[0].clientY-ty;
    if(Math.abs(dx)>Math.abs(dy)&&Math.abs(dx)>40){
      if(dx<0&&idx<photos.length-1){idx++;curScale=1;render();}
      else if(dx>0&&idx>0){idx--;curScale=1;render();}
    }
    if(Math.abs(dy)>80&&Math.abs(dy)>Math.abs(dx)&&curScale<=1.1)ov.remove();
  },{passive:true});

  // ダブルタップでズームトグル
  let lastTap=0;
  ov.addEventListener('click',e=>{
    const now=Date.now();
    if(now-lastTap<300){
      const img=document.getElementById('lbImg');
      if(img){
        if(curScale>1.1){curScale=1;img.style.transform='scale(1)';}
        else{curScale=2.5;img.style.transform='scale(2.5)';}
      }
      e.stopPropagation();
    }
    lastTap=now;
  });

  // 背景タップで閉じる（ズーム中は無効）
  ov.addEventListener('click',e=>{if(e.target===ov&&curScale<=1.1)ov.remove();});

  // キーボード
  const keyHandler=e=>{
    if(e.key==='ArrowLeft'&&idx>0){idx--;render();}
    else if(e.key==='ArrowRight'&&idx<photos.length-1){idx++;render();}
    else if(e.key==='Escape')ov.remove();
  };
  document.addEventListener('keydown',keyHandler);
  ov.addEventListener('remove',()=>document.removeEventListener('keydown',keyHandler));

  document.body.appendChild(ov);
  render();
}
// ============================================================
//  モーダル共通
// ============================================================
function modalsHTML(){return '<div id="modalRoot"></div>';}
function openModal(title,bodyHTML,okLabel,onOk,afterRender){
  const ov=document.createElement('div');ov.className='modal-overlay';ov.id='activeModal';
  ov.innerHTML=`<div class="modal"><div class="modal-hdr"><span class="modal-title">${title}</span><button class="modal-close" id="mClose"><i class="ti ti-x"></i></button></div><div class="modal-body">${bodyHTML}</div><div class="modal-footer"><button class="btn-cancel" id="mCancel">キャンセル</button><button class="btn-ok" id="mOk"><i class="ti ti-check"></i>${okLabel}</button></div></div>`;
  App.appendChild(ov);
  document.getElementById('mClose').onclick=closeModal;
  document.getElementById('mCancel').onclick=closeModal;
  document.getElementById('mOk').onclick=onOk;
  if(afterRender) afterRender(ov); // モーダル要素を引数で渡す
}
function closeModal(){const m=document.getElementById('activeModal');if(m)m.remove();}
function showConfirm(msg,onYes){
  const ov=document.createElement('div');ov.className='modal-overlay';ov.id='confirmModal';
  ov.innerHTML=`<div class="modal" style="border-radius:14px;max-width:300px;margin:auto"><div class="modal-body" style="padding:20px 18px;text-align:center;white-space:pre-line;font-size:14px">${esc(msg)}</div><div class="modal-footer" style="border-top:none;padding-top:0"><button class="btn-cancel" style="flex:1" id="cNo">キャンセル</button><button class="btn-ok" style="background:var(--rd)" id="cYes">OK</button></div></div>`;
  App.appendChild(ov);
  const closeConfirm=()=>{const m=document.getElementById('confirmModal');if(m)m.remove();};
  document.getElementById('cNo').onclick=closeConfirm;
  document.getElementById('cYes').onclick=()=>{closeConfirm();onYes();};
}

function setBtn(btn,html,disabled,bg=''){btn.disabled=disabled;btn.innerHTML=html;btn.style.background=bg;}
function selHTML(id,opts,val){return `<select id="${id}">${opts.map(o=>`<option ${o===val?'selected':''}>${o}</option>`).join('')}</select>`;}

// リスト表示用CSS追加
const listStyle=document.createElement('style');
listStyle.textContent=`
.costume-list-item{display:flex;align-items:center;gap:10px;padding:8px 12px;border-bottom:0.5px solid var(--br);cursor:pointer;background:var(--bg2)}
.costume-list-item:active{background:var(--bg3)}
.cli-img{width:72px;height:72px;border-radius:8px;background:var(--bg3);display:flex;align-items:center;justify-content:center;overflow:hidden;position:relative;flex-shrink:0}
.cli-info{flex:1;min-width:0}
`;
document.head.appendChild(listStyle);

async function refreshAll(){
  try{
    const d=await AllAPI.get();
    applyData(d);
    saveCache(d);
  }catch(e){console.error(e);}
}

// ============================================================
//  起動
// ============================================================
(async()=>{
  render();
  await loadAll();
})();

// ============================================================
//  使用予定タブ
// ============================================================
const CURRENT_YEAR = new Date().getFullYear();

function renderSchedules(body){
  if(!S.loaded){body.innerHTML='<div class="loading"><i class="ti ti-loader-2"></i>読み込み中...</div>';return;}
  const year = S.scheduleYear || CURRENT_YEAR;

  // 年度フィルター（現在年度±2年）
  const years = [year-1, year, year+1];
  const yearPills = years.map(y=>`<button class="filter-pill ${y===year?'on':''}" data-sy="${y}">${y}年度</button>`).join('');

  // 園フィルター（複数選択可・未選択なら全園表示）
  const selGardens = S.scheduleGardens||[];
  const gardenPills = GARDENS.map(g=>`<button class="filter-pill ${selGardens.includes(g)?'on':''}" data-sg="${g}">${g}</button>`).join('');

  const conflictOnlyOn = S.scheduleConflictOnly||false;

  body.innerHTML=`
    <div class="filter-bar">${yearPills}</div>
    <div class="filter-bar">${gardenPills}</div>
    <div class="filter-bar">
      <button class="filter-pill ${conflictOnlyOn?'on':''}" id="btnConflictOnly" style="${conflictOnlyOn?'background:var(--rd);border-color:var(--rd);color:#fff':''}">
        <i class="ti ti-alert-triangle" style="font-size:11px"></i> 競合のみ表示
      </button>
    </div>
    <div id="schWrap" style="flex:1;overflow-y:auto;padding:8px 12px"></div>`;

  body.querySelectorAll('[data-sy]').forEach(b=>b.onclick=()=>{S.scheduleYear=parseInt(b.dataset.sy);renderSchedules(body);});
  body.querySelectorAll('[data-sg]').forEach(b=>b.onclick=()=>{
    const g=b.dataset.sg, sel=S.scheduleGardens||[];
    S.scheduleGardens = sel.includes(g) ? sel.filter(x=>x!==g) : [...sel,g];
    renderSchedules(body);
  });
  document.getElementById('btnConflictOnly').onclick=()=>{S.scheduleConflictOnly=!S.scheduleConflictOnly;renderSchedules(body);};

  renderScheduleTable(year);
}

function renderScheduleTable(year){
  const wrap=document.getElementById('schWrap');
  if(!wrap)return;

  const fGardens = S.scheduleGardens||[];
  const decls = S.declarations.filter(d=>String(d.年度)===String(year));
  const order = S.gardenOrder||GARDENS;

  // 表明がある衣装を抽出
  const costumeIds = [...new Set(decls.map(d=>d.衣装id))];
  let costumes = S.costumes.filter(c=>costumeIds.includes(c.id));
  if(fGardens.length) costumes=costumes.filter(c=>decls.some(d=>d.衣装id===c.id&&fGardens.includes(d.園)));

  // 競合フィルターは後で conflicts確定後に適用するためフラグだけ保持
  const conflictOnly = S.scheduleConflictOnly||false;

  // ① 発表会日が重なる衣装競合チェック
  //    （同じ衣装を複数園が表明 かつ 発表会日が同じ日）
  const happiouConflicts=new Set();
  costumeIds.forEach(cid=>{
    const cDecls=decls.filter(d=>d.衣装id===cid);
    const gardens=[...new Set(cDecls.map(d=>d.園))];
    if(gardens.length<2)return;
    const dates=gardens.map(g=>toDateInput(S.happiouDates[g]||'')).filter(Boolean);
    const uniqueDates=new Set(dates);
    // 発表会日が設定済みで同じ日が存在すれば競合
    if(dates.length>=2&&uniqueDates.size<dates.length) happiouConflicts.add(cid);
  });

  // ② リハーサル日が重なる衣装競合チェック
  //    （同じ衣装を複数園が表明 かつ リハーサル日が1日でも重なる）
  const rehearsalConflicts=new Set();
  costumeIds.forEach(cid=>{
    const cDecls=decls.filter(d=>d.衣装id===cid);
    const gardens=[...new Set(cDecls.map(d=>d.園))];
    if(gardens.length<2)return;
    const dateSets=gardens.map(g=>new Set(S.rehearsalDates[g]||[]));
    for(let i=0;i<dateSets.length;i++){
      for(let j=i+1;j<dateSets.length;j++){
        for(const d of dateSets[i]){
          if(dateSets[j].has(d)){rehearsalConflicts.add(cid);break;}
        }
        if(rehearsalConflicts.has(cid))break;
      }
      if(rehearsalConflicts.has(cid))break;
    }
  });

  // 旧conflictsはフィルター用に維持（複数園表明＝全体の競合判定）
  const conflicts=new Set([...happiouConflicts,...rehearsalConflicts]);

  // 競合フィルター適用
  if(conflictOnly) costumes=costumes.filter(c=>conflicts.has(c.id));

  // 競合バナー（発表会日重複・リハーサル日重複のみアラート）
  // 複数園が表明している衣装すべてをアラート対象に（発表会・リハ重複はラベルで区別）
  const multiDeclareCids=costumeIds.filter(cid=>[...new Set(decls.filter(d=>d.衣装id===cid).map(d=>d.園))].length>1);
  const allConflictIds=[...new Set([...multiDeclareCids,...happiouConflicts,...rehearsalConflicts])];
  const hasAnyConflict=multiDeclareCids.length>0||happiouConflicts.size>0||rehearsalConflicts.size>0;
  const conflictHTML = hasAnyConflict ? `
    <div style="background:#FCEBEB;border:0.5px solid #F09595;border-radius:var(--r);padding:10px 12px;margin-bottom:10px;display:flex;gap:8px;align-items:flex-start">
      <i class="ti ti-alert-triangle" style="color:#A32D2D;font-size:16px;flex-shrink:0;margin-top:1px"></i>
      <div style="font-size:12px;color:#A32D2D;line-height:1.6">
        ${allConflictIds.map(cid=>{
          const c=S.costumes.find(x=>x.id===cid);
          const cDecls=decls.filter(d=>d.衣装id===cid);
          const sortedDecls=[...cDecls].sort((a,b)=>{const da=toDateInput(S.happiouDates[a.園]||'');const db=toDateInput(S.happiouDates[b.園]||'');if(!da&&!db)return 0;if(!da)return 1;if(!db)return -1;return da.localeCompare(db);});
          const isHap=happiouConflicts.has(cid);
          const isReh=rehearsalConflicts.has(cid);
          const labels=[];
          labels.push('衣装が競合');
          if(isHap) labels.push('発表会日が重複');
          if(isReh) labels.push('リハーサル日が重複');
          return `<strong>${c?.衣装ID||''} ${c?.衣装名||''}</strong>（${labels.join('・')}）：${sortedDecls.map(d=>d.園).join('・')}`;
        }).join('<br>')}
      </div>
    </div>`:'' ;

  if(costumes.length===0){
    wrap.innerHTML=conflictHTML+'<div class="empty"><i class="ti ti-calendar-event" style="font-size:36px;color:var(--br2)"></i><p>使用表明がありません</p><p style="font-size:11px;color:var(--tx3)">衣装詳細から「使用表明」を登録できます</p></div>';
    return;
  }

  // 表形式でレンダリング（添付画像スタイル：衣装行×園列）
  const showGardens = gardensByHappiouDate(order).filter(g=>!fGardens.length||fGardens.includes(g));

  wrap.innerHTML=conflictHTML+`
    <div style="overflow-x:auto">
      <table style="width:100%;border-collapse:separate;border-spacing:0;min-width:320px;table-layout:fixed;border:0.5px solid var(--br);border-radius:4px;overflow:hidden">
        <thead>
          <tr>
            <th style="text-align:left;padding:3px 8px;font-size:10px;color:var(--tx3);font-weight:600;border-top:0.5px solid var(--br);border-bottom:0.5px solid var(--br);border-right:0.5px solid var(--br);width:45%;vertical-align:middle;background:var(--bg3);text-align:right">保育園</th>
            ${showGardens.map(g=>`
              <th style="text-align:center;padding:4px 1px 3px;color:var(--tx);font-weight:700;border-top:0.5px solid var(--br);border-left:0.5px solid var(--br);border-bottom:0.5px solid var(--br);overflow:hidden;width:${Math.floor(55/showGardens.length)}%;background:var(--bg3)">
                <span style="display:block;font-size:11px;white-space:nowrap;transform-origin:center;transform:scale(${g.length>=4?'0.75':'1'});font-weight:700">${g}</span>
              </th>`).join('')}
          </tr>
          <tr>
            <th style="text-align:left;padding:3px 8px;font-size:10px;color:var(--tx3);font-weight:600;border-top:0.5px solid var(--br);border-bottom:0.5px solid var(--br);border-right:0.5px solid var(--br);width:45%;vertical-align:middle;background:var(--bg3);text-align:right">発表会</th>
            ${showGardens.map(g=>`
              <th style="text-align:center;padding:2px 4px;font-size:10px;color:var(--gr);font-weight:700;border-top:0.5px solid var(--br);border-left:0.5px solid var(--br);border-bottom:0.5px solid var(--br);background:var(--bg2)">
                ${S.happiouDates[g]?formatDate(S.happiouDates[g]):'—'}
              </th>`).join('')}
          </tr>
          <tr>
            <th style="text-align:left;padding:3px 8px;font-size:10px;color:var(--tx3);font-weight:600;border-top:0.5px solid var(--br);border-bottom:2px solid var(--br2);border-right:0.5px solid var(--br);width:45%;vertical-align:middle;background:var(--bg3);text-align:right">リハーサル</th>
            ${showGardens.map(g=>`
              <th style="text-align:center;padding:2px 4px;font-size:9px;color:var(--tx2);border-top:0.5px solid var(--br);border-left:0.5px solid var(--br);border-bottom:2px solid var(--br2);background:var(--bg2)">
                ${formatDateRanges(S.rehearsalDates[g]||[])||'<span style="color:var(--br2)">—</span>'}
              </th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${costumes.map(c=>{
            const cDecls=decls.filter(d=>d.衣装id===c.id);
            const isConflict=conflicts.has(c.id);
            return `
              <tr style="${isConflict?'background:#FFF8F8':''}">
                <td style="padding:8px 8px;vertical-align:middle;border-top:1px solid #fff;border-bottom:1px solid #fff;border-right:0.5px solid var(--br)">
                  <div style="display:flex;align-items:center;gap:7px;cursor:pointer" data-open-costume="${c.id}">
                    <div style="width:36px;height:36px;border-radius:6px;overflow:hidden;background:var(--bg3);flex-shrink:0;display:flex;align-items:center;justify-content:center">
                      ${c.メイン写真URL?`<img src="${esc(c.メイン写真URL)}" style="width:100%;height:100%;object-fit:cover">`:`<i class="ti ti-hanger" style="color:var(--br2);font-size:16px"></i>`}
                    </div>
                    <div style="min-width:0">
                      <div style="font-size:9px;color:var(--tx3)">${esc(c.衣装ID)}</div>
                      <div style="font-size:12px;font-weight:700;color:var(--tx);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100px">${esc(c.衣装名)}</div>
                      ${isConflict?`<span style="font-size:9px;color:#A32D2D"><i class="ti ti-alert-triangle" style="font-size:9px"></i> 競合</span>`:''}
                    </div>
                  </div>
                  <div style="margin-top:5px;display:flex;align-items:center;gap:4px">
                    <i class="ti ti-map-pin" style="font-size:10px;color:var(--tx3);flex-shrink:0"></i>
                    <select data-dest-cid="${c.id}" style="flex:1;height:26px;border:0.5px solid var(--br2);border-radius:4px;padding:0 4px;font-size:10px;font-family:inherit;background:var(--bg2);color:var(--tx);outline:none;max-width:120px">
                      <option value="">未設定</option>
                      ${['西新','原','たの津','ちくし野','原倉庫','たの津倉庫'].map(l=>`<option value="${l}" ${c.移動先===l?'selected':''}>${l}</option>`).join('')}
                    </select>
                  </div>
                  <button data-link-decl="${c.id}" style="margin-top:4px;font-size:10px;color:var(--gr);background:var(--gr-l);border:0.5px solid var(--gr-b);border-radius:4px;padding:2px 8px;cursor:pointer;font-family:inherit;display:block">
                    <i class="ti ti-link" style="font-size:10px"></i> 演目に紐づける
                  </button>
                </td>
                ${showGardens.map(g=>{
                  const d=cDecls.find(x=>x.園===g);
                  const gc={'西新':'nishi','原':'hara','たの津':'tano','ちくし野':'chiku'}[g]||'nishi';
                  return `<td style="text-align:center;padding:6px 4px;vertical-align:middle;border-top:1px solid #fff;border-bottom:1px solid #fff;border-left:1px solid #fff">
                    ${d?`
                      <div style="display:flex;flex-direction:column;align-items:center;gap:2px">
                        <span class="badge badge-${gc}" style="font-size:10px;padding:3px 8px">${g}</span>
                        ${d.担当者?`<span style="font-size:9px;color:var(--tx2);font-weight:500">${d.担当者}</span>`:''}
                        ${d.備考?`<span style="font-size:9px;color:var(--rd);font-weight:500">${d.備考}</span>`:''}

                        <div style="display:flex;gap:6px;align-items:center">
                          <button data-edit-decl="${d.id}" data-edit-decl-g="${g}" data-edit-decl-name="${esc(d.担当者||'')}" style="font-size:9px;color:var(--gr);background:none;border:none;cursor:pointer;padding:0;text-decoration:underline">編集</button>
                          <button data-del-decl="${d.id}" style="font-size:9px;color:var(--tx3);background:none;border:none;cursor:pointer;padding:0;text-decoration:underline">取消</button>
                        </div>
                      </div>
                    `:`<span style="color:var(--br2);font-size:16px">—</span>`}
                  </td>`;
                }).join('')}
              </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;

  // 移動先プルダウン変更
  wrap.querySelectorAll('[data-dest-cid]').forEach(sel=>{
    sel.onchange=async()=>{
      const cid=sel.dataset.destCid;
      const newDest=sel.value;
      sel.disabled=true;
      try{
        await CostumeAPI.update({id:cid,移動先:newDest});
        localUpdateCostume(cid,{移動先:newDest});
        const sc=S.costumes.find(x=>x.id===cid);
        if(sc)sc.移動先=newDest;
        saveCache({costumes:S.costumes,photos:S.photos,repertoires:S.repertoires,usages:S.usages,settings:S.settings,declarations:S.declarations,happiouDates:S.happiouDates,rehearsalDates:S.rehearsalDates,staffMap:S.staffMap});
        toast('移動先を更新しました');
      }catch(e){toast('更新失敗: '+e.message);}finally{sel.disabled=false;}
    };
  });

  // 衣装詳細に飛ぶ
  wrap.querySelectorAll('[data-open-costume]').forEach(el=>{
    el.onclick=()=>openCostumeDetail(el.dataset.openCostume);
  });

  // 担当者名編集
  wrap.querySelectorAll('[data-edit-decl]').forEach(btn=>{
    btn.onclick=async(e)=>{
      e.stopPropagation();
      const declId=btn.dataset.editDecl;
      const g=btn.dataset.editDeclG;
      const currentName=btn.dataset.editDeclName;
      // その園のマスタ職員名を取得
      const staffMasterRaw=(S.staffMap[g]||[]);
      const staffMaster=staffMasterRaw.map(item=>typeof item==='string'?item:(item.職員名||'')).filter(Boolean);
      // 編集ダイアログ
      const ov=document.createElement('div');
      ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:60;display:flex;align-items:center;justify-content:center;padding:20px';
      ov.innerHTML=`
        <div style="background:var(--bg2);border-radius:14px;padding:20px;width:100%;max-width:320px;box-shadow:0 4px 20px rgba(0,0,0,.2)">
          <div style="font-size:15px;font-weight:700;margin-bottom:6px"><i class="ti ti-user" style="font-size:14px;color:var(--gr)"></i> 使用表明者を変更</div>
          <div style="font-size:11px;color:var(--tx3);margin-bottom:12px">${g}園の担当者名</div>
          ${staffMaster.length?`
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px" id="editNameChips">
            ${staffMaster.map(n=>`<button class="edit-name-chip" data-n="${n}" style="height:30px;padding:0 12px;border-radius:15px;border:0.5px solid ${n===currentName?'var(--gr)':'var(--gr-b)'};background:${n===currentName?'var(--gr)':'var(--gr-l)'};color:${n===currentName?'#fff':'var(--gr2)'};font-size:12px;font-weight:600;cursor:pointer;font-family:inherit">${n}</button>`).join('')}
          </div>`:''}
          <input id="editNameInput" value="${currentName}" placeholder="または直接入力…" style="width:100%;height:40px;border:0.5px solid var(--br2);border-radius:var(--r-sm);padding:0 10px;font-size:14px;font-family:inherit;background:var(--bg);color:var(--tx);outline:none;margin-bottom:12px">
          <div style="display:flex;gap:8px">
            <button id="editNameCancel" style="flex:1;height:38px;border-radius:var(--r-sm);border:0.5px solid var(--br2);background:var(--bg);color:var(--tx2);font-size:13px;cursor:pointer;font-family:inherit">キャンセル</button>
            <button id="editNameOk" style="flex:2;height:38px;border-radius:var(--r-sm);border:none;background:var(--gr);color:#fff;font-size:13px;font-weight:700;cursor:pointer;font-family:inherit">保存する</button>
          </div>
        </div>`;
      document.body.appendChild(ov);
      ov.querySelectorAll('.edit-name-chip').forEach(chip=>{
        chip.onclick=()=>{
          ov.querySelectorAll('.edit-name-chip').forEach(c=>{c.style.background='var(--gr-l)';c.style.color='var(--gr2)';c.style.borderColor='var(--gr-b)';});
          chip.style.background='var(--gr)';chip.style.color='#fff';chip.style.borderColor='var(--gr)';
          document.getElementById('editNameInput').value=chip.dataset.n;
        };
      });
      document.getElementById('editNameCancel').onclick=()=>ov.remove();
      document.getElementById('editNameOk').onclick=async()=>{
        const newName=document.getElementById('editNameInput').value.trim();
        if(!newName){toast('名前を入力してください');return;}
        const editOkBtn=document.getElementById('editNameOk');
        editOkBtn.disabled=true;editOkBtn.textContent='処理中...';
        try{
          await api('updateDeclaration',{id:declId,担当者:newName});
          const decl=S.declarations.find(d=>d.id===declId);
          if(decl) decl.担当者=newName;
          saveCache({costumes:S.costumes,photos:S.photos,repertoires:S.repertoires,usages:S.usages,settings:S.settings,declarations:S.declarations,happiouDates:S.happiouDates,rehearsalDates:S.rehearsalDates,staffMap:S.staffMap});
          // マスタに未登録の名前なら自動追加
          const currentNames=(S.staffMap[g]||[]).map(item=>typeof item==='string'?item:(item.職員名||''));
          if(!currentNames.includes(newName)){
            try{
              const res=await api('addStaff',{園:g,職員名:newName});
              if(!S.staffMap[g])S.staffMap[g]=[];
              S.staffMap[g].push({id:res.id,職員名:newName});
            }catch(e3){console.warn('マスタ自動追加失敗:',e3);}
          }
          ov.remove();
          renderScheduleTable(year);
          toast('担当者名を変更しました');
        }catch(e2){editOkBtn.disabled=false;editOkBtn.textContent='保存する';toast('変更失敗: '+e2.message);}
      };
      document.getElementById('editNameInput').onkeydown=e=>{if(e.key==='Enter')document.getElementById('editNameOk').click();};
    };
  });

  // 表明取消
  wrap.querySelectorAll('[data-del-decl]').forEach(btn=>{
    btn.onclick=async(e)=>{
      e.stopPropagation();
      if(!window.confirm('この表明を取り消しますか？'))return;
      try{
        await api('deleteDeclaration',{id:btn.dataset.delDecl});
        S.declarations=S.declarations.filter(d=>d.id!==btn.dataset.delDecl);
        saveCache({costumes:S.costumes,photos:S.photos,repertoires:S.repertoires,usages:S.usages,settings:S.settings,declarations:S.declarations,happiouDates:S.happiouDates,rehearsalDates:S.rehearsalDates,staffMap:S.staffMap});
        renderScheduleTable(year);
        toast('表明を取り消しました');
      }catch(e2){toast('取消失敗: '+e2.message);}
    };
  });

  // 演目に紐づける
  wrap.querySelectorAll('[data-link-decl]').forEach(btn=>{
    btn.onclick=(e)=>{
      e.stopPropagation();
      const cid=btn.dataset.linkDecl;
      S.curCostume=S.costumes.find(c=>c.id===cid)||{id:cid};
      pushPage('costume-detail');
      // 詳細表示後に演目紐づけモーダルを自動で開く
      setTimeout(()=>openRepLinkFromSchedule(cid),300);
    };
  });
}

function toDateInput(str){
  if(!str)return '';
  // ISO形式（2026-11-27T15:00:00.000Z）をyyyy-MM-ddに変換
  const m=str.match(/^(\d{4}-\d{2}-\d{2})/);
  if(m)return m[1];
  const d=new Date(str);
  if(!isNaN(d.getTime())){
    return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  }
  return '';
}

function formatDate(str){
  if(!str)return '';
  const d=new Date(str);
  if(isNaN(d.getTime())){
    // YYYY-MM-DD形式の場合
    const m=str.match(/(\d{4})-(\d{2})-(\d{2})/);
    if(m)return `${m[2]}/${m[3]}`;
    return str;
  }
  return `${d.getMonth()+1}/${d.getDate()}`;
}

// 連続する日付をまとめて「8/25〜8/30」形式で返す
function formatDateRanges(dates){
  if(!dates||!dates.length)return '';
  const sorted=[...dates].sort();
  const ranges=[];
  let start=sorted[0],prev=sorted[0];
  for(let i=1;i<sorted.length;i++){
    const cur=sorted[i];
    const diff=(new Date(cur)-new Date(prev))/(1000*60*60*24);
    if(diff===1){prev=cur;}
    else{ranges.push(start===prev?formatDate(start):formatDate(start)+'〜'+formatDate(prev));start=cur;prev=cur;}
  }
  ranges.push(start===prev?formatDate(start):formatDate(start)+'〜'+formatDate(prev));
  return ranges.join('<br>');
}

function openRepLinkFromSchedule(costumeId){
  // 演目紐づけモーダルを開く（衣装詳細ページのaddUsage相当）
  const c=S.costumes.find(x=>x.id===costumeId);
  if(!c)return;
  const year=S.scheduleYear||CURRENT_YEAR;
  const reps=S.repertoires.filter(r=>String(r.年度)===String(year));
  if(reps.length===0){
    toast(`${year}年度の演目がまだ登録されていません`);
    return;
  }
  openModal(`演目に紐づける（${c.衣装ID} ${c.衣装名}）`,`
    <div style="font-size:12px;color:var(--tx2);margin-bottom:10px">${year}年度の演目を選択してください</div>
    <div style="display:flex;flex-direction:column;gap:6px">
      ${reps.map(r=>`
        <div style="padding:10px;background:var(--bg2);border:0.5px solid var(--br);border-radius:var(--r);cursor:pointer" data-rep-link="${r.id}">
          <div style="font-size:13px;font-weight:700;color:var(--tx)">${esc(r.演目名)}</div>
          <div style="font-size:11px;color:var(--tx2);margin-top:2px">${gBadge(r.園)} ${esc(r.クラス||'')}</div>
        </div>`).join('')}
    </div>
  `,'キャンセル',closeModal,(ov)=>{
    ov.querySelectorAll('[data-rep-link]').forEach(el=>{
      el.onclick=async()=>{
        const repId=el.dataset.repLink;
        try{
          const res=await api('addUsage',{演目id:repId,衣装id:costumeId,役柄:'',メモ:''});
          const newUsage={id:res.id,演目id:repId,衣装id:costumeId,役柄:'',メモ:''};
          S.usages.push(newUsage);
          saveCache({costumes:S.costumes,photos:S.photos,repertoires:S.repertoires,usages:S.usages,settings:S.settings,declarations:S.declarations,happiouDates:S.happiouDates,rehearsalDates:S.rehearsalDates,staffMap:S.staffMap});
          toast('演目に紐づけました！');
          closeModal();
        }catch(e2){toast('紐づけ失敗: '+e2.message);}
      };
    });
  });
}


// ============================================================
//  使用表明モーダル（衣装詳細から呼ぶ）
// ============================================================
function openDeclarationModal(costumeId){
  const c=S.costumes.find(x=>x.id===costumeId);
  if(!c)return;
  const year=S.scheduleYear||CURRENT_YEAR;
  const existing=S.declarations.filter(d=>d.衣装id===costumeId&&String(d.年度)===String(year));

  openModal(`使用表明（${year}年度）`,`
    <div style="font-size:13px;font-weight:700;color:var(--tx);margin-bottom:10px">${esc(c.衣装ID)} ${esc(c.衣装名)}</div>
    <div style="font-size:12px;color:var(--tx2);margin-bottom:8px">どの園が使用しますか？（複数選択可）</div>
    <div style="display:flex;flex-direction:column;gap:6px">
      ${GARDENS.map(g=>{
        const d=existing.find(x=>x.園===g);
        const dateStr=S.happiouDates[g]?`（${formatDate(S.happiouDates[g])}）`:'';
        return `
          <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;background:${d?'var(--gr-l)':'var(--bg2)'};border:0.5px solid ${d?'var(--gr-b)':'var(--br)'};border-radius:var(--r)">
            <div>
              <span style="font-size:13px;font-weight:700;color:var(--tx)">${g}</span>
              <span style="font-size:11px;color:var(--tx3)">${dateStr}</span>
              ${d?`<span style="font-size:10px;color:var(--gr);margin-left:6px"><i class="ti ti-check" style="font-size:10px"></i> 表明済${d.担当者?' ('+d.担当者+')':''}</span>`:''}
            </div>
            ${d
              ?`<button data-cancel-decl="${d.id}" style="font-size:11px;color:var(--rd);background:var(--rd-l);border:0.5px solid var(--rd-b);border-radius:var(--r-sm);padding:3px 10px;cursor:pointer;font-family:inherit">取消</button>`
              :`<button data-add-decl="${g}" style="font-size:11px;color:#fff;background:var(--gr);border:none;border-radius:var(--r-sm);padding:4px 12px;cursor:pointer;font-family:inherit">表明する</button>`
            }
          </div>`;
      }).join('')}
    </div>
  `,'閉じる',closeModal,(ov)=>{
    // 表明追加
    ov.querySelectorAll('[data-add-decl]').forEach(btn=>{
      btn.onclick=async()=>{
        const g=btn.dataset.addDecl;
        // 名前が未登録なら入力を促す、登録済みならそのまま表明
        const doDecl=async(myName,bikou='')=>{
          btn.disabled=true;btn.textContent='登録中...';
          try{
            const res=await api('addDeclaration',{年度:year,衣装id:costumeId,園:g,担当者:myName,備考:bikou});
            const newDecl={id:res.id,年度:year,衣装id:costumeId,園:g,担当者:myName,備考:bikou,取消フラグ:''};
            S.declarations=S.declarations.filter(d=>!(d.衣装id===costumeId&&d.園===g&&String(d.年度)===String(year)));
            S.declarations.push(newDecl);
            saveCache({costumes:S.costumes,photos:S.photos,repertoires:S.repertoires,usages:S.usages,settings:S.settings,declarations:S.declarations,happiouDates:S.happiouDates,rehearsalDates:S.rehearsalDates,staffMap:S.staffMap});
            toast(`${g}の使用表明を登録しました`);
            closeModal();
            renderCostumeDetail(document.getElementById('pageBody'));
          }catch(e2){btn.disabled=false;btn.textContent='表明する';toast('登録失敗: '+e2.message);}
        };
        // 毎回名前入力ダイアログを表示（同じ端末で複数人が使う場合を考慮）
        // その園のマスタ職員名をS.staffMapから取得（全端末共有・オブジェクト配列）
        const staffMasterRaw=(S.staffMap[g]||[]);
        const staffMaster=staffMasterRaw.map(item=>typeof item==='string'?item:item.職員名).filter(Boolean);
        const pastNames=staffMaster;
        const nameWrap=document.createElement('div');
        nameWrap.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:60;display:flex;align-items:center;justify-content:center;padding:20px';
        nameWrap.innerHTML=`
          <div style="background:var(--bg2);border-radius:14px;padding:20px;width:100%;max-width:320px;box-shadow:0 4px 20px rgba(0,0,0,.2)">
            <div style="font-size:15px;font-weight:700;margin-bottom:6px"><i class="ti ti-user" style="font-size:14px;color:var(--gr)"></i> お名前を入力してください</div>
            <div style="font-size:11px;color:var(--tx3);margin-bottom:12px">${g}園・${c.衣装名||''}の使用表明者</div>
            ${pastNames.length?`
            <div style="margin-bottom:8px">
              <div style="font-size:11px;color:var(--tx2);margin-bottom:4px">職員名から選ぶ</div>
              <div style="display:flex;flex-wrap:wrap;gap:6px" id="nameChips">
                ${pastNames.map(n=>`<button class="name-chip" data-n="${n}" style="height:30px;padding:0 12px;border-radius:15px;border:0.5px solid var(--gr-b);background:var(--gr-l);color:var(--gr2);font-size:12px;font-weight:600;cursor:pointer;font-family:inherit">${n}</button>`).join('')}
              </div>
            </div>`:'' }
            <input id="nameDialogInput" placeholder="または直接入力…" style="width:100%;height:40px;border:0.5px solid var(--br2);border-radius:var(--r-sm);padding:0 10px;font-size:14px;font-family:inherit;background:var(--bg);color:var(--tx);outline:none;margin-bottom:10px">
            <div style="font-size:11px;color:var(--tx2);margin-bottom:6px"><i class="ti ti-package" style="font-size:11px;color:var(--gr)"></i> 使用方法</div>
            <div style="display:flex;gap:6px;margin-bottom:8px">
              <button class="use-type-btn on" data-type="全部" style="flex:1;height:32px;border-radius:var(--r-sm);border:0.5px solid var(--gr);background:var(--gr);color:#fff;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit">全部使用</button>
              <button class="use-type-btn" data-type="一部" style="flex:1;height:32px;border-radius:var(--r-sm);border:0.5px solid var(--br2);background:var(--bg3);color:var(--tx2);font-size:12px;cursor:pointer;font-family:inherit">一部使用</button>
            </div>
            <div id="colorDialogWrap" style="display:none;margin-bottom:12px">
              <div style="font-size:11px;color:var(--rd);margin-bottom:4px">何を何個使うか入力してください（必須）</div>
              <input id="colorDialogInput" placeholder="例：オレンジ2個・青1個" style="width:100%;height:36px;border:1px solid var(--rd);border-radius:var(--r-sm);padding:0 10px;font-size:13px;font-family:inherit;background:var(--bg);color:var(--tx);outline:none">
            </div>
            <div style="display:flex;gap:8px">
              <button id="nameDialogCancel" style="flex:1;height:38px;border-radius:var(--r-sm);border:0.5px solid var(--br2);background:var(--bg);color:var(--tx2);font-size:13px;cursor:pointer;font-family:inherit">キャンセル</button>
              <button id="nameDialogOk" style="flex:2;height:38px;border-radius:var(--r-sm);border:none;background:var(--gr);color:#fff;font-size:13px;font-weight:700;cursor:pointer;font-family:inherit">表明する</button>
            </div>
          </div>`;
        document.body.appendChild(nameWrap);
        // 名前チップをタップしたらinputに入力
        nameWrap.querySelectorAll('.name-chip').forEach(chip=>{
          chip.onclick=()=>{
            nameWrap.querySelectorAll('.name-chip').forEach(c=>c.style.background='var(--gr-l)');
            chip.style.background='var(--gr)';chip.style.color='#fff';
            document.getElementById('nameDialogInput').value=chip.dataset.n;
          };
        });
        setTimeout(()=>!pastNames.length&&document.getElementById('nameDialogInput')?.focus(),50);
        nameWrap.querySelectorAll('.use-type-btn').forEach(btn2=>{
          btn2.onclick=()=>{
            nameWrap.querySelectorAll('.use-type-btn').forEach(b=>{b.style.background='var(--bg3)';b.style.color='var(--tx2)';b.style.borderColor='var(--br2)';b.classList.remove('on');});
            btn2.style.background='var(--gr)';btn2.style.color='#fff';btn2.style.borderColor='var(--gr)';btn2.classList.add('on');
            const wrap=document.getElementById('colorDialogWrap');
            if(wrap) wrap.style.display=btn2.dataset.type==='一部'?'block':'none';
          };
        });
        document.getElementById('nameDialogCancel').onclick=()=>nameWrap.remove();
        document.getElementById('nameDialogOk').onclick=async()=>{
          const name=document.getElementById('nameDialogInput').value.trim();
          if(!name){toast('名前を入力してください');return;}
          const okBtn=document.getElementById('nameDialogOk');
          okBtn.disabled=true;okBtn.textContent='処理中...';
          // 直接入力した場合はGASのマスタに自動追加
          const currentNames=(S.staffMap[g]||[]).map(item=>typeof item==='string'?item:(item.職員名||''));
          if(!currentNames.includes(name)){
            try{
              toast('マスタに追加中...',1500);
              const res=await api('addStaff',{園:g,職員名:name});
              if(!S.staffMap[g])S.staffMap[g]=[];
              S.staffMap[g].push({id:res.id,職員名:name});
              toast(`${g}のマスタに「${name}」を追加しました`);
            }catch(e){
              toast('マスタ追加失敗: '+e.message,4000);
              console.warn('マスタ自動追加失敗:',e);
            }
          }else{
            toast(`「${name}」はすでにマスタにあります`);
          }
          const activeType=nameWrap.querySelector('.use-type-btn.on')?.dataset.type||'';
          const bikouText=document.getElementById('colorDialogInput')?.value.trim()||'';
          if(activeType==='一部'&&!bikouText){
            toast('一部使用の場合は何を何個使うか入力してください');
            okBtn.disabled=false;okBtn.textContent='表明する';
            return;
          }
          const bikou=[activeType,bikouText].filter(Boolean).join('：');
          nameWrap.remove();
          doDecl(name,bikou);
        };
        document.getElementById('nameDialogInput').onkeydown=e=>{if(e.key==='Enter')document.getElementById('nameDialogOk').click();};
      };
    });
    // 表明取消
    ov.querySelectorAll('[data-cancel-decl]').forEach(btn=>{
      btn.onclick=async()=>{
        if(!window.confirm('この表明を取り消しますか？'))return;
        btn.disabled=true;
        try{
          await api('deleteDeclaration',{id:btn.dataset.cancelDecl});
          S.declarations=S.declarations.filter(d=>d.id!==btn.dataset.cancelDecl);
          saveCache({costumes:S.costumes,photos:S.photos,repertoires:S.repertoires,usages:S.usages,settings:S.settings,declarations:S.declarations,happiouDates:S.happiouDates,rehearsalDates:S.rehearsalDates,staffMap:S.staffMap});
          toast('表明を取り消しました');
          closeModal();
          renderCostumeDetail(document.getElementById('pageBody'));
        }catch(e2){toast('取消失敗: '+e2.message);}
      };
    });
  });
}
