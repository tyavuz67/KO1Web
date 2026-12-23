// Tablet & Telefon Mobil Modu: dairesel skill pad (8 slot + sayfa 1-8 + R atak + Z/Oyuncu hedef), sanal joystick ve üst araç çubuğu.
// GM paneli (gm-pencere.js), lobi (lobby.js) ve oyun içi (main.js) ortak kullanır.
const ANAHTAR = 'ko-gm-tablet';
const PAD_DEPO = 'ko-mobile-skill-pad-v14';

// Resimdeki gibi Büyük Saldırı (R) tuşunun sol ve üst çevresinde 2 yay halinde 8 skill yuvası.
// Koordinatlar #ko-mp-halka (320×250) içindedir.
const YAY_KOORD = [
  // Dış yay (sol alt → üst orta): slot 1, 2, 3, 4
  { x: 6, y: 132 }, // 0 -> varsayılan slot 1
  { x: 10, y: 76 }, // 1 -> varsayılan slot 2
  { x: 56, y: 26 }, // 2 -> varsayılan slot 3
  { x: 112, y: 2 }, // 3 -> varsayılan slot 4
  // İç yay (alt orta → sağ üst): slot 5, 6, 7, 8
  { x: 66, y: 158 }, // 4 -> varsayılan slot 5
  { x: 68, y: 100 }, // 5 -> varsayılan slot 6
  { x: 110, y: 56 }, // 6 -> varsayılan slot 7
  { x: 164, y: 42 }, // 7 -> varsayılan slot 8
];

const SVG_SWORDS = `<svg viewBox="0 0 64 64" aria-hidden="true">
  <defs>
    <linearGradient id="koSwG" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#fff4c4"/>
      <stop offset="55%" stop-color="#e7b64a"/>
      <stop offset="100%" stop-color="#9e6d1c"/>
    </linearGradient>
  </defs>
  <g stroke="#2a1608" stroke-width="2.2" stroke-linejoin="round" fill="url(#koSwG)">
    <path d="M13 11l23 23-4 4L9 15l1-6z"/>
    <path d="M36 34l9 9-4 4-9-9z" fill="#6b4416"/>
    <path d="M29 41l10-10 4 4-10 10z" fill="#f3d485"/>
    <path d="M51 11L28 34l4 4 23-23-1-6z"/>
    <path d="M28 34l-9 9 4 4 9-9z" fill="#6b4416"/>
    <path d="M35 41L25 31l-4 4 10 10z" fill="#f3d485"/>
  </g>
</svg>`;

const SVG_MOB_TARGET = `<svg viewBox="0 0 48 48" aria-hidden="true">
  <circle cx="24" cy="24" r="15" fill="none" stroke="#ff5e52" stroke-width="3.2"/>
  <circle cx="24" cy="24" r="6" fill="rgba(120,210,255,0.45)" stroke="#bfeaff" stroke-width="2"/>
  <path d="M24 4v9M24 35v9M4 24h9M35 24h9" stroke="#ffdede" stroke-width="3" stroke-linecap="round"/>
</svg>`;

const SVG_PLAYER_TARGET = `<svg viewBox="0 0 48 48" aria-hidden="true">
  <circle cx="24" cy="24" r="15" fill="none" stroke="#ff4b3e" stroke-width="3.2"/>
  <path d="M24 12c-4.4 0-7.5 3.1-7.5 7.2 0 2.7 1.3 5 3.2 6.2-3.6 1.4-6.2 4.5-6.7 8.4h22c-.5-3.9-3.1-7-6.7-8.4 1.9-1.2 3.2-3.5 3.2-6.2 0-4.1-3.1-7.2-7.5-7.2z" fill="#f7d688" stroke="#4a280a" stroke-width="1.6"/>
  <path d="M24 3v7M24 38v7M3 24h7M38 24h7" stroke="#ffd2a6" stroke-width="2.6" stroke-linecap="round"/>
</svg>`;

const SVG_SIT = `<svg viewBox="0 0 24 24"><circle cx="12" cy="5.5" r="2.3"/><path d="M9.5 9.5h3.2l1.6 5.2H18l1.6 4.8M8 14.8h6.2M7 19.5h11"/></svg>`;
const SVG_RUN = `<svg viewBox="0 0 24 24"><circle cx="15" cy="4.8" r="2"/><path d="M7.5 9.5l4-1.5 3.2 3 3.8 1M12.5 11.2L10 15.8l3.8 4M10 15.8L6 18.8"/></svg>`;
const SVG_CAM = `<svg viewBox="0 0 24 24"><rect x="3" y="7" width="13" height="10" rx="2"/><path d="M16 10.5l5-3v9l-5-3z"/></svg>`;
const SVG_EYE = `<svg viewBox="0 0 24 24"><path d="M2.5 12s3.8-6.5 9.5-6.5S21.5 12 21.5 12s-3.8 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>`;
const SVG_FULL = `<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>`;
const SVG_EXIT = `<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>`;
const SVG_LOCK = `<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`;
const SVG_UNLOCK = `<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.6-1.6"/></svg>`;
const SVG_GEAR = `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`;
const SVG_GENIE = `<svg viewBox="0 0 24 24"><path d="M12 3l2.2 4.8L19 10l-4.8 2.2L12 17l-2.2-4.8L5 10l4.8-2.2z"/></svg>`;
const SVG_CLOCK = `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`;

