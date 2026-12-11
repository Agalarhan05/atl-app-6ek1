// Atletica — ядро интерфейса: шаблоны, навигация, листы, жесты, отдача, цифры.
// Разделы импортируют всё отсюда: import {html, nav, openSheet, haptic, ...} from '../ui.js'
import { ICONS } from './icons.js';

/* ───────────── DOM ───────────── */
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);
export const raw = s => ({ __raw: String(s ?? '') });

function slot(v, nodes) {
  if (v == null || v === false || v === true) return '';
  if (Array.isArray(v)) return v.map(x => slot(x, nodes)).join('');
  if (v instanceof Node) { nodes.push(v); return `<slot-x data-i="${nodes.length - 1}"></slot-x>`; }
  if (typeof v === 'object' && v.__raw != null) return v.__raw;
  return esc(v);
}
/** html`<div>${x}</div>` → Element. Строки экранируются, узлы и массивы вставляются, raw() — как есть. */
export function html(strings, ...vals) {
  const nodes = []; let out = '';
  strings.forEach((s, i) => { out += s; if (i < vals.length) out += slot(vals[i], nodes); });
  const t = document.createElement('template');
  t.innerHTML = out.trim();
  if (nodes.length) t.content.querySelectorAll('slot-x').forEach(ph => ph.replaceWith(nodes[+ph.dataset.i]));
  return t.content.childElementCount === 1 ? t.content.firstElementChild : t.content;
}
export const icon = (name, cls = '') => raw(`<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${ICONS[name] || ICONS.dot}</svg>`);
/** Делегирование: bind(root, {name(el, event){…}}) для элементов с data-act="name". */
export function bind(root, handlers) {
  root.addEventListener('click', e => {
    const t = e.target.closest('[data-act]');
    if (!t || !root.contains(t)) return;
    const fn = handlers[t.dataset.act];
    if (fn) fn(t, e);
  });
  return root;
}
/** Фото с плавным проявлением. shade: true | 'low' */
export function photo(src, { cls = '', shade = false, alt = '', style = '' } = {}) {
  return html`<div class="ph ${cls}" style="${style}"><img src="${src}" alt="${alt}" decoding="async" onload="this.classList.add('is-in')" onerror="this.remove()">${shade ? raw(`<div class="shade ${shade === 'low' ? 'low' : ''}"></div>`) : ''}</div>`;
}
/** Каскадное появление детей с классом .rise */
export function rise(root, { step = 45, start = 0 } = {}) {
  const els = root.classList?.contains('rise') ? [root, ...$$('.rise', root)] : $$('.rise', root);
  els.forEach((el, i) => el.style.setProperty('--d', `${start + i * step}ms`));
  requestAnimationFrame(() => requestAnimationFrame(() => els.forEach(el => el.classList.add('is-in'))));
  return root;
}

/* ───────────── среда ───────────── */
const Cap = window.Capacitor;
export const env = {
  native: !!Cap?.isNativePlatform?.(),
  ios: /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
  android: /Android/.test(navigator.userAgent),
  standalone: window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true,
  params: new URLSearchParams(location.search),
};
const P = () => (env.native ? Cap.Plugins || {} : {});

/* ───────────── тактильная отдача ───────────── */
let iosSwitch;
function iosTick() {            // iOS 17.4+: системный щелчок переключателя — единственная отдача, доступная веб-приложению
  if (!iosSwitch) {
    const l = document.createElement('label');
    l.style.cssText = 'position:fixed;left:-99px;top:-99px;opacity:0;pointer-events:none';
    l.innerHTML = '<input type="checkbox" switch>';
    document.body.appendChild(l); iosSwitch = l;
  }
  iosSwitch.click();
}
const VIB = { light: 8, select: 5, medium: 14, heavy: 26, success: [14, 90, 26], warning: [22, 70, 22], error: [30, 50, 30, 50, 30] };
/** haptic('light'|'select'|'medium'|'heavy'|'success'|'warning'|'error') */
export function haptic(kind = 'light') {
  try {
    const H = P().Haptics;
    if (H) {
      if (kind === 'success' || kind === 'warning' || kind === 'error') return void H.notification({ type: kind.toUpperCase() });
      return void H.impact({ style: { light: 'LIGHT', select: 'LIGHT', medium: 'MEDIUM', heavy: 'HEAVY' }[kind] || 'LIGHT' });
    }
    if (navigator.vibrate) return void navigator.vibrate(VIB[kind] || 8);
    if (env.ios) { iosTick(); if (kind === 'success' || kind === 'heavy') setTimeout(iosTick, 110); }
  } catch { /* нет отдачи — не страшно */ }
}

