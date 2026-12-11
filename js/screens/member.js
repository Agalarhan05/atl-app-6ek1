// Абонемент: экран, заморозка и разморозка самому, гостевой визит для друга.
import { html, raw, icon, bind, photo, $, $$, defineScreen, nav, page, rise, openSheet, confirmSheet, toast, haptic, odometer,
  nPlural, plural, DAYS, fmtDate, weekday, iso, toDate, addDays, daysBetween, cap, clamp, money } from '../ui.js';
import { DATA, store, side, sideWord, club, myClub, membership, freeze, unfreeze, addGuest, cancelGuest, priceFrom,
  clubHero, dayOwner, today } from '../model.js';
import { openBuy } from './buy.js';

const NB = ' ';
const dayN = n => nPlural(n, DAYS);
const yearIf = d => ({ year: toDate(d).getFullYear() !== new Date().getFullYear() });
const dLong = d => fmtDate(d, yearIf(d));
const dFull = d => fmtDate(d, { year: true });
const visitsW = ['визит', 'визита', 'визитов'];
const humanLog = s => s.replace(/на (\d+) дн\./, (_, n) => 'на ' + dayN(+n));
/** «с 7 по 16 декабря» — to у модели не включительно */
const span = (from, to) => {
  const a = toDate(from), b = addDays(to, -1);
  return a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear() ? `с ${a.getDate()} по ${fmtDate(b)}` : `с ${fmtDate(a)} по ${fmtDate(b)}`;
};