const padState = (() => {
  const def = { locked: true, slotEsleme: [0, 1, 2, 3, 4, 5, 6, 7], pos: null, joyPos: null, padScale: 1, joyScale: 1, genieScale: 1, aracGizli: false, genieGorunur: false, takvimGorunur: false };
  try {
    const raw = JSON.parse(localStorage.getItem(PAD_DEPO) || 'null');
    if (Array.isArray(raw?.slotEsleme) && raw.slotEsleme.length === 8) {
      const temiz = raw.slotEsleme.map((n, i) => (Number.isInteger(n) && n >= 0 && n <= 9 ? n : i));
      const pos = raw.pos && Number.isFinite(raw.pos.right) && Number.isFinite(raw.pos.bottom) ? raw.pos : null;
      const joyPos = raw.joyPos && Number.isFinite(raw.joyPos.left) && Number.isFinite(raw.joyPos.bottom) ? raw.joyPos : null;
      const padScale = Number.isFinite(raw.padScale) ? Math.max(0.55, Math.min(1.3, raw.padScale)) : 1;
      const joyScale = Number.isFinite(raw.joyScale) ? Math.max(0.6, Math.min(1.4, raw.joyScale)) : 1;
      const genieScale = Number.isFinite(raw.genieScale) ? Math.max(0.55, Math.min(1.3, raw.genieScale)) : 1;
      return { locked: raw.locked ?? true, slotEsleme: temiz, pos, joyPos, padScale, joyScale, genieScale, aracGizli: Boolean(raw.aracGizli), genieGorunur: Boolean(raw.genieGorunur), takvimGorunur: Boolean(raw.takvimGorunur) };
    }
  } catch { }
  return def;
})();

function padKaydet() {
  try { localStorage.setItem(PAD_DEPO, JSON.stringify(padState)); } catch { }
}

let aktifState = null;
let aktifHud = null;
let aktifRemotes = null;
let aktifChar = null;
let donguId = null;
let beklemeRaf = 0;
let surukIdx = null;
let sayfa = 1;
let sayfaDinleyiciBagli = false;
let oyuncuSiraIdx = 0;
let sonImza = '';
let kameraYakin = false;

const padSlotBtn = []; // { btn, ikonWrap, adetEl, bekEl, numEl, idx }

export const tabletAcik = () => {
  try { return localStorage.getItem(ANAHTAR) === '1'; } catch { return false; }
};

export const tamEkranda = () =>
  Boolean(document.fullscreenElement || document.webkitFullscreenElement);

export function tamEkranDegis() {
  try {
    const d = document, e = d.documentElement;
    if (tamEkranda()) return (d.exitFullscreen || d.webkitExitFullscreen)?.call(d);
    return (e.requestFullscreen || e.webkitRequestFullscreen)?.call(e, { navigationUI: 'hide' })?.catch?.(() => { });
  } catch { }
}

function sayfaDinleyiciKur() {
  if (sayfaDinleyiciBagli) return;
  sayfaDinleyiciBagli = true;
  addEventListener('ko-kisayol-sayfa', (e) => {
    const p = Number(e.detail);
    if (p >= 1 && p <= 8) {
      sayfa = p;
      const num = document.getElementById('ko-mp-sayfa-no');
      if (num) num.textContent = String(sayfa);
      sonImza = '';
      slotlariSenkronla(true);
    }
  });
}

function oyunIcindeMi() {
  // #lobi DOM'daysa kesinlikle giriş / sunucu / ulus / karakter seçim ekranındayız
  if (document.getElementById('lobi')) return false;
  const sahne = document.getElementById('sahne');
  const kohud = document.getElementById('kohud');
  const hudEl = document.getElementById('hud');
  if (!sahne) return false;
  if (kohud && kohud.childElementCount > 0) return true;
  return Boolean(hudEl && !hudEl.hidden);
}

// #lobi yanlışlıkla gizlenirse görünür tut
function gmKutusuDurum() {
  const lobi = document.getElementById('lobi');
  if (lobi && lobi.style.display === 'none') {
    lobi.style.removeProperty('display');
  }
}

function lobiAnahtariGuncelle(goster) {
  // Üst sağda #ko-gm-ust zaten varsa ikinci bir düğme gösterme; sadece onun görsel durumunu güncelle
  const gmUst = document.getElementById('ko-gm-ust');
  if (gmUst) {
    gmUst.querySelector('[data-k=tablet]')?.classList.toggle('acik', tabletAcik());
    gmUst.querySelector('[data-k=tam]')?.classList.toggle('acik', tamEkranda());
  }
  const acik = tabletAcik();
  const dokunmatikVeyaDar = matchMedia('(pointer: coarse)').matches || innerWidth <= 1024;
  const gosterBtn = (goster && !gmUst) || (!goster && !acik && dokunmatikVeyaDar);
  let btn = document.getElementById('ko-lobi-tablet-btn');
  if (!btn) {
    if (!gosterBtn) return;
    btn = document.createElement('button');
    btn.id = 'ko-lobi-tablet-btn';
    btn.type = 'button';
    btn.addEventListener('pointerdown', (e) => e.stopPropagation());
    btn.addEventListener('click', () => {
      const ac = !tabletAcik();
      tabletUygula({ state: aktifState || undefined, hud: aktifHud || undefined, acik: ac });
      if (ac && !tamEkranda()) tamEkranDegis();
    });
    document.body.append(btn);
  }
  btn.style.display = gosterBtn ? 'inline-flex' : 'none';
  btn.classList.toggle('acik', acik);
  btn.textContent = acik ? 'Mobil / Tablet: Açık' : 'Mobil / Tablet: Kapalı';
}

function kisayolSlotAl(i) {
  return document.querySelector(`#kohud .slot[data-i="${i}"], #kisayol .slot[data-i="${i}"]`);
}