/* ───────────── отклик на палец ───────────── */
const PRESSABLE = 'button,a,.tap,[role=button]';
let pressed = null, pX = 0, pY = 0, pT = 0;
const unpress = () => { if (!pressed) return; const el = pressed, wait = Math.max(0, 90 - (performance.now() - pT)); pressed = null; setTimeout(() => el.classList.remove('is-pressed'), wait); };
document.addEventListener('pointerdown', e => {
  const t = e.target.closest?.(PRESSABLE);
  if (!t || t.disabled) return;
  if (pressed) pressed.classList.remove('is-pressed');
  pressed = t; pX = e.clientX; pY = e.clientY; pT = performance.now();
  t.classList.add('is-pressed');
}, { passive: true });
document.addEventListener('pointermove', e => { if (pressed && (Math.abs(e.clientX - pX) > 10 || Math.abs(e.clientY - pY) > 10)) unpress(); }, { passive: true });
['pointerup', 'pointercancel', 'blur'].forEach(n => window.addEventListener(n, unpress, { passive: true }));
document.addEventListener('contextmenu', e => { if (!e.target.closest('input,textarea')) e.preventDefault(); });
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('dblclick', e => e.preventDefault());

/* ───────────── хранилище ───────────── */
export function createStore(key, defaults) {
  let state;
  try { state = JSON.parse(localStorage.getItem(key) || 'null'); } catch { state = null; }
  if (!state || state.v !== defaults.v) state = structuredClone(defaults);
  const subs = new Set();
  const save = () => { try { localStorage.setItem(key, JSON.stringify(state)); } catch { /* приватный режим */ } };
  return {
    get: () => state,
    /** set({a:1}) или set(s => { s.a = 1 }) — сохраняет и оповещает подписчиков */
    set(patch) {
      if (typeof patch === 'function') { const draft = structuredClone(state); state = patch(draft) || draft; }
      else state = { ...state, ...patch };
      save(); subs.forEach(fn => { try { fn(state); } catch (err) { console.error(err); } });
    },
    on(fn) { subs.add(fn); return () => subs.delete(fn); },
    reset(next) { state = structuredClone(next || defaults); save(); subs.forEach(fn => fn(state)); },
  };
}

/* ───────────── навигация ───────────── */
const screens = {};
/** defineScreen('club', { render(params, ctx) → Element, live?:true }) ; ctx = {rerender(), close(), layer} */
export function defineScreen(name, def) { screens[name] = def; }

const stage = () => $('#stage');
const overlays = [];           // стек открытого поверх корня: {type:'screen'|'sheet', close(viaBack)}
const useHistory = !env.native && !env.ios;   // Android/браузер: системное «назад» приходит как popstate
let ignorePop = 0;
let root = null, tabDefs = [], tabEls = {}, tabBtns = {}, curTab = null, dirty = new Set(), busy = [];
const EASE_OUT = 'cubic-bezier(.16,1,.3,1)', EASE_SHEET = 'cubic-bezier(.32,.72,0,1)';

function pushHistory() { if (useHistory) history.pushState({ atl: overlays.length }, ''); }
function dropHistory() { if (useHistory) { ignorePop++; history.back(); } }
if (useHistory) window.addEventListener('popstate', () => { if (ignorePop > 0) { ignorePop--; return; } back(true); });