/* смена текста «перекручиванием»: старое уходит вверх, новое приходит снизу (или наоборот) */
function roll(el, text, dir = 1) {
  if (el.dataset.v === text) return;
  const first = el.dataset.v == null;
  el.dataset.v = text;
  const nu = document.createElement('span'); nu.textContent = text;
  const old = $('span', el);
  el.appendChild(nu);
  if (first || !old) { old?.remove(); return; }
  old.style.position = 'absolute'; old.style.left = '0'; old.style.top = '0';
  const o = { duration: 420, easing: 'cubic-bezier(.16,1,.3,1)' };
  old.animate([{ transform: 'none', opacity: 1 }, { transform: `translateY(${-70 * dir}%)`, opacity: 0 }], o).finished.then(() => old.remove()).catch(() => old.remove());
  nu.animate([{ transform: `translateY(${70 * dir}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], o);
}

/* лента дат на n дней: [{date, label, off}] → кнопки */
function dateStrip(days, picked) {
  return html`<div class="ds">${days.map(d => html`<button class="ds-d ${d.date === picked ? 'is-on' : ''} ${d.off ? 'is-off' : ''}" data-date="${d.date}" ${d.off ? raw('disabled') : ''}>
    <span class="ds-w">${d.top}</span><span class="ds-n t-num">${toDate(d.date).getDate()}</span><span class="ds-m">${d.bot}</span></button>`)}</div>`;
}
const stripDays = (n, fn = () => false) => Array.from({ length: n }, (_, i) => {
  const date = iso(addDays(new Date(), i));
  return { date, top: weekday(date, true), bot: fmtDate(date, { short: true }).split(NB)[1], off: fn(date) };
});
function wireStrip(el, onPick) {
  el.addEventListener('click', e => {
    const b = e.target.closest('.ds-d'); if (!b || b.disabled || b.classList.contains('is-on')) return;
    $$('.ds-d', el).forEach(x => x.classList.toggle('is-on', x === b));
    haptic('select'); onPick(b.dataset.date);
  });
}

/* ═════════════ экран «Абонемент» ═════════════ */
let lastLeft = null, drawn = false;

function bigCard(m) {
  const tag = m.state === 'frozen' ? 'Заморожен' : m.state === 'planned' ? 'Ещё не начался' : m.state === 'soon' ? 'Скоро закончится' : m.state === 'expired' ? 'Закончился' : m.hall?.kind && !m.club.sharedHall ? cap(sideWord(m.hall.kind, 'adj')) + ' зал' : 'Абонемент';
  const el = html`<div class="mcard mb-card cut is-${m.state}">
    <span class="mcard-top"><span>${m.club.short}</span><span>${tag}</span></span>
    <span class="mcard-num"><b class="t-num" data-odo></b><span>${plural(m.left, DAYS)}<br>${m.left % 10 === 1 && m.left % 100 !== 11 ? 'остался' : 'осталось'}</span></span>
    <span class="mcard-bot"><span>${m.title}</span><span>до ${dFull(m.end)}</span></span>
  </div>`;
  const o = $('[data-odo]', el);
  if (lastLeft == null) odometer(o, String(m.left), { from0: true, dur: 900 });
  else { odometer(o, String(lastLeft)); if (lastLeft !== m.left) requestAnimationFrame(() => requestAnimationFrame(() => odometer(o, String(m.left)))); }
  lastLeft = m.left;
  return el;
}

/** Отрезки заморозки на сроке: прошлые — из журнала, текущая или будущая — из m.frozen */
function freezeSpans(m) {
  const out = [], log = m.log || [];
  log.forEach((l, i) => {
    const k = /Заморозка на (\d+)/.exec(l.what); if (!k) return;
    let days = +k[1];
    const un = log.slice(i + 1).find(x => x.what === 'Разморозка');
    if (un) days = Math.min(days, Math.max(0, daysBetween(l.t, un.t)));
    else if (m.frozen && days === m.frozen.days && l.t <= m.frozen.from && daysBetween(l.t, m.frozen.from) <= 14) return;   // это текущая
    if (days > 0) out.push({ from: l.t, days });
  });
  if (m.frozen) out.push({ from: m.frozen.from, days: m.frozen.days, now: true });
  return out;
}
function timeline(m) {
  const total = Math.max(1, daysBetween(m.start, m.end)), pos = d => clamp(daysBetween(m.start, d) / total, 0, 1);
  const t = clamp(pos(today()), 0, 1);
  const spans = freezeSpans(m);
  const head = m.state === 'planned' ? `Начнётся ${dLong(m.start)}` : m.state === 'expired' ? `Закончился ${dLong(m.end)}` : daysBetween(m.start, today()) <= 0 ? 'Начался сегодня' : `Прошло ${dayN(daysBetween(m.start, today()))}`;
  const el = html`<section class="sec mb-tl rise">
    <div class="sec-h"><h2>Срок</h2><span class="t-sub">${head}</span></div>
    <div class="tl">
      <div class="tl-now" style="left:${(t * 100).toFixed(2)}%"><span class="${t > .8 ? 'is-r' : t < .2 ? 'is-l' : ''}">Сегодня</span></div>
      <div class="tl-bar">
        <i class="tl-past" style="transform:scaleX(${t})"></i>
        ${spans.map(s => html`<i class="tl-fz ${s.now ? 'is-now' : ''}" style="left:${(pos(s.from) * 100).toFixed(2)}%;width:${Math.max(.8, s.days / total * 100).toFixed(2)}%"></i>`)}
      </div>
      <div class="tl-dates"><span><b>${fmtDate(m.start, { short: true })}</b> ${toDate(m.start).getFullYear()}<br>куплен</span><span><b>${fmtDate(m.end, { short: true })}</b> ${toDate(m.end).getFullYear()}<br>${m.state === 'expired' ? 'закончился' : 'закончится'}</span></div>
    </div>
    ${spans.length ? html`<div class="tl-key"><i></i>${spans.length === 1 ? `Заморозка на ${dayN(spans[0].days)} сдвинула конец срока` : `Заморозки на ${dayN(spans.reduce((a, s) => a + s.days, 0))} сдвинули конец срока`}</div>` : ''}
  </section>`;
  if (!drawn) {
    const bar = $('.tl-bar', el), now = $('.tl-now', el);
    bar.classList.add('is-draw'); now.classList.add('is-draw');
    requestAnimationFrame(() => requestAnimationFrame(() => { bar.classList.remove('is-draw'); now.classList.remove('is-draw'); }));
  }
  return el;
}

function stock(m) {
  const fT = m.freezeTotal || 0, gT = m.guestTotal || 0, cT = m.cocktailsTotal ?? (m.months >= 3 ? m.months : 0);
  const line = (act, t, left, tot, sub) => html`<button class="row mb-st" data-act="${act}">
    <span class="row-main"><span class="mb-st-h"><span class="row-t">${t}</span><span class="mb-st-v t-num"><b>${left}</b> из ${tot}</span></span>
      <span class="meter"><i data-sx="${tot ? left / tot : 0}"></i></span>${sub ? html`<span class="row-s wrap-ok">${sub}</span>` : ''}</span>
    <span class="row-end">${icon('chev')}</span></button>`;
  const rows = [];
  if (fT) rows.push(line('freeze', 'Дни заморозки', m.freezeLeft, fT, m.state === 'frozen' ? `Сейчас заморожен ${span(m.frozen.from, m.frozen.to)}` : m.freezePlanned ? `Заморозка ${span(m.frozen.from, m.frozen.to)}` : m.freezeLeft ? '' : 'Запас пополнится при продлении'));
  else rows.push(html`<button class="row" data-act="freeze"><span class="row-main"><span class="row-t">Заморозка</span><span class="row-s wrap-ok">В абонементе на ${nPlural(m.months, ['месяц', 'месяца', 'месяцев'])} заморозки нет</span></span><span class="row-end">${icon('chev')}</span></button>`);
  if (gT) rows.push(line('guest', 'Гостевые визиты', m.guestLeft, gT, ''));
  if (cT) rows.push(line('cocktails', 'Бонусные коктейли', m.cocktailsLeft, cT, ''));
  const el = html`<section class="sec rise"><div class="sec-h"><h2>Осталось</h2></div><div class="rows mb-rows">${rows}</div></section>`;
  const fill = () => $$('[data-sx]', el).forEach(i => { i.style.transform = `scaleX(${i.dataset.sx})`; });
  if (drawn) { $$('[data-sx]', el).forEach(i => { i.style.transition = 'none'; }); fill(); }
  else setTimeout(fill, 260);
  return el;
}

function actionRows(m) {
  const fz = m.frozen ? (m.frozenNow ? ['Разморозить', 'Неиспользованные дни вернутся в запас'] : ['Отменить заморозку', `Заморозка ${span(m.frozen.from, m.frozen.to)}`]) : ['Заморозить', m.freezeLeft ? `Можно до ${dayN(m.freezeLeft)}` : 'Запас заморозки закончился'];
  const r = (act, ic, t, s) => html`<button class="row" data-act="${act}"><span class="mb-ic">${icon(ic)}</span><span class="row-main"><span class="row-t">${t}</span>${s ? html`<span class="row-s">${s}</span>` : ''}</span><span class="row-end">${icon('chev')}</span></button>`;
  return html`<section class="sec rise"><div class="sec-h"><h2>Действия</h2></div><div class="rows">
    ${r('renew', 'card', 'Продлить', m.state === 'soon' || m.state === 'expired' ? 'Новый срок прибавится к текущему' : 'Новый срок начнётся после текущего')}
    ${r('freeze', 'snow', fz[0], fz[1])}
    ${r('guest', 'ticket', 'Пригласить гостя', m.guestLeft ? `Осталось ${nPlural(m.guestLeft, visitsW)}` : 'Визитов не осталось')}
    ${r('payments', 'receipt', 'Платежи и чеки', '')}
  </div></section>`;
}

/* короткое имя пункта: без пояснений после двоеточия, тире и скобки */
const shortName = t => t.split(/: | — | \(/)[0];
function included(m) {
  const sd = m.hall?.kind === 'women' || m.hall?.kind === 'men' ? m.hall.kind : side();
  const list = (DATA.INCLUDED.byClub[m.clubId]?.inMembership || []).filter(x => (x.side === 'both' || x.side === sd) && !(sd === 'men' && /только для женщин/i.test(x.name))).map(x => shortName(x.name));
  if (!list.length) return '';
  const SHOW = 8, rest = list.length - SHOW;
  const li = t => html`<li>${icon('check')}<span>${t}</span></li>`;
  const el = html`<section class="sec rise"><div class="sec-h"><h2>Что входит</h2></div>
    <ul class="mb-inc">${list.slice(0, SHOW).map(li)}</ul>
    ${rest > 0 ? html`<button class="more mb-inc-more" data-more>Ещё ${rest}</button>` : ''}
  </section>`;
  $('[data-more]', el)?.addEventListener('click', e => { haptic('light'); $('.mb-inc', el).append(...list.slice(SHOW).map(li)); e.currentTarget.remove(); });
  return el;
}

function history(m) {
  const log = [...(m.log || [])].reverse();
  if (!log.length) return '';
  const when = d => { const n = daysBetween(d, today()); return n === 0 ? 'Сегодня' : n === 1 ? 'Вчера' : cap(dLong(d)); };
  return html`<section class="sec rise"><div class="sec-h"><h2>История</h2></div><div class="rows mb-log">
    ${log.map(l => html`<div class="row"><span class="row-main"><span class="row-t">${humanLog(l.what)}</span></span><span class="row-end">${when(l.t)}</span></div>`)}
  </div></section>`;
}

function emptyScreen() {
  const c = myClub(), pf = priceFrom(c.id);
  const body = html`<div class="mb-empty">
    ${photo(clubHero(c.id), { cls: 'mb-hero', shade: 'low' })}
    <div class="empty rise"><h3>Абонемента пока нет</h3>
      <p>${pf ? `В ${c.short === 'Бейбулатова' ? 'клубе на Бейбулатова' : `«${c.short}»`} абонемент стоит от ${money(pf.perMonth)} в месяц, если брать на год. ` : ''}Оплата здесь же, карта появится сразу. Заморозить абонемент и пригласить друга можно будет самому.</p></div>
  </div>`;
  const foot = html`<button class="btn y" data-act="buy">Выбрать абонемент</button>`;
  const el = page({ title: 'Абонемент', body, foot });
  bind(el, { buy: b => openBuy({}, b) });
  return rise(el);
}

defineScreen('membership', {
  live: true,
  render() {
    const m = membership();
    if (!m) { lastLeft = null; return emptyScreen(); }
    const body = html`<div class="mb">
      <div class="wrap rise">${bigCard(m)}</div>
      ${timeline(m)}
      ${stock(m)}
      ${actionRows(m)}
      ${included(m)}
      ${history(m)}
      <div class="sp32"></div>
    </div>`;
    const foot = m.state === 'soon' || m.state === 'expired' ? html`<button class="btn y" data-act="renew">Продлить абонемент</button>`
      : m.state === 'frozen' ? html`<button class="btn y" data-act="freeze">Разморозить</button>` : null;
    const el = page({ title: 'Абонемент', body, foot });
    bind(el, {
      renew: b => openBuy({ renew: true }, b),
      freeze: () => openFreeze(),
      guest: () => openGuest(),
      cocktails: () => openCocktails(),
      payments: b => nav.push('payments', {}, { from: b }),
    });
    if (!drawn) rise(el); else $$('.rise', el).forEach(x => x.classList.add('is-in'));
    drawn = true;
    return el;
  },
  onClose() { drawn = false; lastLeft = null; },
});

function openCocktails() {
  const m = membership();
  const body = html`<div class="sheet-body pad mb-ck">
    <div class="mb-ck-n"><b class="t-num">${m?.cocktailsLeft ?? 0}</b><span>${plural(m?.cocktailsLeft ?? 0, ['коктейль', 'коктейля', 'коктейлей'])}<br>${(m?.cocktailsLeft ?? 0) % 10 === 1 && (m?.cocktailsLeft ?? 0) % 100 !== 11 ? 'остался' : 'осталось'}</span></div>
    <p>Коктейли по абонементу выдают в баре клуба. Сколько осталось, видно здесь.</p>
    <p class="mute">${DATA.INCLUDED.bonuses?.cocktails || ''}</p>
  </div>`;
  const foot = html`<button class="btn line">Понятно</button>`;
  const s = openSheet({ title: 'Бонусные коктейли', body, foot });
  foot.addEventListener('click', () => s.close());
}

/* ═════════════ заморозка ═════════════ */
export function openFreeze() {
  const body = html`<div class="fz"></div>`, foot = html`<div class="fz-foot"></div>`;
  const s = openSheet({ title: 'Заморозка', body, foot });
  const setTitle = t => { const h = $('.sheet-title', s.el); if (h) h.textContent = t; };
  const go = (fn, ...a) => { s.close(); setTimeout(() => fn(...a), 60); };

  function render() {
    const m = membership();
    body.replaceChildren(); foot.replaceChildren();
    if (!m) return cant('Заморозка появится вместе с абонементом', 'Заморозить абонемент можно самому, здесь же, без звонка в клуб. В абонементах от трёх месяцев есть запас дней заморозки.', 'Выбрать абонемент', () => go(openBuy, {}));
    if (m.frozen) return frozenView(m);
    if (m.state === 'expired') return cant('Абонемент закончился', 'Заморозить можно только действующий абонемент. После продления запас заморозки придёт вместе с новым сроком.', 'Продлить абонемент', () => go(openBuy, { renew: true }));
    if (!m.freezeTotal) return cant(`В абонементе на ${nPlural(m.months, ['месяц', 'месяца', 'месяцев'])} заморозки нет`, 'Заморозка есть в абонементах от трёх месяцев: две недели на 3 месяца, месяц на полгода, два месяца на год. При продлении можно выбрать срок подлиннее.', 'Продлить абонемент', () => go(openBuy, { renew: true }));
    if (!m.freezeLeft) return cant('Дни заморозки закончились', `Все ${dayN(m.freezeTotal)} заморозки уже использованы. Запас обновится, когда вы продлите абонемент.`, 'Продлить абонемент', () => go(openBuy, { renew: true }));
    pickView(m);
  }

  function cant(title, text, btn, fn) {
    setTitle('Заморозка');
    body.append(html`<div class="sheet-body pad fz-cant"><div class="fz-ic">${icon('snow')}</div><h3 class="t-title">${title}</h3><p>${text}</p></div>`);
    const b = html`<button class="btn y">${btn}</button>`; b.addEventListener('click', () => { haptic('medium'); fn(); }); foot.append(b);
  }

  function pickView(m) {
    setTitle('Заморозить абонемент');
    const max = m.freezeLeft;
    let from = today(), days = Math.min(7, max);
    const v = html`<div class="sheet-body fz-pick">
      <div class="fz-l wrap">С какого дня</div>
      ${dateStrip(stripDays(14), from)}
      <div class="fz-l wrap">На сколько дней</div>
      <div class="fz-cnt wrap">
        <button class="fz-pm" data-d="-1" aria-label="Меньше">${icon('minus')}</button>
        <div class="fz-big"><b class="t-num" data-days></b><span data-dw></span></div>
        <button class="fz-pm" data-d="1" aria-label="Больше">${icon('plus')}</button>
      </div>
      <div class="chips fz-q">${[...new Set([7, 14, 30].filter(n => n < max).concat(max))].map(n => html`<button class="chip" data-q="${n}">${n === max ? `все ${n}` : n}</button>`)}</div>
      <div class="fz-res wrap">
        <div class="fz-res-l">Абонемент закончится</div>
        <div class="fz-date t-num" data-end></div>
        <div class="fz-was">вместо ${dLong(m.end)}</div>
        <div class="fz-lines">
          <div><span>Останется дней заморозки</span><b class="t-num" data-left></b></div>
          <div><span>Последний день заморозки</span><b data-last></b></div>
        </div>
        <p class="fz-note">Разморозить можно в любой день, неиспользованные дни вернутся в запас.</p>
      </div>
    </div>`;
    const btn = html`<button class="btn y" data-go></button>`;
    body.append(v); foot.append(btn);
    const $d = $('[data-days]', v), $dw = $('[data-dw]', v), $end = $('[data-end]', v), $left = $('[data-left]', v), $last = $('[data-last]', v);
    let prevEnd = null, first = true;
    const upd = () => {
      if (first) odometer($d, String(days), { from0: true }); else odometer($d, String(days));
      $dw.textContent = plural(days, DAYS);
      const end = iso(addDays(m.end, days));
      roll($end, dFull(end), prevEnd && end < prevEnd ? -1 : 1); prevEnd = end;
      odometer($left, String(max - days));
      $last.textContent = dLong(addDays(from, days - 1));
      $$('.chip', v).forEach(c => c.classList.toggle('is-on', +c.dataset.q === days));
      $$('.fz-pm', v).forEach(b => b.classList.toggle('is-off', (+b.dataset.d < 0 && days <= 1) || (+b.dataset.d > 0 && days >= max)));
      btn.textContent = `Заморозить на ${dayN(days)} с ${fmtDate(from)}`;
      first = false;
    };
    upd();
    wireStrip($('.ds', v), d => { from = d; upd(); });
    $('.fz-q', v).addEventListener('click', e => { const c = e.target.closest('.chip'); if (!c || +c.dataset.q === days) return; days = +c.dataset.q; haptic('select'); upd(); });
    // − и +: шаг по касанию, удержание ускоряет
    $$('.fz-pm', v).forEach(b => {
      let t = null, n = 0;
      const step = () => { const nd = clamp(days + +b.dataset.d, 1, max); if (nd === days) { stop(); return; } days = nd; haptic('select'); upd(); };
      const stop = () => { clearTimeout(t); t = null; };
      const loop = () => { step(); n++; t = setTimeout(loop, n < 4 ? 150 : n < 12 ? 80 : 40); };
      b.addEventListener('pointerdown', e => { e.preventDefault(); n = 0; step(); t = setTimeout(loop, 380); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(k => b.addEventListener(k, stop));
    });
    btn.addEventListener('click', () => {
      freeze({ from, days }); haptic('success');
      doneView(membership(), from, days, m.end);
    });
  }

  function doneView(m, from, days, oldEnd) {
    const now = from === today();
    setTitle(now ? 'Абонемент заморожен' : 'Заморозка запланирована');
    body.replaceChildren(); foot.replaceChildren();
    const v = html`<div class="sheet-body pad fz-done">
      <div class="fz-ok">${icon('check')}</div>
      <div class="fz-span t-display">${cap(span(m.frozen.from, m.frozen.to))}</div>
      <div class="fz-lines">
        <div><span>Абонемент закончится</span><b>${dFull(m.end)}</b></div>
        <div><span>Было</span><b class="mute">${dFull(oldEnd)}</b></div>
        <div><span>Осталось дней заморозки</span><b class="t-num">${m.freezeLeft}</b></div>
      </div>
      <p class="fz-note">${now ? 'Пропуск на эти дни не действует. ' : ''}Разморозить можно в любой день, неиспользованные дни вернутся в запас.</p>
    </div>`;
    body.append(v);
    $('.fz-ok', v).animate([{ transform: 'scale(.4)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.16,1,.3,1)' });
    rise(v);
    const b = html`<button class="btn y">Готово</button>`; b.addEventListener('click', () => s.close()); foot.append(b);
  }

  function frozenView(m) {
    const fr = m.frozen, now = m.frozenNow;
    setTitle(now ? 'Абонемент заморожен' : 'Заморозка запланирована');
    const passed = now ? clamp(daysBetween(fr.from, today()), 0, fr.days) : 0, rest = fr.days - passed;
    const newEnd = iso(addDays(m.end, -rest));
    const v = html`<div class="sheet-body pad fz-fr">
      <div class="fz-span t-display">${cap(span(fr.from, fr.to))}</div>
      ${now ? html`<div class="fz-prog"><div class="fz-prog-h"><span>Прошло ${dayN(passed)}</span><span>осталось ${dayN(rest)}</span></div><span class="meter fz-meter"><i></i></span></div>`
        : html`<p class="fz-note">Заморозка начнётся ${dLong(fr.from)}. До этого абонемент работает как обычно.</p>`}
      <div class="fz-lines">
        <div><span>Сейчас абонемент закончится</span><b>${dFull(m.end)}</b></div>
        <div><span>${now ? 'Если разморозить сегодня' : 'Если отменить'}</span><b>${dFull(newEnd)}</b></div>
        <div><span>Вернётся дней заморозки</span><b class="t-num">${rest}</b></div>
      </div>
    </div>`;
    body.append(v);
    const mi = $('.fz-meter>i', v); if (mi) setTimeout(() => { mi.style.transform = `scaleX(${passed / fr.days})`; }, 220);
    const b = html`<button class="btn y">${now ? 'Разморозить сегодня' : 'Отменить заморозку'}</button>`;
    b.addEventListener('click', async () => {
      haptic('medium');
      const ok = await confirmSheet({ title: now ? 'Разморозить абонемент сегодня?' : 'Отменить заморозку?', text: `${cap(dayN(rest))} вернутся в запас заморозки, абонемент закончится ${dFull(newEnd)}.`, ok: now ? 'Разморозить' : 'Отменить заморозку', cancel: 'Оставить' });
      if (!ok) return;
      const n = unfreeze(); haptic('success');
      toast(`Вернули ${dayN(n)} заморозки`);
      render();
    });
    foot.append(b);
  }

  render();
  return s;
}

/* ═════════════ гостевой визит ═════════════ */
const firstName = n => { const w = n.trim().split(/\s+/)[0] || ''; return w.length > 16 ? w.slice(0, 15) + '…' : w; };
function guestDayOff(clubId, date) { const o = dayOwner(clubId, date); return o !== 'both' && o !== side(); }
function qrSvg(text) {
  try {
    const q = window.qrcode(0, 'M'); q.addData(text); q.make();
    const n = q.getModuleCount(); let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    return raw(`<svg class="gt-qr" viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges" aria-label="QR-код"><path d="${d}" fill="currentColor"/></svg>`);
  } catch { return ''; }
}
const inviteText = g => { const c = club(g.clubId); return `${g.name}, приглашаю вас в Atletica. Гостевой визит: ${weekday(g.date)}, ${fmtDate(g.date)}, клуб ${c.name}, ${c.address}. Код ${g.code}, покажите его администратору на стойке.`; };
function ticket(g) {
  const c = club(g.clubId);
  return html`<div class="gt cut">
    <div class="gt-top"><span>Гостевой визит</span><span>Atletica</span></div>
    <div class="gt-name">${g.name}</div>
    <div class="gt-when">${cap(weekday(g.date))}, ${dFull(g.date)}</div>
    <div class="gt-club">${c.name}<br><span>${c.address}</span></div>
    <div class="gt-cut"></div>
    <div class="gt-code">${qrSvg('ATLETICA-GUEST:' + g.code)}<div><span>Код для стойки</span><b class="t-num">${g.code.slice(0, 3)}${NB}${g.code.slice(3)}</b><em>Покажите код администратору</em></div></div>
  </div>`;
}
async function share(g) {
  const text = inviteText(g);
  if (navigator.share) { try { await navigator.share({ title: 'Гостевой визит в Atletica', text }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); }
  catch { const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch { /* нет буфера */ } t.remove(); }
  toast('Текст приглашения скопирован');
}

export function openGuest() {
  const body = html`<div class="gs"></div>`, foot = html`<div class="gs-foot"></div>`;
  const s = openSheet({ title: 'Гостевой визит', body, foot, tall: !!membership()?.guestTotal });
  const st = { name: '', date: null, clubId: membership()?.clubId || myClub().id, shown: null };
  const go = (fn, ...a) => { s.close(); setTimeout(() => fn(...a), 60); };

  function head(m) {
    return html`<div class="gs-head wrap"><div class="gs-n"><b class="t-num" data-gn></b><span>из ${m.guestTotal}</span></div><div class="gs-ht">${plural(m.guestLeft, ['гостевой визит', 'гостевых визита', 'гостевых визитов'])}<br>${m.guestLeft % 10 === 1 && m.guestLeft % 100 !== 11 ? 'остался' : 'осталось'}</div></div>`;
  }
  function list() {
    const gs = store.get().guests || [];
    if (!gs.length) return '';
    const stat = g => g.status === 'used' ? html`<span class="faint">был в клубе</span>` : g.status === 'cancelled' ? html`<span class="faint">отменён</span>` : g.date < today() ? html`<span class="faint">не пришёл</span>` : html`<button class="btn sm line gs-x" data-cancel="${g.id}">Отменить</button>`;
    return html`<section class="gs-list"><div class="sec-h wrap"><h2>Ваши гости</h2></div><div class="rows">${gs.map(g => html`<div class="row ${g.status === 'sent' && g.date >= today() ? 'tap' : ''}" data-open="${g.id}">
      <span class="row-main"><span class="row-t">${g.name}</span><span class="row-s">${cap(weekday(g.date, true))}, ${fmtDate(g.date, yearIf(g.date))} · ${club(g.clubId).short}${g.status === 'sent' && g.date >= today() ? ' · ждём' : ''}</span></span>
      <span class="row-end">${stat(g)}</span></div>`)}</div></section>`;
  }
  function wireList(root) {
    root.addEventListener('click', async e => {
      const x = e.target.closest('[data-cancel]');
      if (x) {
        e.stopPropagation();
        const g = store.get().guests.find(z => z.id === x.dataset.cancel);
        const ok = await confirmSheet({ title: `Отменить визит ${g.name}?`, text: 'Билет перестанет действовать, визит вернётся в ваш запас.', ok: 'Отменить визит', cancel: 'Оставить', danger: true });
        if (!ok) return;
        cancelGuest(g.id); haptic('success'); toast('Визит вернулся в запас');
        if (st.shown === g.id) st.shown = null;
        render(); return;
      }
      const r = e.target.closest('.row.tap[data-open]');
      if (r) { haptic('light'); st.shown = r.dataset.open; render(true); }
    });
  }

  function render(fresh = false) {
    const m = membership();
    body.replaceChildren(); foot.replaceChildren();
    if (!m || !m.guestTotal) {
      const v = html`<div class="gs-wrap"><div class="sheet-body pad fz-cant"><div class="fz-ic">${icon('ticket')}</div>
        <h3 class="t-title">${m ? `В абонементе на ${nPlural(m.months, ['месяц', 'месяца', 'месяцев'])} гостевых визитов нет` : 'Гостевые визиты приходят с абонементом'}</h3>
        <p>В абонементах от трёх месяцев столько гостевых визитов, сколько месяцев: друг приходит по именному билету, вы оформляете его здесь за полминуты.</p></div>${list()}</div>`;
      body.append(v); wireList(v);
      const b = html`<button class="btn y">${m ? 'Продлить абонемент' : 'Выбрать абонемент'}</button>`;
      b.addEventListener('click', () => { haptic('medium'); go(openBuy, m ? { renew: true } : {}); }); foot.append(b);
      return;
    }
    const shown = st.shown && store.get().guests.find(g => g.id === st.shown && g.status === 'sent');
    if (shown) return ticketView(m, shown, fresh);
    if (!m.guestLeft) {
      const v = html`<div class="gs-wrap">${head(m)}<div class="sheet-body pad fz-cant"><h3 class="t-title">Все визиты уже отданы</h3><p>Все ${nPlural(m.guestTotal, visitsW)} по абонементу уже у ваших гостей. Новые визиты придут, когда вы продлите абонемент. Если отменить визит, который ещё не состоялся, он вернётся.</p></div>${list()}</div>`;
      body.append(v); wireList(v); odometer($('[data-gn]', v), String(m.guestLeft));
      const b = html`<button class="btn y">Продлить абонемент</button>`; b.addEventListener('click', () => go(openBuy, { renew: true })); foot.append(b);
      return;
    }
    formView(m);
  }

  function formView(m) {
    const days = () => stripDays(14, d => guestDayOff(st.clubId, d));
    const okDate = () => { const ds = days(); if (!st.date || ds.find(d => d.date === st.date)?.off) st.date = ds.find(d => !d.off)?.date; };
    okDate();
    const v = html`<div class="gs-wrap">
      ${head(m)}
      <div class="gs-form">
        <label class="field wrap"><span class="field-l">Как зовут друга</span><input class="input" data-name maxlength="40" autocomplete="off" autocapitalize="words" enterkeyhint="done" placeholder="Имя" value="${st.name}"></label>
        <div class="fz-l wrap">День визита</div>
        <div data-strip></div>
        <div class="gs-hint wrap" data-hint></div>
        <div class="fz-l wrap">Клуб</div>
        <div class="chips gs-clubs">${DATA.CLUBS.map(c => html`<button class="chip ${c.id === st.clubId ? 'is-on' : ''}" data-club="${c.id}">${c.short}</button>`)}</div>
      </div>
      ${list()}
    </div>`;
    body.append(v); wireList(v);
    odometer($('[data-gn]', v), String(m.guestLeft), { from0: true });
    const inp = $('[data-name]', v), btn = html`<button class="btn y gs-go"></button>`;
    foot.append(btn);
    const setBtn = () => { const f = firstName(st.name); btn.textContent = f ? `Создать билет на имя ${f}` : 'Создать билет'; btn.classList.toggle('is-off', !f); };
    const strip = () => {
      const holder = $('[data-strip]', v), el = dateStrip(days(), st.date);
      holder.replaceChildren(el); wireStrip(el, d => { st.date = d; });
      const c = club(st.clubId);
      $('[data-hint]', v).textContent = c.sharedHall ? `В «${c.short}» один зал: ${sideWord(side(), 'adj')} день ${side() === 'men' ? 'в пн, ср, пт и вс' : 'во вт, чт и сб'}. Другие дни недоступны.` : '';
    };
    strip(); setBtn();
    inp.addEventListener('input', () => { st.name = inp.value; setBtn(); });
    inp.addEventListener('focus', () => setTimeout(() => inp.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300));
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
    $('.gs-clubs', v).addEventListener('click', e => {
      const c = e.target.closest('[data-club]'); if (!c || c.dataset.club === st.clubId) return;
      st.clubId = c.dataset.club; haptic('select');
      $$('[data-club]', v).forEach(x => x.classList.toggle('is-on', x === c));
      okDate(); strip();
    });
    btn.addEventListener('click', () => {
      const name = st.name.trim().replace(/\s+/g, ' ');
      if (!name) { inp.focus(); return; }
      const g = addGuest({ name, date: st.date, clubId: st.clubId });
      if (!g) return;
      haptic('success');
      st.name = ''; st.shown = g.id;
      render(true);
    });
  }

  function ticketView(m, g, fresh) {
    const v = html`<div class="gs-wrap">
      <div class="gs-tk wrap">${ticket(g)}</div>
      <p class="gs-tk-note wrap">Отправьте билет другу ссылкой или покажите ему код. Билет действует только в выбранный день.</p>
      <div class="wrap gs-more"><button class="btn ghost" data-new>${m.guestLeft ? 'Пригласить ещё одного гостя' : 'Визитов больше не осталось'}</button></div>
      ${list()}
    </div>`;
    body.append(v); wireList(v);
    const nb = $('[data-new]', v); if (m.guestLeft) nb.addEventListener('click', () => { haptic('light'); st.shown = null; render(); }); else nb.classList.add('is-off');
    if (fresh) {
      const t = $('.gt', v);
      t.animate([{ transform: 'translateY(-46px) scale(.97)', opacity: 0 }, { opacity: 1, offset: .35 }, { transform: 'none', opacity: 1 }], { duration: 760, easing: 'cubic-bezier(.16,1,.3,1)' });
    }
    const row = html`<div class="btn-row"><button class="btn line" data-done>Готово</button><button class="btn y" data-share>${icon('share')}Отправить другу</button></div>`;
    $('[data-share]', row).addEventListener('click', () => { haptic('medium'); share(g); });
    $('[data-done]', row).addEventListener('click', () => s.close());
    foot.append(row);
  }

  render();
  return s;
}