// Hem <img> hem CSS sprite background-image ikonlarını, adet bilgisini ve kilit/kapalı durumunu okur
function slotBilgi(slotEl) {
  if (!slotEl) return { tur: 'bos', src: '', bg: '', bgPos: '', bgSize: '', adet: '', kapali: false, bosEsya: false };
  const img = slotEl.querySelector('.ikon img, img');
  const ikon = slotEl.querySelector('.ikon');
  const adetEl = slotEl.querySelector('.ks-adet');
  const adet = adetEl ? (adetEl.textContent || '').trim() : '';
  const kapali = slotEl.classList.contains('ks-kapali');
  const bosEsya = slotEl.classList.contains('bos-esya');
  if (img?.src) {
    return { tur: 'img', src: img.src, bg: '', bgPos: '', bgSize: '', adet, kapali, bosEsya };
  }
  if (ikon) {
    const cs = getComputedStyle(ikon);
    const bg = ikon.style.backgroundImage || cs.backgroundImage || '';
    if (bg && bg !== 'none') {
      return {
        tur: 'sprite',
        src: '',
        bg,
        bgPos: ikon.style.backgroundPosition || cs.backgroundPosition || '0 0',
        bgSize: ikon.style.backgroundSize || cs.backgroundSize || 'auto',
        w: ikon.clientWidth || 30,
        adet,
        kapali,
        bosEsya,
      };
    }
  }
  return { tur: 'bos', src: '', bg: '', bgPos: '', bgSize: '', adet, kapali, bosEsya };
}

function tusGonder(code, key) {
  document.activeElement?.blur?.();
  const opts = { code, key, bubbles: true, cancelable: true };
  window.dispatchEvent(new KeyboardEvent('keydown', opts));
  window.dispatchEvent(new KeyboardEvent('keyup', opts));
}

function sayfaDegistir(delta) {
  const yeni = ((sayfa - 1 + delta + 8) % 8) + 1;
  sayfa = yeni;
  // hud.js window capture phase'de F1-F8 dinler; bu sayede ana bar ve kisayol.js senkron kalır
  const fk = `F${yeni}`;
  window.dispatchEvent(new KeyboardEvent('keydown', { key: fk, code: fk, bubbles: true, cancelable: true }));
  const num = document.getElementById('ko-mp-sayfa-no');
  if (num) num.textContent = String(yeni);
  sonImza = '';
  slotlariSenkronla(true);
}

function slotTetikle(gercekIdx) {
  const slotNum = gercekIdx + 1; // 1..10
  if (aktifState?.kisayol?.kullan) {
    aktifState.kisayol.kullan(slotNum);
    return;
  }
  const tus = slotNum === 10 ? '0' : String(slotNum);
  tusGonder(`Digit${tus}`, tus);
}

function oyuncuHedefle() {
  const rem = aktifRemotes;
  const p = aktifState?.player;
  if (!rem || !rem.size || !p) {
    tusGonder('Tab', 'Tab');
    return;
  }
  const myId = String(aktifChar?.id ?? '');
  const list = [];
  for (const [id, r] of rem.entries()) {
    if (String(id) === myId || !r?.obj?.visible) continue;
    const dx = r.obj.position.x - p.position.x;
    const dz = r.obj.position.z - p.position.z;
    const d = Math.hypot(dx, dz);
    if (d <= 60) list.push({ id: String(id), r, d });
  }
  if (!list.length) {
    tusGonder('Tab', 'Tab');
    return;
  }
  list.sort((a, b) => a.d - b.d);
  const pick = list[oyuncuSiraIdx % list.length];
  oyuncuSiraIdx = (oyuncuSiraIdx + 1) % list.length;

  if (aktifState?.arena?.saldirabilir?.(pick.id) && aktifState?.arena?.oyuncuSec) {
    aktifState.arena.oyuncuSec(pick.id);
    return;
  }
  if (aktifState) {
    aktifState.seciliOyuncu = { id: pick.id, meta: pick.r.meta };
    aktifState.combat?.clearTarget?.();
    const myNation = Number(aktifChar?.nation || 0);
    const opNation = Number(pick.r.meta?.nation || 0);
    aktifHud?.target?.({
      name: pick.r.meta?.name || 'Oyuncu',
      level: pick.r.meta?.level,
      hp: pick.r.hp ?? 1,
      max_hp: pick.r.max_hp ?? 1,
      enemy: opNation > 0 && myNation > 0 && opNation !== myNation,
      oyuncu: true,
      id: pick.id,
      nation: opNation,
    });
  }
}

function spriteArkaPlanOlcekle(el, bilgi, hedefPx) {
  el.style.backgroundImage = bilgi.bg;
  el.style.backgroundRepeat = 'no-repeat';
  const olcek = hedefPx / Math.max(16, bilgi.w || 30);
  const mPos = /(-?\d+(?:\.\d+)?)px\s+(-?\d+(?:\.\d+)?)px/.exec(bilgi.bgPos || '');
  const mSize = /(\d+(?:\.\d+)?)px/.exec(bilgi.bgSize || '');
  if (mPos && mSize) {
    el.style.backgroundPosition = `${parseFloat(mPos[1]) * olcek}px ${parseFloat(mPos[2]) * olcek}px`;
    el.style.backgroundSize = `${parseFloat(mSize[1]) * olcek}px auto`;
  } else {
    el.style.backgroundPosition = 'center';
    el.style.backgroundSize = 'cover';
  }
}