/** Шаг назад: закрыть верхний лист или экран. Возвращает false, если закрывать нечего. */
/** Слои вне общего стека (вход, экран «готово») кладут сюда свой обработчик «назад»: вернул true — нажатие обработано */
export const backHooks = [];
export function back(viaPop = false) {
  if (!viaPop && backHooks.length && backHooks[backHooks.length - 1]()) return true;
  const top = overlays[overlays.length - 1];
  if (top) { top.close(viaPop); return true; }
  if (curTab && curTab !== tabDefs[0].name) { nav.tab(tabDefs[0].name); return true; }
  return false;
}
function finishAnims() { busy.forEach(a => { try { a.finish(); } catch { /* уже завершена */ } }); busy = []; }
function track(anim) { busy.push(anim); anim.finished.then(() => { busy = busy.filter(a => a !== anim); }).catch(() => {}); return anim; }
const topLayer = () => { for (let i = overlays.length - 1; i >= 0; i--) if (overlays[i].type === 'screen') return overlays[i].layer; return root; };

function renderTab(name) {
  const def = screens[name], holder = tabEls[name];
  const old = holder.firstElementChild, st = old?.matches?.('.scroll') ? old.scrollTop : $('.scroll', holder)?.scrollTop || 0;
  const el = def.render({}, { rerender: () => renderTab(name) });
  holder.replaceChildren(el);
  const sc = el.matches?.('.scroll') ? el : $('.scroll', holder);
  if (sc && st) sc.scrollTop = st;
  dirty.delete(name);
}

