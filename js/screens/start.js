// Первый запуск: обложка → номер → код → имя → свои залы. И экран «как установить» для браузера телефона.
// Договор с main.js: installGate() → true, если показан экран установки; startFlow() — вход поверх приложения.
import { html, raw, icon, bind, photo, rise, $, $$, haptic, env, wait, backHooks } from '../ui.js';
import { DATA, store, signIn, me } from '../model.js';

const WD2 = ['', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
const COVER = 'img/hero/bey-m-hall-04.webp';          // длинный мужской зал на Бейбулатова
const EO = 'cubic-bezier(.16,1,.3,1)', ES = 'cubic-bezier(.32,.72,0,1)';

/* ───────── значки шагов установки (в манере icons.js: сетка 24, линия 1.75, острые стыки) ───────── */
const svg = (d, cls = '') => raw(`<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${d}</svg>`);
const IC = {
  share: '<path d="M8.5 9H5v12h14V9h-3.5"/><path d="M12 15V3M8 6.5L12 2.5l4 4"/>',
  addHome: '<path d="M4 4h16v16H4z"/><path d="M12 8v8M8 12h8"/>',
  kebab: '<path d="M12 5h.5M12 12h.5M12 19h.5" stroke-width="2.8"/>',
  down: '<path d="M12 4v15M6 13l6 6 6-6"/>',
  upRight: '<path d="M7 17L18 6M9 6h9v9"/>',
};

/* ═════════════ Экран «как установить» ═════════════ */
const UA = navigator.userAgent;
const notSafari = () => /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|YaBrowser|YaApp|GSA\/|Instagram|FBAN|FBAV|FB_IAB|Telegram|VKClient|vkapp|Line\/|MicroMessenger|DuckDuckGo/i.test(UA) || !/Safari\//.test(UA);
let bip = null;                                           // отложенное предложение установки (Android Chrome)
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); bip = e; document.dispatchEvent(new Event('atl:bip')); });

const webUrl = () => { const u = new URL(location.href); u.searchParams.set('web', '1'); return u.href; };
const cleanUrl = () => { const u = new URL(location.href); u.search = ''; u.hash = ''; return u.href; };

async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch { /* старый способ ниже */ }
  try { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; } catch { return false; }
}

function iosBody() {
  if (notSafari()) {
    return html`<div class="ig-main">
      <h1 class="t-display ig-h rise">Откройте эту страницу в Safari</h1>
      <p class="ig-p rise">Установить приложение на экран «Домой» можно только из Safari. Скопируйте ссылку и вставьте её в адресную строку Safari.</p>
      <div class="ig-acts rise"><button class="btn y" data-act="copy">${icon('copy')}<span>Скопировать ссылку</span></button></div>
    </div>`;
  }
  return html`<div class="ig-main">
    <h1 class="t-display ig-h rise">Установите Atletica на экран «Домой»</h1>
    <div class="rows ig-steps rise">
      <div class="row"><span class="ig-ic">${svg(IC.share)}</span><span class="row-main"><span class="row-t wrap-ok">1. Нажмите «Поделиться» внизу экрана</span><span class="row-s wrap-ok">Если кнопки нет, нажмите ⋯</span></span></div>
      <div class="row"><span class="ig-ic">${svg(IC.addHome)}</span><span class="row-main"><span class="row-t wrap-ok">2. Выберите «На экран «Домой»» и нажмите «Добавить»</span></span></div>
    </div>
    <p class="ig-note rise">Приложение откроется на весь экран и будет работать без сети</p>
  </div>`;
}