function slotlariSenkronla(zorla = false) {
  if (!padSlotBtn.length) return;
  const parcalar = [];
  const bilgiler = [];
  for (let i = 0; i < 8; i++) {
    const gercekIdx = padState.slotEsleme[i];
    const el = kisayolSlotAl(gercekIdx + 1);
    const b = slotBilgi(el);
    bilgiler.push({ gercekIdx, b });
    parcalar.push(`${gercekIdx}|${b.tur}|${b.src}|${b.bgPos}|${b.adet}|${b.kapali ? 1 : 0}|${b.bosEsya ? 1 : 0}`);
  }
  const imza = `${sayfa}#${padState.locked ? 1 : 0}#${parcalar.join(';')}`;
  if (!zorla && imza === sonImza) return;
  sonImza = imza;

  const ikonBoyut = 40;
  padSlotBtn.forEach((slotUi, idx) => {
    const { b } = bilgiler[idx];
    const tusEtiket = String(idx + 1);
    slotUi.btn.classList.toggle('dolu', b.tur !== 'bos');
    slotUi.btn.classList.toggle('kapali', b.kapali || b.bosEsya);
    slotUi.btn.dataset.gercek = String(bilgiler[idx].gercekIdx);
    slotUi.numEl.textContent = b.tur === 'bos' ? tusEtiket : '';
    slotUi.adetEl.textContent = b.adet;
    slotUi.adetEl.style.display = b.adet ? 'block' : 'none';
    if (slotUi.silEl) slotUi.silEl.style.display = !padState.locked && b.tur !== 'bos' ? 'grid' : 'none';

    slotUi.ikonWrap.innerHTML = '';
    slotUi.ikonWrap.style.cssText = '';
    if (b.tur === 'img') {
      const im = document.createElement('img');
      im.src = b.src;
      im.alt = '';
      slotUi.ikonWrap.append(im);
    } else if (b.tur === 'sprite') {
      const sp = document.createElement('span');
      sp.className = 'ko-mp-sprite';
      spriteArkaPlanOlcekle(sp, b, ikonBoyut);
      slotUi.ikonWrap.append(sp);
    }
  });
}

function beklemeDongusuBaslat() {
  if (beklemeRaf) return;
  beklemeRaf = setInterval(() => {
    const pad = document.getElementById('ko-mobile-pad');
    if (!pad || pad.style.display === 'none' || !tabletAcik()) {
      clearInterval(beklemeRaf);
      beklemeRaf = 0;
      return;
    }
    for (let i = 0; i < padSlotBtn.length; i++) {
      const slotUi = padSlotBtn[i];
      const gercekIdx = padState.slotEsleme[i];
      const kaynak = kisayolSlotAl(gercekIdx + 1)?.querySelector('.bekleme');
      const bg = kaynak?.style.background || '';
      if (slotUi.bekEl._bg !== bg) {
        slotUi.bekEl._bg = bg;
        slotUi.bekEl.style.background = bg && bg !== 'transparent' ? bg : 'transparent';
      }
    }
  }, 100);
}