export const nav = {
  /** tabs: [{name,label,icon}], key: {icon, label, onTap} — жёлтая кнопка-ключ посередине */
  init({ tabs, key }) {
    tabDefs = tabs;
    root = html`<div class="layer" data-root><div class="dim"></div></div>`;
    tabs.forEach(t => { const el = html`<section class="tabscreen" data-tab="${t.name}"></section>`; tabEls[t.name] = el; root.appendChild(el); });
    const bar = html`<nav id="tabbar"></nav>`;
    const mk = t => { const b = html`<button class="tab" data-name="${t.name}">${icon(t.icon)}<span>${t.label}</span></button>`; tabBtns[t.name] = b; b.addEventListener('click', () => { if (curTab === t.name) { const sc = $('.scroll', tabEls[t.name]); sc?.scrollTo({ top: 0, behavior: 'smooth' }); } else { haptic('select'); nav.tab(t.name); } }); return b; };
    bar.append(mk(tabs[0]), mk(tabs[1]));
    const k = html`<button class="tab-key" aria-label="${key.label}"><i>${icon(key.icon)}</i></button>`;
    k.addEventListener('click', () => key.onTap(k));
    bar.append(k, mk(tabs[2]), mk(tabs[3]));
    root.appendChild(bar);
    stage().appendChild(root);
  },
  get tabName() { return curTab; },
  get depth() { return overlays.length; },
  tab(name, { instant = false } = {}) {
    if (!tabEls[name]) return;
    const prev = curTab; curTab = name;
    Object.entries(tabEls).forEach(([n, el]) => el.classList.toggle('is-on', n === name));
    Object.entries(tabBtns).forEach(([n, b]) => b.classList.toggle('is-on', n === name));
    if (!tabEls[name].firstElementChild || dirty.has(name)) renderTab(name);
    if (prev !== name && !instant) tabEls[name].animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: EASE_OUT });
    screens[name].onShow?.(tabEls[name]);
  },
  /** Открыть экран поверх. from — элемент, из которого экран «вырастает» (иначе выезжает справа). */
  push(name, params = {}, { from } = {}) {
    const def = screens[name];
    if (!def) { console.warn('нет экрана', name); return; }
    finishAnims();
    const under = topLayer();
    const layer = html`<div class="layer is-anim"><div class="dim"></div><div class="edge" style="position:absolute;left:0;top:0;bottom:0;width:18px;z-index:60;touch-action:none"></div></div>`;
    const ctx = { layer, params, close: () => entry.close(false), rerender: () => { const sc = $('.scroll', layer), st = sc?.scrollTop || 0; const el = def.render(params, ctx); layer.querySelector('.screen,.scroll')?.remove(); layer.insertBefore(el, layer.firstChild); const s2 = $('.scroll', layer); if (s2) s2.scrollTop = st; } };
    layer.insertBefore(def.render(params, ctx), layer.firstChild);
    stage().appendChild(layer);
    const W = stage().clientWidth, sr = stage().getBoundingClientRect();
    const r = from?.getBoundingClientRect?.();
    const grow = !!(r && r.width);
    const dim = $('.dim', under);
    const o = { duration: 440, easing: grow ? EASE_OUT : EASE_SHEET };
    under.classList.add('is-anim');
    if (grow) {
      layer.style.transformOrigin = `${r.left + r.width / 2 - sr.left}px ${r.top + r.height / 2 - sr.top}px`;
      track(layer.animate([{ transform: 'scale(.84)', opacity: 0 }, { opacity: 1, offset: .45 }, { transform: 'none', opacity: 1 }], o));
      track(under.animate([{ transform: 'none' }, { transform: 'scale(.96)' }], o));
    } else {
      track(layer.animate([{ transform: `translateX(${W}px)` }, { transform: 'none' }], o));
      track(under.animate([{ transform: 'none' }, { transform: `translateX(${-W * .24}px)` }], o));
    }
    const a = track(dim.animate([{ opacity: 0 }, { opacity: .55 }], o));
    a.finished.then(() => { under.classList.add('is-hidden'); under.classList.remove('is-anim'); layer.classList.remove('is-anim'); }).catch(() => {});
    const entry = {
      type: 'screen', name, layer, under, grow, ctx,
      close(viaPop, { swiped = false } = {}) {
        const i = overlays.indexOf(entry); if (i < 0) return;
        overlays.splice(i, 1);
        if (!viaPop) dropHistory();
        finishAnims();
        under.classList.remove('is-hidden'); under.classList.add('is-anim'); layer.classList.add('is-anim');
        const done = () => { layer.remove(); under.classList.remove('is-anim'); def.onClose?.(params); afterUncover(); };
        if (swiped) { done(); return; }
        const oo = { duration: 340, easing: EASE_SHEET, fill: 'forwards' };
        if (grow) {
          track(layer.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(.88)', opacity: 0 }], { ...oo, duration: 260 }));
          track(under.animate([{ transform: 'scale(.96)' }, { transform: 'none' }], { ...oo, fill: 'none' }));
        } else {
          track(layer.animate([{ transform: 'none' }, { transform: `translateX(${W}px)` }], oo));
          track(under.animate([{ transform: `translateX(${-W * .24}px)` }, { transform: 'none' }], { ...oo, fill: 'none' }));
        }
        track($('.dim', under).animate([{ opacity: .55 }, { opacity: 0 }], { ...oo, fill: 'none' })).finished.then(done).catch(done);
      },
    };
    overlays.push(entry); pushHistory();
    edgeSwipe(entry, W);
    def.onShow?.(layer, params);
    return ctx;
  },
  pop() { const top = overlays[overlays.length - 1]; if (top) top.close(false); },
  /** Закрыть всё открытое поверх и вернуться к разделам */
  home(tab) { while (overlays.length) overlays[overlays.length - 1].close(false); if (tab) nav.tab(tab); },
  /** Перерисовать разделы после изменения данных (видимый — сразу, остальные — при показе) */
  refresh() {
    tabDefs.forEach(t => dirty.add(t.name));
    if (curTab && !overlays.some(o => o.type === 'screen')) renderTab(curTab);
    overlays.forEach(o => { if (o.type === 'screen' && screens[o.name]?.live) o.ctx.rerender(); });
  },
};
function afterUncover() { if (!overlays.some(o => o.type === 'screen') && curTab && dirty.has(curTab)) renderTab(curTab); }