function androidBody() {
  const el = html`<div class="ig-main">
    <h1 class="t-display ig-h rise">Установите Atletica</h1>
    <p class="ig-p rise">Приложение откроется на весь экран и будет работать без сети.</p>
    <div class="ig-slot rise"></div>
    <div class="ig-apk rise">
      <a class="btn line" href="dl/atletica.apk" download data-act="apk">${icon('download')}<span>Скачать APK</span></a>
      <p class="ig-small">Samsung: перед установкой выключите «Автоблокировщик» в Настройки → Безопасность и конфиденциальность</p>
    </div>
  </div>`;
  const slot = $('.ig-slot', el);
  const paint = (state) => {
    if (state === 'done') slot.replaceChildren(html`<div class="ig-done">${icon('check')}<span>Готово. Откройте Atletica с главного экрана</span></div>`);
    else if (bip) slot.replaceChildren(html`<button class="btn y" data-act="install">${icon('download')}<span>Установить приложение</span></button>`);
    else slot.replaceChildren(html`<div class="rows ig-steps">
      <div class="row"><span class="ig-ic">${svg(IC.kebab)}</span><span class="row-main"><span class="row-t wrap-ok">1. Нажмите ⋮ справа вверху</span><span class="row-s wrap-ok">Это меню Chrome рядом с адресом страницы</span></span></div>
      <div class="row"><span class="ig-ic">${svg(IC.addHome)}</span><span class="row-main"><span class="row-t wrap-ok">2. Выберите «Установить приложение» или «Добавить на главный экран»</span></span></div>
    </div>`);
  };
  paint();
  document.addEventListener('atl:bip', () => paint());
  window.addEventListener('appinstalled', () => paint('done'));
  el._paint = paint;
  return el;
}

export function installGate() {
  if (env.native || env.standalone || !(env.ios || env.android) || env.params.get('web') === '1') return false;
  const ios = env.ios;
  const body = ios ? iosBody() : androidBody();
  const pointer = ios && !notSafari() ? html`<div class="ig-point" aria-hidden="true">${svg(IC.down)}</div>`
    : !ios && !bip ? html`<div class="ig-point is-top" aria-hidden="true">${svg(IC.upRight)}</div>` : '';
  const el = html`<section class="ig ${ios ? 'is-ios' : 'is-android'}">
    <header class="ig-top rise"><img class="ig-logo" src="brand/wordmark.svg" alt="Atletica"></header>
    <div class="ig-app rise"><img src="pwa/icon-192.png" alt=""><span><b>Atletica</b><em>Фитнес-клубы в Махачкале</em></span></div>
    ${body}
    <footer class="ig-foot"><a class="ig-web" href="${webUrl()}" data-act="web">Продолжить в браузере</a></footer>
    ${pointer}
  </section>`;
  bind(el, {
    async copy(b) {
      haptic('medium');
      const ok = await copyText(cleanUrl());
      b.replaceChildren(...html`${icon(ok ? 'check' : 'copy')}<span>${ok ? 'Ссылка скопирована' : 'Не получилось, скопируйте из адресной строки'}</span>`.childNodes);
      if (ok) haptic('success');
    },
    async install() {
      if (!bip) return;
      haptic('medium');
      const e = bip; bip = null;
      try { await e.prompt(); const r = await e.userChoice; if (r?.outcome === 'accepted') { body._paint?.('done'); haptic('success'); } else body._paint?.(); } catch { body._paint?.(); }
    },
    apk() { haptic('medium'); },
    web(a, e) { e.preventDefault(); location.replace(webUrl()); },
  });
  document.addEventListener('atl:bip', () => $('.ig-point.is-top', el)?.remove());
  $('#app').appendChild(el);
  rise(el, { step: 60 });
  window.Capacitor?.Plugins?.SplashScreen?.hide?.();
  document.documentElement.classList.add('is-ready');
  return true;
}

/* ═════════════ Первый запуск ═════════════ */
const digitsOf = v => { let d = String(v || '').replace(/\D/g, ''); if (d.length > 10 && /^[78]/.test(d)) d = d.slice(1); return d.slice(0, 10); };
const phoneText = d => `+7 ${d.slice(0, 3)} ${d.slice(3, 6)}-${d.slice(6, 8)}-${d.slice(8, 10)}`;
const MASK = '___ ___-__-__';
function maskCells(d) {
  let k = 0;
  return [...MASK].map(ch => {
    if (ch !== '_') return `<span class="pm-s">${ch === ' ' ? '&nbsp;' : ch}</span>`;
    const v = d[k++];
    return v != null ? `<span class="pm-d">${v}</span>` : `<span class="pm-d is-empty">_</span>`;
  }).join('');
}
const daysWord = h => (h.genderDays?.weekdays || []).map(w => WD2[w]).join(', ');