function mobilPadOlustur() {
  let pad = document.getElementById('ko-mobile-pad');
  if (pad) return pad;

  pad = document.createElement('div');
  pad.id = 'ko-mobile-pad';
  pad.style.display = 'none';
  if (padState.pos) {
    pad.style.right = `${Math.max(4, Math.min(innerWidth - 180, padState.pos.right))}px`;
    pad.style.bottom = `${Math.max(4, Math.min(innerHeight - 160, padState.pos.bottom))}px`;
  }
  pad.style.setProperty('--pad-scale', String(padState.padScale));
  pad.innerHTML = `
    <div class="ko-mp-ust" title="Kilit açıkken sürükleyip taşıyabilirsiniz">
      <div class="ko-mp-sayfa">
        <button type="button" id="ko-mp-onceki" aria-label="Önceki sayfa">◀</button>
        <span id="ko-mp-sayfa-no">1</span>
        <button type="button" id="ko-mp-sonraki" aria-label="Sonraki sayfa">▶</button>
      </div>
      <button type="button" id="ko-mp-kilit" title="Yuvaları kilitle / düzenle">${SVG_LOCK}</button>
    </div>
    <div id="ko-mp-halka">
      <button type="button" id="ko-mp-atak" aria-label="Saldır (R)">${SVG_SWORDS}</button>
      <button type="button" id="ko-mp-town" aria-label="Town" title="Town">TOWN</button>
      <button type="button" id="ko-mp-hedef-mob" aria-label="Canavar Hedef (Z)">${SVG_MOB_TARGET}</button>
      <button type="button" id="ko-mp-hedef-oyuncu" aria-label="Oyuncu Hedef (Tab)">${SVG_PLAYER_TARGET}</button>
    </div>
  `;
  document.body.append(pad);

  // Kilit açıkken tüm skill barı sağa/sola/yukarı/aşağı sürükleme
  let padDrag = null;
  pad.addEventListener('pointerdown', (e) => {
    if (padState.locked) return;
    if (e.target.closest('button')) return;
    e.preventDefault(); e.stopPropagation();
    const cs = getComputedStyle(pad);
    padDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, r: parseFloat(cs.right) || 10, b: parseFloat(cs.bottom) || 46 };
    try { pad.setPointerCapture(e.pointerId); } catch { }
  });
  pad.addEventListener('pointermove', (e) => {
    if (!padDrag || e.pointerId !== padDrag.id) return;
    const dx = e.clientX - padDrag.x, dy = e.clientY - padDrag.y;
    const nr = Math.max(4, Math.min(innerWidth - 180, padDrag.r - dx));
    const nb = Math.max(4, Math.min(innerHeight - 160, padDrag.b - dy));
    pad.style.right = `${nr}px`;
    pad.style.bottom = `${nb}px`;
    padState.pos = { right: nr, bottom: nb };
  });
  const padBitir = (e) => {
    if (!padDrag || e.pointerId !== padDrag.id) return;
    padDrag = null;
    padKaydet();
  };
  pad.addEventListener('pointerup', padBitir);
  pad.addEventListener('pointercancel', padBitir);

  pad.querySelector('#ko-mp-onceki').addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    sayfaDegistir(-1);
  });
  pad.querySelector('#ko-mp-sonraki').addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    sayfaDegistir(1);
  });

  const kilitBtn = pad.querySelector('#ko-mp-kilit');
  const kilitGorsel = () => {
    kilitBtn.innerHTML = padState.locked ? SVG_LOCK : SVG_UNLOCK;
    kilitBtn.classList.toggle('acik', !padState.locked);
    pad.classList.toggle('duzenle', !padState.locked);
    const joy = document.getElementById('ko-joy-alan');
    if (joy) joy.classList.toggle('duzenle', !padState.locked);
  };
  kilitBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    padState.locked = !padState.locked;
    padKaydet();
    kilitGorsel();
    sonImza = '';
    slotlariSenkronla(true);
  });
  kilitGorsel();

  const basiliBagla = (btn, fn) => {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      btn.classList.add('basili');
      fn();
    });
    const birak = () => btn.classList.remove('basili');
    btn.addEventListener('pointerup', birak);
    btn.addEventListener('pointercancel', birak);
    btn.addEventListener('pointerleave', birak);
  };

  basiliBagla(pad.querySelector('#ko-mp-atak'), () => tusGonder('KeyR', 'r'));
  basiliBagla(pad.querySelector('#ko-mp-town'), () => {
    if (aktifHud?.onTown) aktifHud.onTown();
    else aktifState?.koKomut?.calistir?.('/town');
  });
  basiliBagla(pad.querySelector('#ko-mp-hedef-mob'), () => tusGonder('KeyZ', 'z'));
  basiliBagla(pad.querySelector('#ko-mp-hedef-oyuncu'), () => oyuncuHedefle());

  const halka = pad.querySelector('#ko-mp-halka');
  padSlotBtn.length = 0;

  YAY_KOORD.forEach((pos, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ko-mp-slot';
    btn.dataset.idx = String(idx);
    btn.style.left = `${pos.x}px`;
    btn.style.top = `${pos.y}px`;

    const ikonWrap = document.createElement('span');
    ikonWrap.className = 'ko-mp-ikon';
    const numEl = document.createElement('span');
    numEl.className = 'ko-mp-num';
    const adetEl = document.createElement('b');
    adetEl.className = 'ko-mp-adet';
    const bekEl = document.createElement('i');
    bekEl.className = 'ko-mp-bekleme';
    const silEl = document.createElement('span');
    silEl.className = 'ko-mp-sil';
    silEl.textContent = '×';
    silEl.title = 'Skilli çıkar';
    silEl.style.display = 'none';
    silEl.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const gercekIdx = padState.slotEsleme[idx];
      window.dispatchEvent(new CustomEvent('ko-kisayol-kaldir', { detail: { pg: sayfa, i: gercekIdx + 1 } }));
      setTimeout(() => { sonImza = ''; slotlariSenkronla(true); }, 30);
    });
    btn.append(ikonWrap, numEl, bekEl, adetEl, silEl);

    let basPos = null;
    let sonDokun = 0;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      btn.classList.add('basili');
      if (!padState.locked) {
        const simdi = performance.now();
        if (simdi - sonDokun < 360) {
          sonDokun = 0;
          surukIdx = null;
          basPos = null;
          const gercekIdx = padState.slotEsleme[idx];
          window.dispatchEvent(new CustomEvent('ko-kisayol-kaldir', { detail: { pg: sayfa, i: gercekIdx + 1 } }));
          setTimeout(() => { sonImza = ''; slotlariSenkronla(true); }, 30);
          return;
        }
        sonDokun = simdi;
        surukIdx = idx;
        basPos = { x: e.clientX, y: e.clientY };
        return;
      }
      slotTetikle(padState.slotEsleme[idx]);
    });
    const temizle = (e) => {
      btn.classList.remove('basili');
      if (padState.locked || surukIdx === null) { basPos = null; return; }
      const tEl = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.ko-mp-slot');
      const tIdx = tEl ? Number(tEl.dataset.idx) : null;
      if (tIdx !== null && tIdx !== surukIdx) {
        [padState.slotEsleme[surukIdx], padState.slotEsleme[tIdx]] =
          [padState.slotEsleme[tIdx], padState.slotEsleme[surukIdx]];
        padKaydet();
        sonImza = '';
        slotlariSenkronla(true);
      } else if (tIdx === null && basPos && Math.hypot(e.clientX - basPos.x, e.clientY - basPos.y) > 36) {
        // Dışarı sürükleyip bırakınca skilli yuvadan çıkar
        const gercekIdx = padState.slotEsleme[surukIdx];
        window.dispatchEvent(new CustomEvent('ko-kisayol-kaldir', { detail: { pg: sayfa, i: gercekIdx + 1 } }));
        setTimeout(() => { sonImza = ''; slotlariSenkronla(true); }, 30);
      }
      surukIdx = null;
      basPos = null;
    };
    btn.addEventListener('pointerup', temizle);
    btn.addEventListener('pointercancel', () => { btn.classList.remove('basili'); surukIdx = null; basPos = null; });

    halka.append(btn);
    padSlotBtn.push({ btn, ikonWrap, adetEl, bekEl, numEl, silEl, idx });
  });

  return pad;
}