/* жест «назад» от левого края: экран идёт за пальцем */
function edgeSwipe(entry, W) {
  const { layer, under } = entry, edge = $('.edge', layer), dim = $('.dim', under);
  let x0 = 0, x = 0, t0 = 0, v = 0, lx = 0, lt = 0, on = false;
  edge.addEventListener('pointerdown', e => {
    if (overlays[overlays.length - 1] !== entry) return;
    finishAnims(); on = true; x0 = lx = e.clientX; t0 = lt = performance.now(); v = 0;
    edge.setPointerCapture(e.pointerId);
    under.classList.remove('is-hidden'); layer.classList.add('is-anim'); under.classList.add('is-anim');
  });
  edge.addEventListener('pointermove', e => {
    if (!on) return;
    x = Math.max(0, e.clientX - x0);
    const now = performance.now(); if (now > lt) { v = .7 * v + .3 * ((e.clientX - lx) / (now - lt)); lx = e.clientX; lt = now; }
    const p = x / W;
    layer.style.transform = `translateX(${x}px)`;
    under.style.transform = `translateX(${-W * .24 * (1 - p)}px)`;
    dim.style.opacity = String(.55 * (1 - p));
  });
  const end = () => {
    if (!on) return; on = false;
    const go = x > W * .35 || v > .45;
    const o = { duration: go ? 260 : 320, easing: EASE_SHEET };
    const from = layer.style.transform || 'none', uFrom = under.style.transform || 'none', dFrom = dim.style.opacity || '0';
    layer.style.transform = ''; under.style.transform = ''; dim.style.opacity = '';
    if (go) {
      haptic('light');
      track(under.animate([{ transform: uFrom }, { transform: 'none' }], o));
      track(dim.animate([{ opacity: dFrom }, { opacity: 0 }], o));
      track(layer.animate([{ transform: from }, { transform: `translateX(${W}px)` }], { ...o, fill: 'forwards' })).finished.then(() => entry.close(false, { swiped: true }));
    } else {
      track(under.animate([{ transform: uFrom }, { transform: `translateX(${-W * .24}px)` }], o));
      track(dim.animate([{ opacity: dFrom }, { opacity: .55 }], o));
      track(layer.animate([{ transform: from }, { transform: 'none' }], o)).finished.then(() => { under.classList.add('is-hidden'); layer.classList.remove('is-anim'); under.classList.remove('is-anim'); });
    }
    x = 0;
  };
  edge.addEventListener('pointerup', end); edge.addEventListener('pointercancel', end);
}

/** Каркас экрана, открытого поверх: шапка со стрелкой «назад», прокрутка, подвал с главным действием.
 *  page({title, large:true, sub, body:Element, foot:Element, right:Element, clear:false}) → Element (.screen) */
export function page({ title = '', large = true, sub = '', body, foot, right, clear = false, plain = false } = {}) {
  const el = html`<section class="screen">
    <header class="bar ${clear ? 'is-clear' : ''} ${large ? '' : 'is-plain'}">
      <button class="ibtn ${clear ? 'on-photo' : ''}" data-back aria-label="Назад">${icon('back')}</button>
      <div class="bar-title">${plain ? '' : title}</div>
      ${right || raw('<div class="bar-space"></div>')}
    </header>
    <div class="scroll">
      ${large && title ? raw(`<h1 class="page-title">${esc(title)}</h1>`) : ''}
      ${sub ? raw(`<p class="page-sub">${esc(sub)}</p>`) : ''}
    </div>
    ${foot ? html`<footer class="foot">${foot}</footer>` : ''}
  </section>`;
  const sc = $('.scroll', el), bar = $('.bar', el);
  if (body) sc.appendChild(body);
  $('[data-back]', el).addEventListener('click', () => { haptic('light'); nav.pop(); });
  if (large || clear) sc.addEventListener('scroll', () => bar.classList.toggle('is-scrolled', sc.scrollTop > (clear ? 180 : 44)), { passive: true });
  return el;
}

/* ───────────── листы ───────────── */
const DIM = .62;
function stageDepth() {
  const n = overlays.filter(o => o.type === 'sheet' && !o.full).length;
  const st = stage();
  st.style.transition = `transform 500ms ${EASE_SHEET}`;
  st.style.transform = n ? 'scale(.955)' : '';
}
/** openSheet({title, sub, body:Element, foot:Element, tall, full, onClose(result)}) → {el, body, close(result)}
 *  Лист выезжает снизу, затемняет фон, тянется за пальцем и закрывается смахиванием, крестиком, тапом по фону и «назад». */