export function startFlow() {
  if (me()) return Promise.resolve();
  return new Promise(resolve => {
    const S = { step: 'cover', phone: '', name: '', side: null, clubId: store.get().clubId || 'beybulatova', depth: 0 };
    const useHist = !env.native;
    let ignorePop = 0, timers = [];
    const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
    const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

    const root = html`<div class="st" role="dialog" aria-modal="true" aria-label="Вход">
      <div class="st-cover">
        <div class="st-cam">${photo(COVER, { cls: 'st-ph', shade: true })}</div>
        <div class="st-top rise"><img class="st-logo" src="brand/wordmark.svg" alt="Atletica"></div>
        <div class="st-bot">
          <h1 class="t-poster st-poster"><span class="rise">Ваш клуб</span><span class="rise yel">в телефоне</span></h1>
          <p class="st-lede rise">Пропуск, абонемент и запись на тренировки всегда с собой.</p>
          <button class="btn y st-go rise" data-act="go">${icon('phone')}<span>Войти по номеру телефона</span></button>
        </div>
      </div>
      <div class="st-grow" aria-hidden="true"></div>
      <div class="st-flow"><div class="edge st-edge"></div></div>
    </div>`;
    const cover = $('.st-cover', root), flow = $('.st-flow', root), grow = $('.st-grow', root), cam = $('.st-cam', root);
    $('#app').appendChild(root);
    rise(root, { step: 70, start: 250 });
    requestAnimationFrame(() => cam.classList.add('is-on'));

    /* клавиатура: слой занимает видимую часть экрана, подвал с кнопкой поднимается над клавиатурой */
    const vv = window.visualViewport;
    const fit = () => { if (!vv) return; const full = window.innerHeight; root.style.height = vv.height < full - 40 ? vv.height + 'px' : ''; root.style.top = vv.height < full - 40 ? vv.offsetTop + 'px' : ''; };
    vv?.addEventListener('resize', fit); vv?.addEventListener('scroll', fit);

    /* ───── шаги ───── */
    const ORDER = ['phone', 'code', 'name', 'halls'];
    const bar = (stepName) => html`<header class="st-bar"><button class="ibtn" data-act="back" aria-label="Назад">${icon('back')}</button>
      <div class="st-prog" aria-hidden="true">${ORDER.map((n, i) => raw(`<i class="${i <= ORDER.indexOf(stepName) ? 'is-on' : ''}"></i>`))}</div><div class="bar-space"></div></header>`;

    function stepPhone() {
      const el = html`<section class="st-step" data-step="phone">${bar('phone')}
        <div class="st-body">
          <h2 class="t-display st-h">Ваш номер телефона</h2>
          <label class="pm" for="st-phone"><span class="pm-p">+7</span><span class="pm-v">${raw(maskCells(S.phone))}</span>
            <input id="st-phone" class="pm-in" type="tel" inputmode="tel" autocomplete="tel-national" maxlength="18" value="${S.phone}" aria-label="Номер телефона"></label>
          <p class="st-hint">Пришлём код в СМС. Telegram не нужен</p>
        </div>
        <footer class="st-foot"><button class="btn y" data-act="sendCode" ${S.phone.length === 10 ? '' : 'disabled'}>Получить код</button></footer>
      </section>`;
      const inp = $('.pm-in', el), v = $('.pm-v', el), btn = $('[data-act=sendCode]', el), box = $('.pm', el);
      const upd = () => {
        const d = digitsOf(inp.value); if (inp.value !== d) inp.value = d;
        if (d !== S.phone && d.length > S.phone.length) haptic('select');
        S.phone = d; v.innerHTML = maskCells(d);
        const full = d.length === 10; btn.disabled = !full; box.classList.toggle('is-full', full);
      };
      inp.addEventListener('input', upd);
      inp.addEventListener('keydown', e => { if (e.key === 'Enter' && S.phone.length === 10) go('code'); });
      el._focus = () => inp.focus({ preventScroll: true });
      upd();
      return el;
    }

    function stepCode() {
      let code = '', auto = null, done = false;
      const el = html`<section class="st-step" data-step="code">${bar('code')}
        <div class="st-body">
          <h2 class="t-display st-h">Код из СМС</h2>
          <p class="st-sub">Отправили на ${phoneText(S.phone)}</p>
          <label class="oc" for="st-code">${[0, 1, 2, 3].map(() => raw('<span class="oc-c"><b></b></span>'))}
            <input id="st-code" class="oc-in" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="4" aria-label="Код из СМС"></label>
          <button class="st-link" data-act="editPhone">Изменить номер</button>
          <p class="st-demo">Демо: код подставится сам</p>
        </div>
      </section>`;
      const inp = $('.oc-in', el), cells = $$('.oc-c', el);
      const paint = (pop) => {
        cells.forEach((c, i) => {
          const b = c.firstElementChild, ch = code[i] || '';
          if (b.textContent !== ch) { b.textContent = ch; if (ch && pop) { c.classList.remove('is-pop'); void c.offsetWidth; c.classList.add('is-pop'); } }
          c.classList.toggle('is-on', !!ch); c.classList.toggle('is-cur', i === code.length && !done);
        });
      };
      const finish = () => {
        if (done) return; done = true; clearTimeout(auto);
        el.classList.add('is-ok'); haptic('success'); paint();
        inp.blur();
        later(() => go('name'), 620);
      };
      const set = (val, pop = true) => { code = String(val).replace(/\D/g, '').slice(0, 4); inp.value = code; paint(pop); if (code.length === 4) finish(); };
      inp.addEventListener('input', () => { if (done) { inp.value = code; return; } clearTimeout(auto); const prev = code.length; set(inp.value); if (code.length > prev) haptic('select'); });
      el._focus = () => inp.focus({ preventScroll: true });
      el._enter = () => {
        const fake = String(1000 + Math.floor(Math.random() * 9000));
        auto = later(() => {
          if (code.length) return;
          [...fake].forEach((ch, i) => later(() => { if (done || code.length !== i) return; haptic('select'); set(code + ch); }, i * 150));
        }, 1200);
      };
      paint();
      return el;
    }

    function stepName() {
      const el = html`<section class="st-step" data-step="name">${bar('name')}
        <div class="st-body">
          <h2 class="t-display st-h">Как вас зовут</h2>
          <p class="st-sub">Так к вам будут обращаться в клубе и в приложении.</p>
          <input id="st-name" class="input st-name" type="text" autocomplete="given-name" autocapitalize="words" enterkeyhint="next" maxlength="40" placeholder="Имя" value="${S.name}">
        </div>
        <footer class="st-foot"><button class="btn y" data-act="toHalls" disabled>Продолжить</button></footer>
      </section>`;
      const inp = $('.st-name', el), btn = $('[data-act=toHalls]', el);
      const ok = () => inp.value.replace(/[^A-Za-zА-Яа-яЁё]/g, '').length >= 2;
      const upd = () => { S.name = inp.value.trim(); btn.disabled = !ok(); };
      inp.addEventListener('input', upd);
      inp.addEventListener('keydown', e => { if (e.key === 'Enter' && ok()) { inp.blur(); go('halls'); } });
      el._focus = () => inp.focus({ preventScroll: true });
      upd();
      return el;
    }

    function stepHalls() {
      const sideRow = (id, t) => html`<button class="st-side ${S.side === id ? 'is-on' : ''}" data-act="side" data-id="${id}"><span>${t}</span><i>${icon('check')}</i></button>`;
      const clubRow = c => {
        const hall = S.side ? c.halls.find(h => h.kind === S.side) : null;
        const days = c.sharedHall && hall ? `${S.side === 'women' ? 'Женские' : 'Мужские'} дни: ${daysWord(hall)}` : '';
        return html`<button class="row st-club ${S.clubId === c.id ? 'is-on' : ''}" data-act="club" data-id="${c.id}">
          <span class="row-main"><span class="row-t">${c.short}</span><span class="row-s">${c.address}</span>${days ? html`<span class="row-s st-days">${days}</span>` : ''}</span>
          <span class="st-radio"></span></button>`;
      };
      const el = html`<section class="st-step" data-step="halls">${bar('halls')}
        <div class="st-body">
          <h2 class="t-display st-h">Куда вы ходите</h2>
          <div class="st-sides">${sideRow('men', 'Мужские залы')}${sideRow('women', 'Женские залы')}</div>
          <p class="st-hint">Покажем только ваши залы, тренеров и расписание</p>
          <div class="st-sech">Ваш клуб</div>
          <div class="rows st-clubs">${DATA.CLUBS.map(clubRow)}</div>
        </div>
        <footer class="st-foot"><button class="btn y" data-act="finish" ${S.side ? '' : 'disabled'}>Открыть приложение</button></footer>
      </section>`;
      el._repaint = () => {
        $$('.st-side', el).forEach(b => b.classList.toggle('is-on', b.dataset.id === S.side));
        $('.st-clubs', el).replaceChildren(...DATA.CLUBS.map(clubRow));
        $('[data-act=finish]', el).disabled = !S.side;
      };
      return el;
    }
    const BUILD = { phone: stepPhone, code: stepCode, name: stepName, halls: stepHalls };

    /* ───── переходы ───── */
    let cur = null;
    function show(name, dir = 1, { focus = true } = {}) {
      clearTimers();
      const next = BUILD[name](), prev = cur;
      flow.appendChild(next); cur = next; S.step = name;
      if (focus) next._focus?.();                       // в том же касании: iOS откроет клавиатуру
      next.animate([{ transform: `translateX(${dir * 44}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 440, easing: EO });
      if (prev) {
        prev.style.pointerEvents = 'none';
        prev.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${-dir * 44}px)`, opacity: 0 }], { duration: 220, easing: 'ease-in', fill: 'forwards' }).finished.then(() => prev.remove()).catch(() => prev.remove());
      }
      next._enter?.();
    }
    function openFlow(btn) {
      haptic('medium');
      const r = btn.getBoundingClientRect(), R = root.getBoundingClientRect();
      const sx = r.width / R.width, sy = r.height / R.height, tx = r.left - R.left, ty = r.top - R.top;
      grow.style.display = 'block';
      grow.animate([{ transform: `translate(${tx}px,${ty}px) scale(${sx},${sy})`, opacity: 1 }, { opacity: 1, offset: .55 }, { transform: 'none', opacity: 0 }], { duration: 560, easing: ES, fill: 'forwards' })
        .finished.then(() => { grow.style.display = ''; }).catch(() => {});
      flow.classList.add('is-on');
      flow.animate([{ opacity: 0 }, { opacity: 0, offset: .35 }, { opacity: 1 }], { duration: 560, easing: 'linear' });
      cover.animate([{ transform: 'none' }, { transform: 'scale(.94)' }], { duration: 560, easing: ES, fill: 'forwards' });
      cover.style.pointerEvents = 'none';
      show('phone', 1);
      pushStep();
    }
    function closeFlow() {
      clearTimers();
      $('input', flow)?.blur();
      flow.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.97)' }], { duration: 300, easing: ES }).finished.then(() => {
        flow.classList.remove('is-on'); cur?.remove(); cur = null; S.step = 'cover';
      }).catch(() => {});
      cover.animate([{ transform: 'scale(.94)' }, { transform: 'none' }], { duration: 440, easing: EO, fill: 'forwards' });
      cover.style.pointerEvents = '';
    }
    const PREV = { phone: 'cover', code: 'phone', name: 'phone', halls: 'name' };
    const nativeBack = () => { if (!PREV[S.step]) return false; stepBack(); return true; };   // системное «назад» в APK
    backHooks.push(nativeBack);
    function stepBack() {
      const to = PREV[S.step]; if (!to) return;
      haptic('light');
      if (to === 'cover') closeFlow(); else show(to, -1, { focus: false });
    }

    /* «назад» браузера и Android внутри входа — на шаг назад; после входа лишних записей в истории не остаётся */
    function pushStep() { if (!useHist) return; history.pushState({ atlStart: ++S.depth }, ''); }
    function popStep() { if (useHist && S.depth > 0) history.back(); else stepBack(); }   // popstate сам сделает шаг назад
    const onPop = () => {
      if (ignorePop > 0) { ignorePop--; return; }
      S.depth = Math.max(0, S.depth - 1);
      stepBack();
    };
    if (useHist) window.addEventListener('popstate', onPop);
    const goForward = name => { show(name, 1); pushStep(); };
    function go(name) {
      if (name === 'name' && S.step === 'code') {   // код подтверждён: шаг кода заменяет запись в истории
        show('name', 1);
        if (useHist) history.replaceState({ atlStart: S.depth }, '');
        return;
      }
      goForward(name);
    }

    /* жест от левого края — тоже шаг назад */
    (() => {
      const edge = $('.st-edge', root); let x0 = 0, on = false;
      edge.addEventListener('pointerdown', e => { if (S.step === 'cover') return; on = true; x0 = e.clientX; edge.setPointerCapture(e.pointerId); if (cur) cur.style.transition = 'none'; });
      edge.addEventListener('pointermove', e => { if (on && cur) cur.style.transform = `translateX(${Math.max(0, e.clientX - x0) * .5}px)`; });
      const end = e => { if (!on) return; on = false; const dx = (e.clientX || x0) - x0; if (cur) { cur.style.transform = ''; } if (dx > 70) popStep(); };
      edge.addEventListener('pointerup', end); edge.addEventListener('pointercancel', end);
    })();

    async function finish(btn) {
      haptic('success');
      btn.disabled = true;
      $('input', flow)?.blur();
      clearTimers();
      store.set(s => { s.clubId = S.clubId; });
      signIn({ name: S.name || 'Гость', phone: phoneText(S.phone), side: S.side || 'men' });
      if (useHist && S.depth > 0) { ignorePop++; history.go(-S.depth); S.depth = 0; }
      window.removeEventListener('popstate', onPop);
      { const i = backHooks.indexOf(nativeBack); if (i >= 0) backHooks.splice(i, 1); }
      vv?.removeEventListener('resize', fit); vv?.removeEventListener('scroll', fit);
      await wait(60);
      const stage = $('#stage');
      stage?.animate([{ transform: 'scale(.92)', opacity: .4 }, { transform: 'none', opacity: 1 }], { duration: 720, easing: EO });
      root.animate([{ transform: 'none' }, { transform: 'translateY(-100%)' }], { duration: 620, easing: ES, fill: 'forwards' })
        .finished.then(() => { root.remove(); resolve(); }).catch(() => { root.remove(); resolve(); });
    }

    bind(root, {
      go: btn => openFlow(btn),
      back: () => popStep(),
      sendCode: () => { if (S.phone.length === 10) { haptic('medium'); go('code'); } },
      editPhone: () => popStep(),
      toHalls: () => { if (S.name.length >= 2) { haptic('medium'); $('input', flow)?.blur(); go('halls'); } },
      side: b => { if (S.side !== b.dataset.id) { S.side = b.dataset.id; haptic('select'); cur?._repaint?.(); } },
      club: b => { if (S.clubId !== b.dataset.id) { S.clubId = b.dataset.id; haptic('select'); cur?._repaint?.(); } },
      finish: b => finish(b),
    });
  });
}