function joystickOlustur() {
  let alan = document.getElementById('ko-joy-alan');
  if (alan) return alan;

  alan = document.createElement('div');
  alan.id = 'ko-joy-alan';
  alan.style.display = 'none';
  alan.classList.toggle('duzenle', !padState.locked);
  if (padState.joyPos) {
    alan.style.left = `${Math.max(4, Math.min(innerWidth - 110, padState.joyPos.left))}px`;
    alan.style.bottom = `${Math.max(4, Math.min(innerHeight - 110, padState.joyPos.bottom))}px`;
  }
  alan.style.setProperty('--joy-scale', String(padState.joyScale));
  alan.innerHTML = `<div class="ko-joy-dis"><span class="ko-joy-topuz"></span></div>`;
  document.body.append(alan);

  const dis = alan.querySelector('.ko-joy-dis');
  const topuz = alan.querySelector('.ko-joy-topuz');
  let pId = null;
  let dragMod = false;
  let dragBas = null;
  let cx = 0;
  let cy = 0;
  const maxR = 44;

  const guncelle = (e) => {
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    const k = dist > maxR ? maxR / dist : 1;
    const rx = dx * k;
    const ry = dy * k;
    topuz.style.transform = `translate(${rx}px, ${ry}px)`;
    if (aktifState) {
      const mag = Math.min(1, dist / maxR);
      if (mag > 0.12) {
        const nx = dx / (dist || 1);
        const ny = dy / (dist || 1);
        aktifState.joy = { x: nx, y: -ny };
      } else {
        aktifState.joy = null;
      }
    }
  };

  const sifirla = () => {
    pId = null;
    dragMod = false;
    dragBas = null;
    alan.classList.remove('aktif');
    topuz.style.transform = 'translate(0px, 0px)';
    if (aktifState) aktifState.joy = null;
  };

  alan.addEventListener('pointerdown', (e) => {
    if (pId !== null) return;
    e.preventDefault(); e.stopPropagation();
    pId = e.pointerId;
    try { alan.setPointerCapture(pId); } catch { }
    if (!padState.locked) {
      dragMod = true;
      const cs = getComputedStyle(alan);
      dragBas = { x: e.clientX, y: e.clientY, l: parseFloat(cs.left) || 18, b: parseFloat(cs.bottom) || 56 };
      return;
    }
    dragMod = false;
    const r = dis.getBoundingClientRect();
    cx = r.left + r.width / 2;
    cy = r.top + r.height / 2;
    alan.classList.add('aktif');
    guncelle(e);
  });
  alan.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pId) return;
    e.preventDefault();
    if (dragMod && dragBas) {
      const nl = Math.max(4, Math.min(innerWidth - 110, dragBas.l + (e.clientX - dragBas.x)));
      const nb = Math.max(4, Math.min(innerHeight - 110, dragBas.b - (e.clientY - dragBas.y)));
      alan.style.left = `${nl}px`;
      alan.style.bottom = `${nb}px`;
      padState.joyPos = { left: nl, bottom: nb };
      return;
    }
    guncelle(e);
  });
  alan.addEventListener('pointerup', (e) => {
    if (e.pointerId !== pId) return;
    if (dragMod) padKaydet();
    sifirla();
  });
  alan.addEventListener('pointercancel', (e) => { if (e.pointerId === pId) sifirla(); });
  alan.addEventListener('lostpointercapture', sifirla);

  return alan;
}

function uiScaleOku() {
  try {
    const a = JSON.parse(localStorage.getItem('ko-ayar') || '{}');
    return Math.max(50, Math.min(150, Number(a.ui) || 50));
  } catch { return 50; }
}

function uiScaleUygula(yuzde) {
  const v = Math.max(50, Math.min(150, Math.round(Number(yuzde) / 10) * 10));
  try {
    const a = JSON.parse(localStorage.getItem('ko-ayar') || '{}');
    a.ui = v;
    localStorage.setItem('ko-ayar', JSON.stringify(a));
  } catch { }
  const kh = document.getElementById('kohud');
  if (kh) kh.style.zoom = v !== 100 ? String(v / 100) : '';
  window.dispatchEvent(new Event('resize'));
  return v;
}