export function openSheet({ title = '', sub = '', body, foot, tall = false, full = false, cls = '', onClose, closable = true } = {}) {
  const wrap = html`<div class="sheet-wrap"><div class="sheet-dim"></div>
    <div class="sheet ${tall ? 'is-tall' : ''} ${full ? 'is-full' : ''} ${cls}" role="dialog" aria-modal="true">
      <div class="sheet-grab"></div>
      ${title || closable ? html`<div class="sheet-head"><div><div class="sheet-title">${title}</div>${sub ? raw(`<div class="sheet-sub">${esc(sub)}</div>`) : ''}</div>${closable ? html`<button class="sheet-x" aria-label="Закрыть">${icon('close')}</button>` : ''}</div>` : ''}
      <div class="sheet-body"></div>
      ${foot ? html`<div class="sheet-foot">${foot}</div>` : ''}
    </div></div>`;
  const sheet = $('.sheet', wrap), dim = $('.sheet-dim', wrap), bodyEl = $('.sheet-body', wrap);
  if (body) bodyEl.appendChild(body);
  $('#sheets').appendChild(wrap);
  let closed = false, result;
  const T = `transform 500ms ${EASE_SHEET}`, TD = 'opacity 400ms ease';
  sheet.style.transition = T; dim.style.transition = TD;
  requestAnimationFrame(() => requestAnimationFrame(() => { sheet.style.transform = 'translateY(0)'; dim.style.opacity = String(DIM); }));
  const entry = {
    type: 'sheet', full,
    close(viaPop) {
      if (closed) return; closed = true;
      const i = overlays.indexOf(entry); if (i >= 0) overlays.splice(i, 1);
      if (!viaPop) dropHistory();
      stageDepth();
      sheet.style.transition = `transform 360ms ${EASE_SHEET}`; dim.style.transition = 'opacity 320ms ease';
      sheet.style.transform = 'translateY(100%)'; dim.style.opacity = '0';
      wrap.style.pointerEvents = 'none';
      setTimeout(() => { wrap.remove(); }, 380);
      onClose?.(result);
    },
  };
  overlays.push(entry); pushHistory(); stageDepth();
  const api = { el: sheet, body: bodyEl, close(res) { result = res; entry.close(false); } };
  if (closable) {
    dim.addEventListener('click', () => api.close());
    $('.sheet-x', wrap)?.addEventListener('click', () => api.close());
    dragToClose(sheet, dim, bodyEl, () => api.close());
  }
  return api;
}
function dragToClose(sheet, dim, bodyEl, dismiss) {
  let y0 = 0, y = 0, ly = 0, lt = 0, v = 0, H = 1, on = false, pending = false, id = null;
  const st = stage();
  const start = cy => { on = true; H = sheet.offsetHeight; y0 = ly = cy; lt = performance.now(); v = 0; y = 0; sheet.style.transition = 'none'; dim.style.transition = 'none'; st.style.transition = 'none'; };
  const move = cy => {
    y = cy - y0; if (y < 0) y = -Math.pow(-y, .7);                      // вверх — с сопротивлением
    const now = performance.now(); if (now > lt) { v = .7 * v + .3 * ((cy - ly) / (now - lt)); ly = cy; lt = now; }
    sheet.style.transform = `translateY(${y}px)`;
    const p = Math.max(0, Math.min(1, y / H));
    dim.style.opacity = String(DIM * (1 - p));
    if (st.style.transform) st.style.transform = `scale(${.955 + .045 * p})`;
  };
  const end = () => {
    if (!on) return; on = false;
    sheet.style.transition = `transform 500ms ${EASE_SHEET}`; dim.style.transition = 'opacity 400ms ease';
    if (y > H * .25 || v > .4) { haptic('light'); dismiss(); }
    else { sheet.style.transform = 'translateY(0)'; dim.style.opacity = String(DIM); st.style.transition = `transform 500ms ${EASE_SHEET}`; if (st.style.transform) st.style.transform = 'scale(.955)'; }
  };
  // шапка и ручка: тянем сразу
  $$('.sheet-grab,.sheet-head', sheet).forEach(h => {
    h.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; id = e.pointerId; h.setPointerCapture(id); start(e.clientY); });
    h.addEventListener('pointermove', e => { if (on && e.pointerId === id) move(e.clientY); });
    h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
  });
  // содержимое: тянем вниз, только когда прокрутка в самом верху
  bodyEl.addEventListener('touchstart', e => { if (e.touches.length !== 1) return; pending = bodyEl.scrollTop <= 0; y0 = e.touches[0].clientY; }, { passive: true });
  bodyEl.addEventListener('touchmove', e => {
    const cy = e.touches[0].clientY;
    if (!on && pending && cy - y0 > 6 && bodyEl.scrollTop <= 0) start(cy);
    if (on) { e.preventDefault(); move(cy); }
  }, { passive: false });
  bodyEl.addEventListener('touchend', () => { pending = false; end(); }, { passive: true });
  bodyEl.addEventListener('touchcancel', () => { pending = false; end(); }, { passive: true });
}
/** Лист-вопрос. → Promise<boolean> */
export function confirmSheet({ title, text = '', ok = 'Да', cancel = 'Отмена', danger = false }) {
  return new Promise(res => {
    const foot = html`<div class="btn-row"><button class="btn line" data-v="0">${cancel}</button><button class="btn ${danger ? 'danger line' : 'y'}" data-v="1">${ok}</button></div>`;
    const s = openSheet({ title, sub: text, foot, onClose: r => res(!!r) });
    foot.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { haptic(b.dataset.v === '1' ? 'medium' : 'light'); s.close(b.dataset.v === '1'); } });
  });
}

