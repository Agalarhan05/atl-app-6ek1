// «Сегодня» — главный экран. Три направления (?home=a|b|c) собраны для сравнения; выбранное — в defineScreen.
import { html, raw, icon, bind, defineScreen, nav, $, photo, rise, haptic, env, cap, weekday, fmtDate, relDay, money, toast } from '../ui.js';
import { DATA, myClub, side, sideWord, membership, upcoming, hallStatus, priceFrom, clubHero, store } from '../model.js';
import { dayRibbon, weekStrip, memberCard, weekRhythm, statusWords } from '../widgets.js';
import { openAsk } from './ask.js';
import { openPass } from './pass.js';
import { openBuy } from './buy.js';
import { openFreeze, openGuest } from './member.js';

const hallLine = c => `${c.short} · ${c.sharedHall ? 'зал' : sideWord(side(), 'adj') + ' зал'}`;

function bookingRows() {
  const up = upcoming().slice(0, 2);
  if (!up.length) return null;
  return html`<div class="rows">${up.map(b => html`<button class="row bk" data-act="booking" data-id="${b.id}">
    <span class="bk-time t-num">${b.time}</span>
    <span class="row-main"><span class="row-t">${b.title}</span><span class="row-s">${cap(relDay(b.date))} · ${b.kind === 'pt' ? 'персональная' : b.trainer || ''}</span></span>
    <span class="row-end">${icon('chev')}</span></button>`)}</div>`;
}
function actions() {
  const m = membership();
  const items = m ? [['renew', 'card', 'Продлить'], ['freeze', 'snow', m.state === 'frozen' ? 'Разморозить' : 'Заморозить'], ['guest', 'ticket', 'Гость'], ['train', 'dumbbell', 'Тренер']] : [];
  return html`<div class="acts">${items.map(([a, ic, l]) => html`<button class="act" data-act="${a}">${icon(ic)}<span>${l}</span></button>`)}</div>`;
}
function news() {
  const list = DATA.NEWS.filter(n => !n.side || n.side === side()).slice(0, 4);
  if (!list.length) return null;
  return html`<section class="sec nw"><div class="sec-h"><h2>В клубе</h2></div>
    <div class="nw-list">${list.map(n => html`<button class="nw-i" data-act="news" data-id="${n.id}">${n.image ? photo(n.image, { cls: 'nw-ph' }) : html`<div class="nw-ph nw-blank"></div>`}<span class="nw-t">${n.title}</span><span class="nw-d">${fmtDate(n.date)}</span></button>`)}</div></section>`;
}
const handlers = {
  ask: () => openAsk(),
  membership: el => nav.push('membership', {}, { from: el }),
  stats: el => nav.push('stats', {}, { from: el }),
  club: el => nav.push('club', { id: myClub().id }, { from: el }),
  renew: el => openBuy({ renew: true }, el),
  buy: el => openBuy({}, el),
  freeze: () => openFreeze(),
  guest: () => openGuest(),
  train: () => nav.tab('train'),
  pass: el => openPass(el),
  booking: el => nav.push('booking', { id: el.dataset.id }, { from: el }),
  news: el => nav.push('news', { id: el.dataset.id }, { from: el }),
};

/* ───── A. «Карта»: предмет впереди — жёлтая карта абонемента, под ней день ───── */
function homeA() {
  const c = myClub(), st = statusWords(c.id), d = new Date();
  return html`<div class="scroll home hA">
    <div class="top-pad wrap hA-top"><div><div class="h-date">${cap(weekday(d))}, ${fmtDate(d)}</div><h1 class="t-display">Сегодня</h1></div>
      <button class="ibtn" data-act="ask" aria-label="Спросить клуб">${icon('ask')}</button></div>
    <div class="wrap rise">${memberCard()}</div>
    <section class="sec rise"><button class="st-row" data-act="club"><span class="dot ${st.open ? '' : 'off'}"></span><span class="st-h">${st.head} ${st.tail}</span><span class="st-c">${hallLine(c)}</span>${icon('chev')}</button>
      ${dayRibbon(c.id)}</section>
    <div class="sec rise">${bookingRows() || ''}</div>
    <section class="sec rise"><div class="sec-h"><h2>Ритм недели</h2></div>${weekRhythm()}</section>
    <div class="sec rise">${actions()}</div>
    ${news()}
  </div>`;
}

/* ───── B. «Лента дня»: типографика и график — экран как табло ───── */
function homeB() {
  const c = myClub(), st = statusWords(c.id), m = membership();
  return html`<div class="scroll home hB">
    <div class="top-pad wrap hB-top"><button class="hB-club" data-act="club">${hallLine(c)}${icon('chevd')}</button>
      <button class="ibtn" data-act="ask" aria-label="Спросить клуб">${icon('ask')}</button></div>
    <h1 class="t-poster hB-poster wrap rise"><span>${st.poster[0]}</span><span class="${st.open ? 'yel' : 'mute'}">${st.poster[1]}</span></h1>
    <div class="wrap hB-rb rise">${dayRibbon(c.id)}</div>
    ${c.sharedHall ? html`<div class="wrap rise">${weekStrip(c.id)}</div>` : ''}
    ${m ? html`<button class="hB-m rise" data-act="membership"><span class="hB-m-n t-num">${m.left}</span><span class="hB-m-t"><b>${m.left % 10 === 1 && m.left % 100 !== 11 ? 'день' : 'дней'} по абонементу</b><span>до ${fmtDate(m.end, { year: true })}</span></span><span class="meter"><i style="transform:scaleX(${1 - m.pct})"></i></span></button>` : ''}
    <div class="rise">${bookingRows() || ''}</div>
    <section class="sec rise"><div class="sec-h"><h2>Ритм недели</h2></div>${weekRhythm()}</section>
    <div class="sec rise">${actions()}</div>
    ${news()}
  </div>`;
}

/* ───── C. «Обложка»: кадр клуба на полэкрана, статус плакатным набором, под ним — день ───── */
function homeC() {
  const c = myClub(), st = statusWords(c.id), m = membership(), d = new Date();
  const el = html`<div class="scroll home hC">
    <header class="hC-hero">${photo(clubHero(c.id), { cls: 'hC-ph', shade: true })}
      <div class="hC-top"><img class="hC-logo" src="brand/wordmark.svg" alt="Atletica"><button class="ibtn" data-act="ask" aria-label="Спросить клуб">${icon('ask')}</button></div>
      <div class="hC-txt"><button class="hC-club" data-act="club">${hallLine(c)} · ${weekday(d)}${icon('chev')}</button>
        <h1 class="t-poster"><span>${st.poster[0]}</span><span class="${st.open ? 'yel' : ''}">${st.poster[1]}</span></h1></div>
    </header>
    <div class="wrap hC-rb rise">${dayRibbon(c.id)}</div>
    ${c.sharedHall ? html`<div class="wrap rise">${weekStrip(c.id)}</div>` : ''}
    <div class="wrap hC-card rise">${memberCard({ compact: true })}</div>
    <div class="rise">${bookingRows() || ''}</div>
    <section class="sec rise"><div class="sec-h"><h2>Ритм недели</h2></div>${weekRhythm()}</section>
    <div class="sec rise">${actions()}</div>
    ${news()}
  </div>`;
  return el;
}

const VARIANT = { a: homeA, b: homeB, c: homeC };
defineScreen('home', {
  render() {
    const v = env.params.get('home') || 'c';
    const el = (VARIANT[v] || homeC)();
    bind(el, handlers);
    return rise(el);
  },
});