function butonAyarPanelAcKapa() {
  let pan = document.getElementById('ko-buton-ayar');
  if (pan) { pan.hidden = !pan.hidden; return; }

  pan = document.createElement('div');
  pan.id = 'ko-buton-ayar';
  const ui0 = uiScaleOku();
  pan.innerHTML = `
    <div class="kba-bas">
      <span>Button &amp; UI Ayarı</span>
      <button type="button" id="kba-kapat">✕</button>
    </div>
    <div class="kba-satir">
      <div class="kba-ust"><span>Tuş Barı Boyutu</span><b id="kba-pad-v">${Math.round(padState.padScale * 100)}%</b></div>
      <div class="kba-kont"><button type="button" data-k="pad-">-</button><input id="kba-pad-r" type="range" min="55" max="130" step="5" value="${Math.round(padState.padScale * 100)}"><button type="button" data-k="pad+">+</button></div>
    </div>
    <div class="kba-satir">
      <div class="kba-ust"><span>Joystick Boyutu</span><b id="kba-joy-v">${Math.round(padState.joyScale * 100)}%</b></div>
      <div class="kba-kont"><button type="button" data-k="joy-">-</button><input id="kba-joy-r" type="range" min="60" max="140" step="5" value="${Math.round(padState.joyScale * 100)}"><button type="button" data-k="joy+">+</button></div>
    </div>
    <div class="kba-satir">
      <div class="kba-ust"><span>Genie Boyutu</span><b id="kba-gn-v">${Math.round(padState.genieScale * 100)}%</b></div>
      <div class="kba-kont"><button type="button" data-k="gn-">-</button><input id="kba-gn-r" type="range" min="55" max="130" step="5" value="${Math.round(padState.genieScale * 100)}"><button type="button" data-k="gn+">+</button></div>
    </div>
    <div class="kba-satir">
      <div class="kba-ust"><span>Ekran Yakınlaştır / Uzaklaştır</span><b id="kba-cam-v">${Math.round(aktifState?.camDist || 10.8)}m</b></div>
      <div class="kba-kont"><button type="button" data-k="cam-">-</button><input id="kba-cam-r" type="range" min="4" max="24" step="1" value="${Math.round(aktifState?.camDist || 10.8)}"><button type="button" data-k="cam+">+</button></div>
    </div>
    <div class="kba-satir kba-uiscale">
      <div class="kba-ust"><span>UI Scale</span><b id="kba-ui-v">${(ui0 / 100).toFixed(1)} / 1.0</b></div>
      <div class="kba-kont"><button type="button" data-k="ui-">◀</button><input id="kba-ui-r" type="range" min="50" max="150" step="10" value="${ui0}"><button type="button" data-k="ui+">▶</button></div>
    </div>
    <div class="kba-alt">
      <button type="button" id="kba-tasi">${padState.locked ? '🔓 Taşıma Aç (Bar & Joy)' : '🔒 Taşıma Kapat'}</button>
      <button type="button" id="kba-sifirla">Konum Sıfırla</button>
    </div>
  `;
  pan.addEventListener('pointerdown', (e) => e.stopPropagation());
  document.body.append(pan);

  const guncellePad = (y) => {
    padState.padScale = Math.max(0.55, Math.min(1.3, y / 100));
    padKaydet();
    const pad = document.getElementById('ko-mobile-pad');
    if (pad) pad.style.setProperty('--pad-scale', String(padState.padScale));
    pan.querySelector('#kba-pad-r').value = String(Math.round(padState.padScale * 100));
    pan.querySelector('#kba-pad-v').textContent = `${Math.round(padState.padScale * 100)}%`;
  };
  const guncelleJoy = (y) => {
    padState.joyScale = Math.max(0.6, Math.min(1.4, y / 100));
    padKaydet();
    const joy = document.getElementById('ko-joy-alan');
    if (joy) joy.style.setProperty('--joy-scale', String(padState.joyScale));
    pan.querySelector('#kba-joy-r').value = String(Math.round(padState.joyScale * 100));
    pan.querySelector('#kba-joy-v').textContent = `${Math.round(padState.joyScale * 100)}%`;
  };
  const guncelleGenie = (y) => {
    padState.genieScale = Math.max(0.55, Math.min(1.3, y / 100));
    padKaydet();
    document.documentElement.style.setProperty('--genie-scale', String(padState.genieScale));
    pan.querySelector('#kba-gn-r').value = String(Math.round(padState.genieScale * 100));
    pan.querySelector('#kba-gn-v').textContent = `${Math.round(padState.genieScale * 100)}%`;
  };
  const guncelleCam = (d) => {
    const v = Math.max(4, Math.min(24, Number(d) || 10.8));
    if (aktifState) aktifState.camDist = v;
    pan.querySelector('#kba-cam-r').value = String(Math.round(v));
    pan.querySelector('#kba-cam-v').textContent = `${Math.round(v)}m`;
  };
  const guncelleUi = (y) => {
    const v = uiScaleUygula(y);
    pan.querySelector('#kba-ui-r').value = String(v);
    pan.querySelector('#kba-ui-v').textContent = `${(v / 100).toFixed(1)} / 1.0`;
  };

  pan.querySelector('#kba-kapat').addEventListener('click', () => { pan.hidden = true; });
  pan.querySelector('#kba-pad-r').addEventListener('input', (e) => guncellePad(Number(e.target.value)));
  pan.querySelector('#kba-joy-r').addEventListener('input', (e) => guncelleJoy(Number(e.target.value)));
  pan.querySelector('#kba-gn-r').addEventListener('input', (e) => guncelleGenie(Number(e.target.value)));
  pan.querySelector('#kba-cam-r').addEventListener('input', (e) => guncelleCam(Number(e.target.value)));
  pan.querySelector('#kba-ui-r').addEventListener('input', (e) => guncelleUi(Number(e.target.value)));
  pan.addEventListener('click', (e) => {
    const k = e.target.closest('button')?.dataset.k;
    if (k === 'pad-') guncellePad(Math.round(padState.padScale * 100) - 5);
    if (k === 'pad+') guncellePad(Math.round(padState.padScale * 100) + 5);
    if (k === 'joy-') guncelleJoy(Math.round(padState.joyScale * 100) - 5);
    if (k === 'joy+') guncelleJoy(Math.round(padState.joyScale * 100) + 5);
    if (k === 'gn-') guncelleGenie(Math.round(padState.genieScale * 100) - 5);
    if (k === 'gn+') guncelleGenie(Math.round(padState.genieScale * 100) + 5);
    if (k === 'cam-') guncelleCam((aktifState?.camDist || 10.8) - 2);
    if (k === 'cam+') guncelleCam((aktifState?.camDist || 10.8) + 2);
    if (k === 'ui-') guncelleUi(uiScaleOku() - 10);
    if (k === 'ui+') guncelleUi(uiScaleOku() + 10);
  });
  pan.querySelector('#kba-tasi').addEventListener('click', (e) => {
    document.getElementById('ko-mp-kilit')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    e.currentTarget.textContent = padState.locked ? '🔓 Taşıma Aç (Bar & Joy)' : '🔒 Taşıma Kapat';
  });
  pan.querySelector('#kba-sifirla').addEventListener('click', () => {
    padState.pos = null; padState.joyPos = null;
    padState.padScale = 1; padState.joyScale = 1;
    padKaydet();
    const pad = document.getElementById('ko-mobile-pad');
    if (pad) { pad.style.right = ''; pad.style.bottom = ''; pad.style.setProperty('--pad-scale', '1'); }
    const joy = document.getElementById('ko-joy-alan');
    if (joy) { joy.style.left = ''; joy.style.bottom = ''; joy.style.setProperty('--joy-scale', '1'); }
    guncellePad(100); guncelleJoy(100);
  });
}