/* ───────────── всплывающая строка ───────────── */
export function toast(text, { action, ms = 3200 } = {}) {
  const el = html`<div class="toast"><span>${text}</span>${action ? html`<button>${action.label}</button>` : ''}</div>`;
  const box = $('#toasts'); box.replaceChildren(el);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('is-on')));
  const kill = () => { el.classList.remove('is-on'); setTimeout(() => el.remove(), 260); };
  const t = setTimeout(kill, ms);
  if (action) $('button', el).addEventListener('click', () => { clearTimeout(t); kill(); action.fn(); });
}

/* ───────────── сегменты ───────────── */
/** segmented([{id,label}], activeId, onChange, {bone}) → Element; ползунок переезжает к выбранному */
export function segmented(items, active, onChange, { bone = false } = {}) {
  const el = html`<div class="seg ${bone ? 'bone' : ''}"><div class="seg-thumb"></div>${items.map(i => html`<button class="seg-b ${i.id === active ? 'is-on' : ''}" data-id="${i.id}">${i.label}</button>`)}</div>`;
  const thumb = $('.seg-thumb', el);
  const place = (animate) => { const b = $('.seg-b.is-on', el); if (!b || !b.offsetWidth) return; if (!animate) thumb.style.transition = 'none'; thumb.style.width = b.offsetWidth + 'px'; thumb.style.transform = `translateX(${b.offsetLeft}px)`; if (!animate) requestAnimationFrame(() => { thumb.style.transition = ''; }); };
  el.addEventListener('click', e => { const b = e.target.closest('.seg-b'); if (!b || b.classList.contains('is-on')) return; $$('.seg-b', el).forEach(x => x.classList.toggle('is-on', x === b)); place(true); haptic('select'); onChange(b.dataset.id); });
  new ResizeObserver(() => place(false)).observe(el);
  return el;
}

/* ───────────── цифры ───────────── */
/** Одометр: odometer(el, '36 000') — цифры прокручиваются к новому значению. Первый вызов с {from0:true} крутит от нулей. */
export function odometer(el, value, { from0 = false, dur = 800 } = {}) {
  const str = String(value);
  el.classList.add('odo'); el.style.setProperty('--odo-t', dur + 'ms');
  const prev = el.dataset.v;
  const shape = s => s.replace(/\d/g, '0');
  if (prev == null || shape(prev) !== shape(str)) {
    el.replaceChildren(...[...str].map((ch, i) => {
      if (!/\d/.test(ch)) { const s = document.createElement('span'); const sp = /\s/.test(ch); s.className = 'odo-s' + (sp ? ' odo-sp' : ''); s.textContent = sp ? '' : ch; return s; }
      const d = document.createElement('span'); d.className = 'odo-d';
      const col = document.createElement('span');
      col.innerHTML = '0123456789'.split('').map(n => `<b>${n}</b>`).join('');
      col.style.transitionDelay = `${i * 28}ms`;
      col.style.transform = `translateY(-${(from0 ? 0 : +ch) * 10}%)`;
      d.appendChild(col); return d;
    }));
    if (from0) requestAnimationFrame(() => requestAnimationFrame(() => setDigits(el, str)));
  } else setDigits(el, str);
  el.dataset.v = str; el.setAttribute('aria-label', str);
  fitDigits(el, str, 0);
  return el;
}
function setDigits(el, str) { const cols = $$('.odo-d>span', el); let k = 0; [...str].forEach(ch => { if (/\d/.test(ch)) { cols[k].style.transform = `translateY(-${+ch * 10}%)`; k++; } }); }
/* Цифры пропорциональные: ширина каждого разряда равна ширине его текущей цифры, поэтому после «1» нет дыры.
   Мерить можно только в документе и после загрузки шрифта, поэтому до тех пор повторяем на следующих кадрах. */
