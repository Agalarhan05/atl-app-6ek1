// «Сегодня» — главный экран. Выбрано направление «Обложка»: кадр клуба, состояние плакатным набором, под ним лента дня.
// (Сравнивались три направления: «Карта», «Лента дня», «Обложка» — снимки в state/357-app/shots/home-a|b|c.png.)
import { html, raw, icon, bind, defineScreen, nav, $, photo, rise, haptic, cap, weekday, fmtDate, relDay, money, odometer, num, nPlural, DAYS, iso } from '../ui.js';
import { DATA, myClub, side, sideWord, membership, upcoming, priceFrom, clubHero, singlesFor, rhythm, store, wdOf, unfreeze } from '../model.js';
import { dayRibbon, weekStrip, memberCard, weekRhythm, statusWords } from '../widgets.js';
import { openAsk } from './ask.js';
import { openPass } from './pass.js';
import { openBuy } from './buy.js';
import { openFreeze, openGuest } from './member.js';

const hallLine = c => (c.sharedHall ? c.short : `${c.short} · ${sideWord(side(), 'adj')} зал`);
const ASK_EX = ['когда в зале свободно', 'заморозить на неделю', 'привести друга', 'сколько стоит абонемент', 'записаться к тренеру'];

function hero(c, st) {
  return html`<header class="hC-hero">${photo(clubHero(c.id), { cls: 'hC-ph', shade: true })}
    <div class="hC-top"><img class="hC-logo" src="brand/wordmark.svg" alt="Atletica"><button class="ibtn" data-act="ask" aria-label="Спросить клуб">${icon('ask')}</button></div>
    <div class="hC-txt"><button class="hC-club" data-act="club">${hallLine(c)} · ${weekday(new Date())}${icon('chev')}</button>
      <h1 class="t-poster"><span>${st.poster[0]}</span><span class="${st.open ? 'yel' : ''}">${st.poster[1]}</span></h1>
      ${!st.open && st.tail && ((st.shared && !st.mineToday) || (st.openAt && iso(st.openAt) !== iso(new Date()))) ? html`<p class="hC-tail">${cap(st.tail)}</p>` : ''}</div>
  </header>`;
}
function askBar() {
  const el = html`<button class="askbar" data-act="ask">${icon('ask')}<span class="askbar-t">Спросите клуб</span><span class="askbar-ex" data-ex>${ASK_EX[0]}</span></button>`;
  let i = 0; const ex = $('[data-ex]', el);
  const t = setInterval(() => { if (!el.isConnected) return clearInterval(t); i = (i + 1) % ASK_EX.length; ex.classList.add('is-out'); setTimeout(() => { ex.textContent = ASK_EX[i]; ex.classList.remove('is-out'); }, 260); }, 2800);
  return el;
}
function bookingRows() {
  const up = upcoming().slice(0, 2);
  if (!up.length) return '';
  return html`<section class="sec"><div class="sec-h"><h2>Записи</h2></div><div class="rows hm-bk">${up.map(b => html`<button class="row bk" data-act="booking" data-id="${b.id}">
    <span class="bk-time t-num">${b.time}</span>
    <span class="row-main"><span class="row-t">${b.title}</span><span class="row-s">${cap(relDay(b.date))}${b.trainer ? ' · ' + b.trainer : ''}</span></span>
    <span class="row-end">${icon('chev')}</span></button>`)}</div></section>`;
}
function notice(m) {
  if (m.state === 'frozen') return html`<div class="wrap"><div class="hm-note"><div><b>Абонемент заморожен</b><span>до ${fmtDate(m.frozen.to)}. Срок не идёт</span></div><button class="btn sm bone" data-act="unfreeze">Разморозить</button></div></div>`;
  if (m.state === 'soon') return html`<div class="wrap"><div class="hm-note is-hot"><div><b>${m.left === 1 ? 'Остался' : 'Осталось'} ${nPlural(m.left, DAYS)}</b><span>Продлите сейчас: новые дни прибавятся к этим</span></div><button class="btn sm y" data-act="renew">Продлить</button></div></div>`;
  if (m.state === 'expired') return html`<div class="wrap"><div class="hm-note is-hot"><div><b>Срок абонемента закончился</b><span>Продлите, и пропуск заработает сразу</span></div><button class="btn sm y" data-act="renew">Продлить</button></div></div>`;
  return '';
}
function actions(m) {
  const items = [['renew', 'card', 'Продлить'], ['freeze', 'snow', m.state === 'frozen' || m.freezePlanned ? 'Заморозка' : 'Заморозить'], ['guest', 'ticket', 'Гость'], ['train', 'dumbbell', 'Тренер']];
  return html`<div class="acts">${items.map(([a, ic, l]) => html`<button class="act" data-act="${a}">${icon(ic)}<span>${l}</span></button>`)}</div>`;
}
function news() {
  const list = DATA.NEWS.filter(n => !n.side || n.side === side()).slice(0, 5);
  if (!list.length) return '';
  return html`<section class="sec nw"><div class="sec-h"><h2>В клубе</h2></div>
    <div class="nw-list">${list.map(n => html`<button class="nw-i" data-act="news" data-id="${n.id}">${n.image ? photo(n.image, { cls: 'nw-ph' }) : html`<span class="nw-ph nw-blank"><b>${fmtDate(n.eventDate || n.date, { short: true })}</b></span>`}<span class="nw-t">${n.title}</span><span class="nw-d">${n.kind === 'event' ? 'Событие' : fmtDate(n.date)}</span></button>`)}</div></section>`;
}
function clubsStrip(cur) {
  return html`<section class="sec"><div class="sec-h"><h2>Три клуба</h2><button class="more" data-act="clubs">Все клубы</button></div>
    <div class="nw-list">${DATA.CLUBS.map(c => html`<button class="nw-i cl-i" data-act="clubx" data-id="${c.id}">${photo(clubHero(c.id), { cls: 'nw-ph' })}<span class="nw-t">${c.short}</span><span class="nw-d">${statusWords(c.id).line}</span></button>`)}</div></section>`;
}

