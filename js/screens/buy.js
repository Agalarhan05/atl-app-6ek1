// Покупка и продление абонемента целиком в приложении: клуб → срок → «потяните, чтобы оплатить» → готовый абонемент и чек.
import { html, raw, icon, bind, $, $$, defineScreen, nav, backHooks, page, openSheet, haptic, odometer, money, num, fmtDate, addDays, iso, toDate, nPlural, DAYS, segmented, toast, wait, cap, weekday, hm, plural } from '../ui.js';
import { DATA, store, side, sideWord, hallLabel, club, myClub, hallOf, tariffsFor, singlesFor, tariff, membership, buy, renew, buySingle, addMonths, today, wdOf, me, includedNames } from '../model.js';
import { openPass } from './pass.js';

const MON = ['месяц', 'месяца', 'месяцев'];
const methodName = id => (id === 'sbp' ? 'СБП' : id === 'card' ? 'Банковская карта' : (c => (c ? `${c.brand} •• ${c.last4}` : 'СБП'))(store.get().cards.find(x => x.id === id)));
const NBSP = '\u00A0';
const lowerList = a => a.map((x, i) => (i ? x.charAt(0).toLowerCase() + x.slice(1) : x)).join(', ');
const isDay = t => /дневн/i.test(t.title);

export function openBuy(params = {}, fromEl) { return nav.push('buy', params, { from: fromEl }); }