function fitDigits(el, str, tries) {
  if (el.dataset.v !== str) return;
  const ds = $$('.odo-d', el);
  const em = el.isConnected ? parseFloat(getComputedStyle(el).fontSize) : 0;
  const w0 = em && ds[0] ? ds[0].firstChild.children[0].offsetWidth : 0;
  const sc = (w0 && el.offsetHeight && el.getBoundingClientRect().height / el.offsetHeight) || 1;   // экран может быть уменьшен переходом
  if (!em || !w0) { if (tries < 90) requestAnimationFrame(() => fitDigits(el, str, tries + 1)); return; }
  let k = 0;
  [...str].forEach(ch => { if (!/\d/.test(ch)) return; const d = ds[k++]; d.style.width = (d.firstChild.children[+ch].getBoundingClientRect().width / sc / em).toFixed(3) + 'em'; });
  if (!el.dataset.fit) { el.dataset.fit = '1'; document.fonts?.ready.then(() => { el.dataset.fit = '2'; fitDigits(el, el.dataset.v, 0); }); }
}
/** Досчёт числа: countUp(el, 214, {dur, fmt}) */
export function countUp(el, to, { from = 0, dur = 900, fmt = n => String(Math.round(n)) } = {}) {
  const t0 = performance.now();
  const tick = now => { const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(2, -10 * p); el.textContent = fmt(from + (to - from) * (p === 1 ? 1 : e)); if (p < 1) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}

/* ───────────── формат ───────────── */
const NB = ' ';
export const money = n => (n == null ? '' : String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, NB) + NB + '₽');
export const num = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, NB);
export const plural = (n, [one, few, many]) => { const a = Math.abs(n) % 100, b = a % 10; return a > 10 && a < 20 ? many : b === 1 ? one : b >= 2 && b <= 4 ? few : many; };
export const nPlural = (n, forms) => `${n}${NB}${plural(n, forms)}`;
export const DAYS = ['день', 'дня', 'дней'];
const WD = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
const WD2 = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const MON = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MON3 = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
export const toDate = d => (d instanceof Date ? d : new Date(typeof d === 'string' && d.length === 10 ? d + 'T12:00:00' : d));
export const iso = d => { const x = toDate(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
export const addDays = (d, n) => { const x = new Date(toDate(d)); x.setDate(x.getDate() + n); return x; };
export const daysBetween = (a, b) => Math.round((toDate(iso(b)) - toDate(iso(a))) / 864e5);
export const fmtDate = (d, { year = false, short = false } = {}) => { const x = toDate(d); return `${x.getDate()}${NB}${(short ? MON3 : MON)[x.getMonth()]}${year ? NB + x.getFullYear() : ''}`; };
export const weekday = (d, short = false) => (short ? WD2 : WD)[toDate(d).getDay()];
export const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
export const hm = d => { const x = toDate(d); return `${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`; };
export const relDay = d => { const n = daysBetween(new Date(), d); return n === 0 ? 'сегодня' : n === 1 ? 'завтра' : n === -1 ? 'вчера' : `${weekday(d, true)}, ${fmtDate(d, { short: true })}`; };
export const uid = (p = '') => p + Math.random().toString(36).slice(2, 9);
export const wait = ms => new Promise(r => setTimeout(r, ms));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* нативная кнопка «назад» */
if (env.native && Cap.Plugins?.App) {
  Cap.Plugins.App.addListener('backButton', () => { if (!back(false)) Cap.Plugins.App.minimizeApp?.(); });
}