function aracCubuguOlustur() {
  let bar = document.getElementById('ko-tablet-arac');
  if (bar) return bar;

  bar = document.createElement('div');
  bar.id = 'ko-tablet-arac';
  bar.style.display = 'none';
  bar.classList.toggle('kapali', padState.aracGizli);
  bar.innerHTML = `
    <button type="button" id="ko-arac-gizle" data-a="toggle" title="Araç çubuğunu gizle / göster">${padState.aracGizli ? '◀' : '▶'}</button>
    <div class="ko-arac-ic">
      <button type="button" data-a="btnayar" title="Button & UI Ayarı">${SVG_GEAR}</button>
      <button type="button" data-a="genie" title="Genie Aç / Gizle">${SVG_GENIE}</button>
      <button type="button" data-a="takvim" title="Saatler & Etkinlik Takvimi">${SVG_CLOCK}</button>
      <button type="button" data-a="cam" title="Kamera sıfırla / uzaklık">${SVG_CAM}</button>
      <button type="button" data-a="sit" title="Otur / Kalk (C)">${SVG_SIT}</button>
      <button type="button" data-a="run" title="Koş / Yürü (T)">${SVG_RUN}</button>
      <button type="button" data-a="ui" title="Arayüzü gizle / göster">${SVG_EYE}</button>
      <button type="button" data-a="full" title="Tam ekran">${SVG_FULL}</button>
      <button type="button" data-a="exit" title="Tablet modunu kapat">${SVG_EXIT}</button>
    </div>
  `;
  bar.addEventListener('pointerdown', (e) => e.stopPropagation());
  bar.addEventListener('click', (e) => {
    const a = e.target.closest('button')?.dataset.a;
    if (!a) return;
    if (a === 'btnayar') {
      butonAyarPanelAcKapa();
    } else if (a === 'genie') {
      padState.genieGorunur = !padState.genieGorunur;
      padKaydet();
      document.documentElement.classList.toggle('ko-mobil-genie-acik', padState.genieGorunur);
    } else if (a === 'takvim') {
      padState.takvimGorunur = !padState.takvimGorunur;
      padKaydet();
      document.documentElement.classList.toggle('ko-mobil-takvim-acik', padState.takvimGorunur);
      if (padState.takvimGorunur) aktifState?.takvim?.ac?.(); else aktifState?.takvim?.kapat?.();
    } else if (a === 'toggle') {
      padState.aracGizli = !padState.aracGizli;
      padKaydet();
      bar.classList.toggle('kapali', padState.aracGizli);
      const t = bar.querySelector('#ko-arac-gizle');
      if (t) t.textContent = padState.aracGizli ? '◀' : '▶';
    } else if (a === 'sit') {
      if (aktifState?.dinlen?.toggle) aktifState.dinlen.toggle();
      else tusGonder('KeyC', 'c');
    } else if (a === 'run') {
      if (aktifState && typeof aktifState.run === 'boolean') {
        aktifState.run = !aktifState.run;
        aktifHud?.notice?.(aktifState.run ? 'Run' : 'Walk');
      } else {
        tusGonder('KeyT', 't');
      }
    } else if (a === 'cam') {
      kameraYakin = !kameraYakin;
      if (aktifState) {
        aktifState.camDist = kameraYakin ? 6.8 : 10.8;
        aktifState.camPitch = kameraYakin ? 0.28 : 0.42;
      }
    } else if (a === 'ui') {
      document.documentElement.classList.toggle('ko-tablet-ui-gizli');
    } else if (a === 'full') {
      tamEkranDegis();
    } else if (a === 'exit') {
      tabletUygula({ state: aktifState || undefined, hud: aktifHud || undefined, acik: false });
    }
  });
  document.body.append(bar);
  return bar;
}

function arayuzleriGuncelle(acik, iceride) {
  const goster = Boolean(acik && iceride);
  const pad = mobilPadOlustur();
  const joy = joystickOlustur();
  const arac = aracCubuguOlustur();

  pad.style.display = goster ? 'flex' : 'none';
  joy.style.display = goster ? 'flex' : 'none';
  arac.style.display = goster ? 'flex' : 'none';

  if (goster) {
    slotlariSenkronla();
    beklemeDongusuBaslat();
  } else {
    if (aktifState) aktifState.joy = null;
    if (!acik) document.documentElement.classList.remove('ko-tablet-ui-gizli');
  }
}

export function tabletUygula({ state, hud, remotes, character, acik = tabletAcik() } = {}) {
  if (state) aktifState = state;
  if (hud) aktifHud = hud;
  if (remotes) aktifRemotes = remotes;
  if (character) aktifChar = character;

  sayfaDinleyiciKur();
  try { localStorage.setItem(ANAHTAR, acik ? '1' : '0'); } catch { }
  document.documentElement.classList.toggle('ko-tablet', Boolean(acik));
  const vp = document.querySelector('meta[name=viewport]');
  if (vp) vp.content = acik ? 'width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover' : 'width=device-width,initial-scale=1,viewport-fit=cover';
  document.documentElement.classList.toggle('ko-mobil-genie-acik', Boolean(acik && padState.genieGorunur));
  document.documentElement.classList.toggle('ko-mobil-takvim-acik', Boolean(acik && padState.takvimGorunur));
  document.documentElement.style.setProperty('--genie-scale', String(padState.genieScale));
  if (acik) uiScaleUygula(uiScaleOku());
  if (!acik) document.documentElement.classList.remove('ko-tablet-ui-gizli');

  if (donguId) { clearInterval(donguId); donguId = null; }

  const adim = () => {
    try {
      const durum = tabletAcik();
      gmKutusuDurum(durum);
      const iceride = oyunIcindeMi();
      lobiAnahtariGuncelle(!iceride);
      arayuzleriGuncelle(durum, iceride);
    } catch (e) {
      console.warn('tablet adim:', e);
    }
  };

  adim();
  donguId = setInterval(adim, 450);
  if (!acik && aktifState) aktifState.joy = null;
  window.dispatchEvent(new CustomEvent('ko-tablet', { detail: Boolean(acik) }));
}