defineScreen('buy', {
  render(params) {
    const m = membership(), renewing = !!(params.renew && m);
    const st = { clubId: renewing ? m.clubId : params.clubId || (m ? m.clubId : store.get().clubId), months: params.months || 12, single: !!params.single && !renewing, day: false, start: today() };
    const clubs = DATA.CLUBS;
    const body = html`<div class="buy">
      ${renewing ? html`<p class="page-sub buy-renew">Новый срок начнётся на следующий день после текущего, ${fmtDate(addDays(m.end, 1), { year: true })}. Дни, которые остались, не сгорают.</p>`
        : html`<div class="wrap buy-club">${segmented(clubs.map(c => ({ id: c.id, label: c.short })), st.clubId, id => { st.clubId = id; update(true); })}</div>`}
      <div class="wrap buy-hall" data-hall></div>
      <div class="wrap"><div class="buy-terms" data-terms></div></div>
      <div class="wrap buy-price"><div class="buy-price-l" data-what></div>
        <div class="buy-price-n"><b class="t-num" data-price></b><span>₽</span></div><div class="buy-pm" data-pm></div></div>
      <div class="wrap" data-daywrap></div>
      <div class="rows buy-rows" data-rows></div>
      <div class="wrap buy-single-w" data-singlewrap></div>
      <p class="wrap buy-fine">Цены базовые, без скидок. Оплата в прототипе демонстрационная: деньги не списываются.</p>
    </div>`;
    const foot = html`<button class="btn y" data-pay><span>К оплате</span><span class="btn-sub" data-total></span></button>`;
    const el = page({ title: renewing ? 'Продление' : 'Абонемент', body, foot });
    const pick = () => {
      if (st.single) { const ss = singlesFor(st.clubId), wd = wdOf(new Date()); return ss.find(s => /выходн/i.test(s.priceNote || '') === (wd >= 6)) || ss[0]; }
      const ts = tariffsFor(st.clubId).filter(t => t.months === st.months);
      return ts.find(t => isDay(t) === st.day) || ts[0] || tariffsFor(st.clubId)[0];
    };
    const period = t => (renewing ? { from: iso(addDays(m.end, 1)), to: iso(addMonths(m.end, t.months)) } : { from: st.start, to: iso(addMonths(st.start, t.months)) });
    function update(clubChanged) {
      const c = club(st.clubId), hall = hallOf(st.clubId), all = tariffsFor(st.clubId), terms = [...new Set(all.map(t => t.months))];
      if (!terms.includes(st.months)) st.months = terms[0];
      if (st.day && !all.some(t => t.months === st.months && isDay(t))) st.day = false;
      const t = pick();
      const addr = c.address.replace(/^(ул\.|проспект|пр\.) /, '$1\u00A0');
      $('[data-hall]', body).replaceChildren(html`<span>${c.sharedHall
        ? `${sideWord(side(), 'days')}: ${hall.genderDays.weekdays.map(w => ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'][w - 1]).join(', ')}`
        : `${sideWord(side(), 'hall')}, ${hall.floor}\u00A0этаж, каждый день`}</span><span>${addr}</span>`);
      // сроки
      const box = $('[data-terms]', body);
      if (clubChanged || !box.firstChild) box.replaceChildren(...terms.map(n => html`<button class="buy-term" data-m="${n}"><b class="t-num">${n}</b><span>${plural(n, MON)}</span></button>`));
      $$('.buy-term', box).forEach(b => b.classList.toggle('is-on', !st.single && +b.dataset.m === st.months));
      box.classList.toggle('is-dim', !!st.single);
      // цена
      $('[data-what]', body).textContent = st.single ? `Разовое посещение${t.priceNote ? ' ' + t.priceNote : ''}` : isDay(t) ? 'Дневной абонемент' : '';
      odometer($('[data-price]', body), num(t.price).replace(/ /g, ' '), { dur: 700 });
      $('[data-pm]', body).textContent = st.single ? 'Один вход сегодня, до закрытия клуба' : t.months > 1 ? `Выходит ${money(Math.round(t.price / t.months))} в месяц` : 'Без гостевых визитов и коктейлей';
      $('[data-total]', foot).textContent = money(t.price);
      // дневной
      const hasDay = !st.single && all.some(x => x.months === st.months && isDay(x));
      $('[data-daywrap]', body).replaceChildren(hasDay ? html`<button class="buy-day" data-day><span><b>Дневной</b><em>Посещение до 16:00</em></span><i class="switch ${st.day ? 'is-on' : ''}"></i></button>` : '');
      // что получаете
      const p = st.single ? null : period(t);
      const inc = includedNames(st.clubId), incLine = lowerList(inc.slice(0, 5)) + (inc.length > 5 ? ` и${NBSP}ещё${NBSP}${inc.length - 5}` : '');
      const rows = st.single ? [['Когда', 'Сегодня', ''], ['В клубе', incLine, 'wrap']]
        : [[renewing ? 'Новый срок' : 'Срок', `${fmtDate(p.from, { short: true, year: true })} — ${fmtDate(p.to, { short: true, year: true })}`, renewing ? '' : 'start'],
          ['Заморозка', t.freezeDays ? nPlural(t.freezeDays, DAYS) : 'Не входит', ''],
          ['Гостевые визиты', t.guestVisits ? String(t.guestVisits) : 'Не входят', ''],
          ['Бонусные коктейли', t.cocktails ? String(t.cocktails) : 'Не входят', ''],
          ['В клубе', incLine, 'wrap']];
      $('[data-rows]', body).replaceChildren(...rows.map(([k, v, kind]) => html`<${raw(kind ? 'button' : 'div')} class="row buy-row" ${raw(kind === 'start' ? 'data-start' : kind === 'wrap' ? 'data-inc' : '')}><span class="row-s buy-k">${k}</span><span class="buy-v ${kind === 'wrap' ? 'is-wrap' : ''}">${v}</span>${kind === 'start' ? icon('chev') : ''}</${raw(kind ? 'button' : 'div')}>`));
      // разовое
      const sg = singlesFor(st.clubId);
      $('[data-singlewrap]', body).replaceChildren(!renewing && sg.length ? html`<button class="buy-single ${st.single ? 'is-on' : ''}" data-single><span>Разовое посещение</span><b class="t-num">${money((sg.find(s => /выходн/i.test(s.priceNote || '') === (wdOf(new Date()) >= 6)) || sg[0]).price)}</b></button>` : '');
    }
    body.addEventListener('click', e => {
      const term = e.target.closest('.buy-term'), day = e.target.closest('[data-day]'), single = e.target.closest('[data-single]'), start = e.target.closest('[data-start]');
      if (term) { st.months = +term.dataset.m; st.single = false; haptic('select'); update(); }
      else if (e.target.closest('[data-inc]')) { haptic('light'); openSheet({ title: 'Входит в абонемент', sub: club(st.clubId).short, body: html`<ul class="buy-inc">${includedNames(st.clubId).map(x => html`<li>${icon('check')}<span>${x}</span></li>`)}</ul>` }); }
      else if (day) { st.day = !st.day; haptic('select'); update(); }
      else if (single) { st.single = !st.single; haptic('select'); update(); }
      else if (start) pickStart(st, () => update());
    });
    foot.addEventListener('click', () => {
      haptic('light');
      const t = pick(), c = club(st.clubId), p = st.single ? null : period(t);
      paySheet({
        amount: t.price,
        what: st.single ? `Разовое посещение, ${c.short}` : `${renewing ? 'Продление на' : 'Абонемент на'} ${nPlural(t.months, MON)}${isDay(t) ? ', дневной' : ''}, ${c.short}`,
        sub: st.single ? 'Сегодня' : `до ${fmtDate(p.to, { year: true })}`,
        onPaid: (method, origin) => {
          const before = membership()?.left || 0;
          const payment = st.single ? buySingle({ tariffId: t.id, method }) : renewing ? renew({ tariffId: t.id, method }) : buy({ tariffId: t.id, start: st.start, method });
          celebrate({ payment, single: st.single, renewing, before, origin });
        },
      });
    });
    update(true);
    return el;
  },
});

function pickStart(st, done) {
  const days = Array.from({ length: 30 }, (_, i) => iso(addDays(new Date(), i)));
  const body = html`<div class="start-days">${days.map((d, i) => html`<button class="start-d ${d === st.start ? 'is-on' : ''}" data-d="${d}"><em>${i === 0 ? 'сегодня' : i === 1 ? 'завтра' : weekday(d, true)}</em><b class="t-num">${toDate(d).getDate()}</b><span>${fmtDate(d, { short: true }).split(' ')[1]}</span></button>`)}</div>`;
  const s = openSheet({ title: 'Когда начать', sub: 'Срок абонемента пойдёт с выбранного дня', body });
  body.addEventListener('click', e => { const b = e.target.closest('.start-d'); if (!b) return; st.start = b.dataset.d; haptic('select'); done(); s.close(); });
}

/* ───────── оплата ───────── */
function paySheet({ amount, what, sub, onPaid }) {
  const cards = store.get().cards;
  let method = store.get().payMethod;
  if (method !== 'sbp' && !cards.some(c => c.id === method)) method = 'sbp';
  const body = html`<div class="pay">
    <div class="pay-sum"><b class="t-num">${num(amount)}</b><span>₽</span></div>
    <div class="pay-what">${what}<br><span>${sub}</span></div>
    <div class="rows pay-methods">
      ${[{ id: 'sbp', t: 'СБП', s: 'Подтвердите в приложении банка' }, ...(cards.length ? cards.map(c => ({ id: c.id, t: `${c.brand} •• ${c.last4}`, s: 'Сохранённая карта' })) : [{ id: 'card', t: 'Банковская карта', s: 'Мир, Visa, Mastercard' }])].map(x => html`<button class="row pay-m ${x.id === method ? 'is-on' : ''}" data-m="${x.id}"><span class="row-main"><span class="row-t">${x.t}</span><span class="row-s">${x.s}</span></span><span class="pay-check">${icon('check')}</span></button>`)}
    </div>
    <div class="pay-demo">Демо-оплата. Деньги не списываются</div>
  </div>`;
  const foot = html`<div class="slide"><div class="slide-fill"></div><div class="slide-label">Потяните, чтобы оплатить</div><div class="slide-knob" role="button" aria-label="Оплатить">${icon('arrow')}</div></div>`;
  const s = openSheet({ title: 'Оплата', body, foot });
  body.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b) return; method = b.dataset.m; $$('.pay-m', body).forEach(x => x.classList.toggle('is-on', x === b)); haptic('select'); });
  slider(foot, async () => {
    $('.slide-label', foot).textContent = 'Оплачиваем';
    foot.classList.add('is-busy');
    await wait(1150);
    const r = $('.slide-knob', foot).getBoundingClientRect();
    onPaid(method, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    setTimeout(() => s.close(), 500);
  });
}
function slider(track, onDone) {
  const knob = $('.slide-knob', track), fill = $('.slide-fill', track), label = $('.slide-label', track);
  let x0 = 0, x = 0, max = 1, on = false, done = false, step = 0;
  const set = (v, anim) => { [knob, fill].forEach(n => { n.style.transition = anim ? 'transform 360ms cubic-bezier(.16,1,.3,1)' : 'none'; }); knob.style.transform = `translateX(${v}px)`; fill.style.transform = `scaleX(${(v + knob.offsetWidth) / track.offsetWidth})`; label.style.opacity = String(Math.max(0, 1 - v / (max * .55))); };
  knob.addEventListener('pointerdown', e => { if (done) return; on = true; x0 = e.clientX - x; max = track.offsetWidth - knob.offsetWidth - 8; knob.setPointerCapture(e.pointerId); haptic('light'); });
  knob.addEventListener('pointermove', e => { if (!on) return; x = Math.max(0, Math.min(max, e.clientX - x0)); set(x, false); const s = Math.floor(x / max * 4); if (s !== step) { step = s; haptic('select'); } });
  const end = () => { if (!on) return; on = false; if (x >= max * .88) { done = true; x = max; set(x, true); label.style.opacity = '1'; haptic('medium'); track.classList.add('is-done'); onDone(); } else { x = 0; set(0, true); } };
  knob.addEventListener('pointerup', end); knob.addEventListener('pointercancel', end);
  track.addEventListener('click', e => { if (done || e.target.closest('.slide-knob') || x > 0) return; haptic('light'); knob.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(26px)' }, { transform: 'translateX(0)' }], { duration: 520, easing: 'cubic-bezier(.16,1,.3,1)' }); });
}

/* ───────── момент «готово» ───────── */
function celebrate({ payment, single, renewing, before, origin }) {
  const app = $('#app'), W = app.clientWidth, H = app.clientHeight, ar = app.getBoundingClientRect();
  const m = membership(), ox = origin.x - ar.left, oy = origin.y - ar.top, R = Math.hypot(Math.max(ox, W - ox), Math.max(oy, H - oy));
  const title = single ? 'Посещение оплачено' : renewing ? 'Абонемент продлён' : 'Абонемент готов';
  const el = html`<div class="ok">
    <div class="ok-wipe" style="left:${ox - R}px;top:${oy - R}px;width:${R * 2}px;height:${R * 2}px"></div>
    <div class="ok-mark">${icon('check')}<b>Оплачено</b><span class="t-num">${money(payment.amount)}</span></div>
    <div class="ok-scroll">
      <div class="ok-card cut">
        <div class="ok-in">
          <span class="mcard-top"><span>${single ? club(store.get().flags.single.clubId).short : m.club.short}</span><span>${single ? 'Разовое посещение' : hallLabel(m.clubId)}</span></span>
          <span class="mcard-num"><b class="t-num" data-days></b><span>${single ? 'сегодня' : raw(plural(m.left, DAYS) + '<br>впереди')}</span></span>
          <span class="meter on-y"><i></i></span>
          <span class="mcard-bot"><span>${single ? 'Пропуск уже в приложении' : m.title}</span><span>${single ? '' : 'до ' + fmtDate(m.end, { year: true })}</span></span>
        </div>
      </div>
      <h1 class="ok-title">${title}</h1>
      <p class="ok-sub">${single ? 'Откройте пропуск у турникета. Он действует сегодня до закрытия клуба.' : renewing ? `Новый срок уже прибавлен. ${me()?.name ? me().name + ', х' : 'Х'}орошей тренировки.` : 'Пропуск уже работает, можно идти в зал.'}</p>
      <button class="ok-rc" data-rc><span class="ok-rc-top"><b>Чек № ${payment.receipt}</b><span>${fmtDate(payment.t)}, ${hm(payment.t)}</span></span>
        <span class="ok-rc-row"><span>${payment.title}</span><b class="t-num">${money(payment.amount)}</b></span>
        <span class="ok-rc-row"><span>Способ оплаты</span><b>${methodName(payment.method)}</b></span>
        <span class="ok-rc-demo">Демонстрационный чек: деньги не списаны</span></button>
      ${single || !m ? '' : html`<div class="ok-inc">${[['Заморозка', m.freezeLeft ? nPlural(m.freezeLeft, DAYS) : ''], ['Гостевые визиты', m.guestLeft ? String(m.guestLeft) : ''], ['Бонусные коктейли', m.cocktailsLeft ? String(m.cocktailsLeft) : '']].filter(x => x[1]).map(([k, v]) => html`<div><span>${k}</span><b>${v}</b></div>`)}</div>`}
    </div>
    <div class="ok-foot"><button class="btn y" data-pass>${icon('qr')}Открыть пропуск</button><button class="btn ghost" data-done>Готово</button></div>
  </div>`;
  app.appendChild(el);
  const wipe = $('.ok-wipe', el), mark = $('.ok-mark', el), card = $('.ok-card', el), inner = $('.ok-in', el);
  const E = 'cubic-bezier(.16,1,.3,1)', ES = 'cubic-bezier(.32,.72,0,1)';
  haptic('medium');
  wipe.animate([{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: 560, easing: E, fill: 'forwards' });
  setTimeout(() => { mark.classList.add('is-on'); haptic('success'); }, 300);
  setTimeout(() => {
    nav.home('home');                                   // под заливкой приложение уже вернулось на «Сегодня»
    const r = card.getBoundingClientRect();
    el.classList.add('is-card');
    mark.classList.remove('is-on'); mark.classList.add('is-off');
    card.animate([{ transform: `translate(${ar.left - r.left}px,${ar.top - r.top}px) scale(${W / r.width},${H / r.height})`, clipPath: 'polygon(0 0,100% 0,100% 0,100% 100%,0 100%)' }, { transform: 'none', clipPath: 'polygon(0 0,calc(100% - 18px) 0,100% 18px,100% 100%,0 100%)' }], { duration: 720, easing: ES });
    setTimeout(() => {
      inner.classList.add('is-on');
      odometer($('[data-days]', el), single ? '1' : String(m.left), { from0: !renewing, dur: 1100 });
      if (!single) $('.meter i', el).style.transform = `scaleX(${1 - m.pct})`;
      el.classList.add('is-done');
    }, 380);
  }, 1350);
  const onBack = () => { close(); return true; };
  backHooks.push(onBack);
  const close = after => { const i = backHooks.indexOf(onBack); if (i >= 0) backHooks.splice(i, 1); el.classList.add('is-out'); setTimeout(() => { el.remove(); after?.(); }, 380); };
  $('[data-done]', el).addEventListener('click', () => { haptic('light'); close(); });
  $('[data-pass]', el).addEventListener('click', () => { haptic('medium'); close(() => openPass()); });
  $('[data-rc]', el).addEventListener('click', () => openReceipt(payment.id));
}

/** Чек платежа — лист с «бумагой» */
export function openReceipt(id) {
  const p = store.get().payments.find(x => x.id === id); if (!p) return;
  const body = html`<div class="rc-w"><div class="rc">
    <div class="rc-logo" role="img" aria-label="Atletica"></div>
    <div class="rc-sum"><b class="t-num">${num(p.amount)}</b><span>₽</span></div>
    <div class="rc-t">${p.title}</div>
    <div class="rc-rows">
      ${[['Клуб', p.sub], ['Дата', `${fmtDate(p.t, { year: true })}, ${hm(p.t)}`], ['Способ оплаты', methodName(p.method)], ['Чек', '№ ' + p.receipt], ['Плательщик', me()?.phone || '']].map(([k, v]) => html`<div><span>${k}</span><b>${v}</b></div>`)}
    </div>
    <div class="rc-note">Демонстрационный чек прототипа. В рабочей версии сюда придёт фискальный чек от кассы клуба.</div>
  </div></div>`;
  const foot = html`<button class="btn line">${icon('share')}Отправить чек</button>`;
  const s = openSheet({ title: 'Чек', body, foot });
  foot.addEventListener('click', async () => {
    const text = `Atletica, чек № ${p.receipt}\n${p.title}, ${p.sub}\n${money(p.amount)}, ${fmtDate(p.t, { year: true })}`;
    try { if (navigator.share) await navigator.share({ title: 'Чек Atletica', text }); else { await navigator.clipboard.writeText(text); toast('Текст чека скопирован'); } } catch { /* закрыли окно «Поделиться» */ }
  });
  return s;
}