/* человек с абонементом */
function member(c, st, m) {
  const r = rhythm();
  return html`<div class="scroll home">
    ${hero(c, st)}
    <div class="wrap hC-rb rise">${dayRibbon(c.id)}</div>
    ${c.sharedHall ? html`<div class="wrap rise">${weekStrip(c.id)}</div>` : ''}
    <div class="rise hm-gap">${notice(m)}</div>
    <div class="wrap hC-card rise">${memberCard({ compact: true })}</div>
    <div class="wrap rise hm-ask">${askBar()}</div>
    <div class="rise">${bookingRows()}</div>
    <section class="sec rise"><div class="sec-h"><h2>Ритм недели</h2>${r.streak > 1 ? html`<button class="more" data-act="stats">${nPlural(r.streak, ['неделя', 'недели', 'недель'])} подряд</button>` : ''}</div>${weekRhythm()}</section>
    <div class="sec rise">${actions(m)}</div>
    ${news()}
  </div>`;
}

/* человек без абонемента: витрина с одной жёлтой кнопкой */
function guest(c, st) {
  const pf = priceFrom(c.id), sg = singlesFor(c.id), single = sg.find(s => /выходн/i.test(s.priceNote || '') === (wdOf(new Date()) >= 6)) || sg[0];
  const inc = (DATA.INCLUDED.byClub[c.id]?.inMembership || []).filter(x => x.side === 'both' || x.side === side()).slice(0, 6);
  const el = html`<div class="scroll home">
    ${hero(c, st)}
    <section class="wrap hm-offer rise">
      <div class="hm-offer-l">Абонемент в ${c.sharedHall ? '«' + c.short + '»' : sideWord(side(), 'adj') + ' зал на ' + c.short}</div>
      <div class="hm-offer-n"><span>от</span><b class="t-num" data-from></b><span>₽ в месяц</span></div>
      <div class="hm-offer-s">При абонементе на год за ${money(pf.tariff.price)}. Оплата здесь же, пропуск сразу в телефоне</div>
      <button class="btn y" data-act="buy">Выбрать абонемент</button>
      ${single ? html`<button class="hm-single" data-act="single"><span>Разовое посещение</span><b class="t-num">${money(single.price)}</b>${icon('chev')}</button>` : ''}
    </section>
    <section class="sec rise"><div class="sec-h"><h2>Сегодня в зале</h2></div>${dayRibbon(c.id)}${c.sharedHall ? weekStrip(c.id) : ''}</section>
    <div class="wrap rise hm-ask">${askBar()}</div>
    ${inc.length ? html`<section class="sec rise"><div class="sec-h"><h2>Входит в абонемент</h2></div><ul class="hm-inc">${inc.map(x => html`<li>${icon('check')}<span>${x.name}</span></li>`)}</ul></section>` : ''}
    ${clubsStrip(c)}
    ${news()}
  </div>`;
  odometer($('[data-from]', el), num(pf.perMonth).replace(/ /g, ' '), { from0: true, dur: 900 });
  return el;
}

const handlers = {
  ask: () => { haptic('light'); openAsk(); },
  membership: el => nav.push('membership', {}, { from: el }),
  stats: el => nav.push('stats', {}, { from: el.closest('.sec') || el }),
  club: el => nav.push('club', { id: myClub().id }, { from: el.closest('.hC-hero') || el }),
  clubx: el => nav.push('club', { id: el.dataset.id }, { from: el }),
  clubs: () => nav.tab('clubs'),
  renew: el => openBuy({ renew: true }, el),
  buy: el => openBuy({}, el),
  single: el => openBuy({ single: true }, el),
  freeze: () => openFreeze(),
  unfreeze: () => openFreeze(),
  guest: () => openGuest(),
  train: () => nav.tab('train'),
  pass: el => openPass(el),
  booking: el => nav.push('booking', { id: el.dataset.id }, { from: el }),
  news: el => nav.push('news', { id: el.dataset.id }, { from: el }),
};

let risen = false;
defineScreen('home', {
  render() {
    const c = myClub(), st = statusWords(c.id), m = membership();
    const el = m ? member(c, st, m) : guest(c, st);
    bind(el, handlers);
    // кадр слегка отстаёт от прокрутки
    const ph = $('.hC-ph', el), txt = $('.hC-txt', el); let tick = false;
    el.addEventListener('scroll', () => { if (tick) return; tick = true; requestAnimationFrame(() => { const y = Math.min(el.scrollTop, 500); ph.style.transform = `translateY(${y * .32}px)`; txt.style.opacity = String(Math.max(0, 1 - y / 260)); tick = false; }); }, { passive: true });
    if (risen) el.querySelectorAll('.rise').forEach(x => x.classList.add('is-in')); else { rise(el); risen = true; }
    return el;
  },
});
