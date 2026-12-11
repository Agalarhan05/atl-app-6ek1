// «Клубы»: три клуба большими кадрами, экран клуба, экран новости.
import { html, raw, icon, bind, defineScreen, nav, page, $, $$, photo, rise, haptic, openSheet, toast, segmented,
  odometer, money, num, cap, weekday, fmtDate, hm, iso, toDate, addDays } from '../ui.js';
import { DATA, store, side, club, myClub, hallOf, hallStatus, clubPhotos, clubHero, loadToday, loadWord,
  singlesFor, priceFrom, membership, sideWord, wdOf, today } from '../model.js';
import { dayRibbon, weekStrip, statusWords } from '../widgets.js';
import { openBuy } from './buy.js';
import { openPass } from './pass.js';

const NB = ' ';
const WD_SHORT = ['', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const WD_FULL = ['', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
const WD_ACC = ['воскресенье', 'понедельник', 'вторник', 'среду', 'четверг', 'пятницу', 'субботу'];

/** «завтра с 07:00», «в понедельник с 07:00» */
const whenWord = d => {
  const n = Math.round((toDate(iso(d)) - toDate(today())) / 864e5);
  const day = n === 0 ? 'сегодня' : n === 1 ? 'завтра' : `в ${WD_ACC[d.getDay()]}`;
  return `${day} с ${hm(d)}`;
};

/** Состояние зала для стороны пользователя: {open, text} — целым предложением */
function stateOf(clubId) {
  const sd = side(), s = statusWords(clubId);
  if (s.open) return { open: true, text: s.line };
  if (s.shared && !s.mineToday) {
    const other = sideWord(sd === 'men' ? 'women' : 'men', 'adj');
    return { open: false, text: `Сегодня ${other} день, ${sideWord(sd, 'adj')} будет ${s.openAt ? whenWord(s.openAt) : 'позже'}` };
  }
  return { open: false, text: s.openAt ? `Закрыто, откроется ${whenWord(s.openAt).replace(/^сегодня с /, 'в ')}` : 'Закрыто' };
}
/** Одна строка о загруженности сейчас — только когда зал открыт для стороны пользователя */
function loadLine(clubId) {
  if (!hallStatus(clubId).open) return '';
  const n = loadToday(clubId).now;
  return n ? `Обычно в это время ${loadWord(n.v)}` : '';
}
const daysList = wds => {
  const names = ['', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
  const xs = wds.map(w => names[w]);
  return xs.length > 1 ? xs.slice(0, -1).join(', ') + ' и ' + xs[xs.length - 1] : xs.join('');
};
const clubOrder = () => { const mine = myClub().id; return [club(mine), ...DATA.CLUBS.filter(c => c.id !== mine)]; };

/* ───────────── вкладка «Клубы» ───────────── */
function newsRows() {
  const list = DATA.NEWS.filter(n => !n.side || n.side === side()).sort((a, b) => b.date.localeCompare(a.date));
  if (!list.length) return '';
  return html`<section class="sec cl-news"><div class="sec-h"><h2>Новости клубов</h2></div>
    <div class="rows">${list.map(n => html`<button class="row cl-nrow" data-act="news" data-id="${n.id}">
      <span class="row-main"><span class="row-t wrap-ok cl-nt">${n.title}</span><span class="row-s">${fmtDate(n.date)}${n.clubId ? ' · ' + club(n.clubId).short : ''}</span></span>
      ${n.image ? photo(n.image, { cls: 'cl-nph' }) : ''}
      </button>`)}</div></section>`;
}

function clubsTab() {
  const mine = myClub().id;
  const el = html`<div class="scroll top-pad cl-tab">
    <h1 class="page-title cl-h1">Клубы</h1>
    <p class="page-sub">${DATA.CLUBS.length} клуба в Махачкале</p>
    <div class="cl-list">${clubOrder().map((c, i) => {
      const st = stateOf(c.id), ld = loadLine(c.id);
      return html`<button class="cl-fr rise ${i === 0 ? 'is-first' : ''}" data-act="club" data-id="${c.id}" aria-label="${c.name}">
        <span class="cl-par">${photo(clubHero(c.id), { cls: 'cl-ph', alt: c.name })}</span>
        <span class="cl-shade"></span>
        ${c.id === mine ? html`<span class="tag y cl-mine">Мой клуб</span>` : ''}
        <span class="cl-txt">
          <span class="cl-where">${c.address}</span>
          <span class="t-poster cl-name">${c.short}</span>
          <span class="cl-st"><span class="dot ${st.open ? '' : 'off'}"></span><span>${st.text}</span></span>
          ${ld ? html`<span class="cl-ld">${ld}</span>` : ''}
        </span>
      </button>`;
    })}</div>
    ${newsRows()}
  </div>`;
  bind(el, {
    club: b => { haptic('light'); nav.push('club', { id: b.dataset.id }, { from: b }); },
    news: b => nav.push('news', { id: b.dataset.id }, { from: b }),
  });
  parallax(el);
  return rise(el);
}

/** Кадры слегка отстают при прокрутке: один обработчик, один кадр анимации */
function parallax(sc) {
  let ticking = false;
  const run = () => {
    ticking = false;
    const H = sc.clientHeight || 1, top = sc.getBoundingClientRect().top;
    $$('.cl-fr', sc).forEach(fr => {
      const r = fr.getBoundingClientRect();
      if (r.bottom < top - 40 || r.top > top + H + 40) return;
      const mid = r.top - top + r.height / 2 - H / 2;
      fr.firstElementChild.style.transform = `translate3d(0,${(mid * -0.14).toFixed(1)}px,0)`;
    });
  };
  sc.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(run); } }, { passive: true });
  requestAnimationFrame(run);
}

defineScreen('clubs', { render: () => clubsTab() });

/* ───────────── экран клуба ───────────── */
/** Прозрачная шапка над фото становится сплошной, когда фото уехало */
function solidBar(el, title, edge) {
  const sc = $('.scroll', el), bar = $('.bar', el);
  $('.bar-title', bar).textContent = title;
  const upd = () => bar.classList.toggle('is-solid', sc.scrollTop > edge() - bar.offsetHeight);
  sc.addEventListener('scroll', upd, { passive: true });
  requestAnimationFrame(upd);
}

function gallery(c) {
  const ph = clubPhotos(c.id);
  if (!ph.length) return html`<div class="clb-gal">${photo(clubHero(c.id), { cls: 'clb-slide', shade: true })}</div>`;
  const el = html`<div class="clb-gal">
    <div class="clb-strip">${ph.map((p, i) => html`<button class="clb-slide ${p.lowRes ? 'is-low' : ''}" data-i="${i}" aria-label="${p.zoneLabel || p.alt || 'Фото'}">${photo(p.src, { alt: p.alt || '' })}</button>`)}</div>
    <div class="clb-gshade"></div>
    <div class="clb-gcap"><span class="clb-zone">${ph[0].zoneLabel || ''}</span>${ph.length > 1 ? html`<span class="clb-cnt t-num"><b>1</b> / ${ph.length}</span>` : ''}</div>
  </div>`;
  const strip = $('.clb-strip', el), zone = $('.clb-zone', el), cnt = $('.clb-cnt b', el);
  let cur = 0, tick = false;
  strip.addEventListener('scroll', () => {
    if (tick) return; tick = true;
    requestAnimationFrame(() => {
      tick = false;
      const i = Math.round(strip.scrollLeft / (strip.clientWidth || 1));
      if (i !== cur && ph[i]) { cur = i; zone.textContent = ph[i].zoneLabel || ''; if (cnt) cnt.textContent = i + 1; haptic('select'); }
    });
  }, { passive: true });
  strip.addEventListener('click', e => { const b = e.target.closest('.clb-slide'); if (b) viewer(ph, +b.dataset.i); });
  return el;
}

/** Просмотр фото во весь экран с листанием */
function viewer(ph, start) {
  haptic('light');
  const body = html`<div class="clv">
    <div class="clv-strip">${ph.map(p => html`<div class="clv-slide ${p.lowRes ? 'is-low' : ''}"><img src="${p.src}" alt="${p.alt || ''}" style="${p.lowRes && p.w ? `max-width:${p.w}px` : ''}" decoding="async"></div>`)}</div>
    <div class="clv-cap wrap"><span class="clv-zone">${ph[start].zoneLabel || ''}</span><span class="t-num clv-cnt">${start + 1} / ${ph.length}</span></div>
  </div>`;
  const s = openSheet({ full: true, cls: 'clv-sheet', body });
  const strip = $('.clv-strip', body), zone = $('.clv-zone', body), cnt = $('.clv-cnt', body);
  requestAnimationFrame(() => { strip.scrollLeft = start * strip.clientWidth; });
  let cur = start, tick = false;
  strip.addEventListener('scroll', () => {
    if (tick) return; tick = true;
    requestAnimationFrame(() => {
      tick = false;
      const i = Math.round(strip.scrollLeft / (strip.clientWidth || 1));
      if (i !== cur && ph[i]) { cur = i; zone.textContent = ph[i].zoneLabel || ''; cnt.textContent = `${i + 1} / ${ph.length}`; }
    });
  }, { passive: true });
  return s;
}

function sideNote(c) {
  const sd = side();
  if (!c.sharedHall) {
    const m = c.halls.find(h => h.kind === 'men'), w = c.halls.find(h => h.kind === 'women');
    return `Мужской зал находится на ${m?.floor}${NB}этаже, женский на ${w?.floor}. Оба зала работают каждый день, вход общий.`;
  }
  const men = c.halls.find(h => h.kind === 'men'), wom = c.halls.find(h => h.kind === 'women');
  const md = Object.keys(men.hours).map(Number), wd = Object.keys(wom.hours).map(Number);
  return sd === 'men'
    ? `Зал здесь один на всех. Мужчины занимаются в ${daysList(md)}, в остальные дни зал женский и мужчины в него не заходят.`
    : `Зал здесь один на всех. Женские дни: ${daysList(wd)}. В эти дни мужчины в зал не заходят.`;
}

function loadBlock(c) {
  const days = [0, 1, 2].map(i => addDays(new Date(), i));
  const hall = hallOf(c.id);
  const opens = d => !!hall.hours[wdOf(d)];
  const label = (d, i) => (i === 0 ? 'Сегодня' : i === 1 ? 'Завтра' : cap(weekday(d)));
  let pick = days.findIndex(opens); if (pick < 0) pick = 0;
  const box = html`<div class="clb-rb"></div>`;
  const draw = i => {
    const d = days[i];
    if (!opens(d)) {
      const other = sideWord(side() === 'men' ? 'women' : 'men', 'adj');
      box.replaceChildren(html`<div class="clb-rb-off"><div class="rb-t">${cap(other)} день</div><div class="rb-s">В этот день ${sideWord(side(), 'adj')} зал не работает</div></div>`);
      return;
    }
    box.replaceChildren(dayRibbon(c.id, { date: i === 0 ? new Date() : (() => { const x = new Date(d); x.setHours(12, 0, 0, 0); return x; })() }),
      html`<p class="t-cap clb-honest">Это обычная загруженность по часам для такого дня недели. Посчитали по посещениям, а не по турникету в эту минуту.</p>`);
  };
  draw(pick);
  const seg = segmented(days.map((d, i) => ({ id: String(i), label: label(d, i) })), String(pick), id => draw(+id));
  return html`<section class="sec clb-sec"><div class="sec-h"><h2>Загруженность</h2></div>
    ${seg}<div class="sp20"></div>${box}</section>`;
}

function hoursBlock(c) {
  const hall = hallOf(c.id), wd0 = wdOf(new Date()), sd = side();
  const other = sideWord(sd === 'men' ? 'women' : 'men', 'adj');
  return html`<section class="sec clb-sec"><div class="sec-h"><h2>Часы работы</h2></div>
    <div class="clb-hrs">${[1, 2, 3, 4, 5, 6, 7].map(w => {
      const h = hall.hours[w];
      return html`<div class="clb-hr ${w === wd0 ? 'is-today' : ''} ${h ? '' : 'is-off'}">
        <span class="clb-hr-d">${WD_FULL[w]}${w === wd0 ? html`<em>сегодня</em>` : ''}</span>
        <span class="clb-hr-v t-num">${h ? `${h.open}–${h.close === '00:00' ? '00:00' : h.close}` : `${cap(other)} день`}</span>
      </div>`;
    })}</div></section>`;
}

const splitName = s => { const m = s.match(/^(.+?):\s+(.+)$/) || s.match(/^(.+?)\s+—\s+(.+)$/) || s.match(/^(.+?)\s*\((.+)\)$/); return m ? [m[1].trim(), m[2].trim()] : [s, '']; };

function inClubBlock(c) {
  const sd = side(), inc = DATA.INCLUDED.byClub[c.id] || { inMembership: [], paidExtra: [] };
  const incl = inc.inMembership.filter(x => x.side === 'both' || x.side === sd);
  const paid = inc.paidExtra.filter(x => x.side === 'both' || x.side === sd);
  const hall = hallOf(c.id), SHOW = 6;
  const el = html`<section class="sec clb-sec"><div class="sec-h"><h2>В клубе</h2></div>
    ${hall.description ? html`<p class="clb-lede">${hall.description}</p>` : ''}
    <h3 class="clb-h3">Входит в абонемент</h3>
    <ul class="clb-inc">${incl.map((x, i) => { const [t, s0] = splitName(x.name), s = sd === 'men' && /женск/i.test(s0) ? '' : s0; return html`<li class="${i >= SHOW ? 'is-more hide' : ''}">${icon('check')}<span><b>${t}</b>${s ? html`<em>${s}</em>` : ''}</span></li>`; })}</ul>
    ${incl.length > SHOW ? html`<button class="clb-more" data-act="more">Показать всё, ещё ${incl.length - SHOW}${icon('chevd')}</button>` : ''}
    ${paid.length ? html`<h3 class="clb-h3 clb-h3-paid">Платно, по желанию</h3>
      <div class="clb-paid">${paid.map(x => { const [t, s] = splitName(x.name); return html`<div class="clb-pd"><span class="clb-pd-t">${t}</span><span class="clb-pd-s">${[s, x.priceNote].filter(Boolean).map(z => cap(z)).join('. ')}</span></div>`; })}</div>` : ''}
  </section>`;
  return el;
}

function routeBlock(c) {
  const addr = c.address.replace(/‑/g, '-');
  const extra = c.howToGet.filter(s => s.replace(/‑/g, '-') !== addr);
  return html`<section class="sec clb-sec"><div class="sec-h"><h2>Как добраться</h2></div>
    <p class="t-head clb-addr">${c.address}</p>
    <div class="clb-how">${extra.map(s => html`<p>${s}</p>`)}${c.parking ? html`<p>Парковка ${c.parking}.</p>` : ''}</div>
    <div class="btn-row clb-btns">
      ${c.geo ? html`<button class="btn line" data-act="route">${icon('route')}Маршрут</button>` : ''}
      ${c.phoneE164 ? html`<a class="btn line" href="tel:${c.phoneE164}" data-act="call">${icon('phone')}Позвонить</a>` : ''}
    </div>
    <p class="t-cap clb-phone">${c.phone}</p>
  </section>`;
}

function priceBlock(c) {
  const pf = priceFrom(c.id), singles = singlesFor(c.id), m = membership();
  const hasHere = m && m.state !== 'expired' && m.clubId === c.id;
  const mineSet = store.get().clubId === c.id;
  const singleTxt = singles.map(t => `${money(t.price)}${t.priceNote ? ' ' + t.priceNote : ''}`).join(', ');
  const el = html`<section class="sec clb-sec"><div class="sec-h"><h2>Абонемент в этот клуб</h2></div>
    <div class="rows">
      ${pf ? html`<div class="row clb-pr"><span class="row-main"><span class="clb-pr-n"><span>от</span> <b class="t-num clb-pr-num" data-odo></b> <span>₽ в месяц</span></span><span class="row-s wrap-ok">при абонементе на год, ${money(pf.tariff.price)} за 12 месяцев</span></span></div>` : ''}
      ${singles.length ? html`<div class="row"><span class="row-main"><span class="row-t">Разовое посещение</span><span class="row-s wrap-ok">Один визит без абонемента</span></span><span class="row-end"><span class="row-val clb-sv">${singleTxt}</span></span></div>` : ''}
      ${!m && !mineSet ? html`<button class="row" data-act="mine"><span class="row-main"><span class="row-t">Сделать моим клубом</span><span class="row-s">Клуб встанет первым на главном экране</span></span><span class="row-end">${icon('chev')}</span></button>` : ''}
      ${hasHere ? html`<div class="row"><span class="row-main"><span class="row-t">Ваш абонемент действует здесь</span><span class="row-s">${m.title}, до ${fmtDate(m.end, { year: true })}</span></span></div>` : ''}
    </div></section>`;
  const o = $('[data-odo]', el); if (o) odometer(o, num(Math.round(pf.tariff.price / (pf.tariff.months || 12))), { from0: true, dur: 900 });
  return el;
}

defineScreen('club', {
  live: true,
  render({ id }, ctx) {
    const c = club(id), st = stateOf(c.id), m = membership(), sd = side();
    const hasHere = m && m.state !== 'expired' && m.clubId === c.id, hasOther = m && m.state !== 'expired' && m.clubId !== c.id;
    const hall = hallOf(c.id);
    const body = html`<div class="clb">
      ${gallery(c)}
      <div class="wrap clb-head rise">
        <div class="clb-tagline">${c.sharedHall ? hall.tagline : `${sideWord(sd, 'hall')}, ${hall.floor}${NB}этаж`}</div>
        <h1 class="t-poster clb-name">${c.short}</h1>
        <div class="clb-st"><span class="dot ${st.open ? '' : 'off'}"></span><span>${st.text}</span></div>
        ${loadLine(c.id) ? html`<div class="clb-ld">${loadLine(c.id)}</div>` : ''}
        ${c.sharedHall ? html`<p class="clb-note">${sideNote(c)}</p>` : ''}
        ${c.sharedHall ? weekStrip(c.id) : ''}
      </div>
      <div class="rise">${loadBlock(c)}</div>
      <div class="rise">${hoursBlock(c)}</div>
      ${inClubBlock(c)}
      ${routeBlock(c)}
      ${priceBlock(c)}
      <div class="sp32"></div>
    </div>`;
    const foot = hasHere ? html`<button class="btn y" data-act="pass">${icon('qr')}Открыть пропуск</button>`
      : hasOther ? html`<button class="btn y" data-act="buy">Абонементы клуба</button>`
      : html`<button class="btn y" data-act="buy">Выбрать абонемент</button>`;
    const el = page({ title: '', large: true, clear: true, body, foot });
    el.classList.add('clb-screen');
    solidBar(el, c.short, () => $('.clb-gal', el)?.offsetHeight || 300);
    bind(el, {
      pass: b => { haptic('medium'); openPass(b); },
      buy: b => { haptic('medium'); openBuy({ clubId: c.id }, b); },
      route: () => { haptic('light'); window.open(`https://yandex.ru/maps/?rtext=~${c.geo[0]},${c.geo[1]}&rtt=auto`, '_blank'); },
      call: () => haptic('light'),
      mine: () => { haptic('success'); store.set(s => { s.clubId = c.id; }); toast(`«${c.short}» теперь ваш клуб`); },
      more: b => { $$('.clb-inc .is-more', el).forEach(li => li.classList.remove('hide')); b.remove(); },
    });
    return rise(el);
  },
});

/* ───────────── экран новости ───────────── */
const unlink = s => s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
function richText(text) {
  const out = []; let list = null, para = [];
  const flushP = () => { if (para.length) { out.push(html`<p>${unlink(para.join(' '))}</p>`); para = []; } };
  const flushL = () => { if (list) { out.push(html`<ul>${list.map(x => html`<li>${unlink(x)}</li>`)}</ul>`); list = null; } };
  text.split('\n').forEach(line => {
    const l = line.trim();
    if (!l) { flushP(); flushL(); return; }
    if (l.startsWith('## ')) { flushP(); flushL(); out.push(html`<h2>${unlink(l.slice(3))}</h2>`); return; }
    if (/^[-•]\s/.test(l)) { flushP(); (list ||= []).push(l.replace(/^[-•]\s+/, '')); return; }
    flushL(); para.push(l);
  });
  flushP(); flushL();
  return out;
}

defineScreen('news', {
  render({ id }) {
    const n = DATA.NEWS.find(x => x.id === id) || DATA.NEWS[0];
    const c = n.clubId ? club(n.clubId) : null;
    const meta = [fmtDate(n.date, { year: toDate(n.date).getFullYear() !== new Date().getFullYear() }), c ? c.short : 'Вся сеть'].join(' · ');
    const body = html`<article class="nws ${n.image ? 'has-ph' : 'no-ph'}">
      ${n.image ? html`<div class="nws-hero">${photo(n.image, { cls: 'nws-ph', alt: n.title, shade: 'low' })}</div>` : ''}
      <div class="wrap nws-in">
        <div class="nws-meta rise">${meta}</div>
        <h1 class="t-display nws-t rise">${n.title.replace(/(\d)-(\S)/g, '$1\u2011$2')}</h1>
        ${n.kind === 'event' && n.eventDate ? html`<div class="nws-ev rise">${icon('calendar')}<span>Событие прошло ${fmtDate(n.eventDate)}</span></div>` : ''}
        ${n.lede ? html`<p class="nws-lede rise">${n.lede}</p>` : ''}
        <div class="nws-txt rise">${richText(n.text || '')}</div>
      </div>
      ${c ? html`<div class="rows nws-club rise"><button class="row" data-act="club"><span class="row-main"><span class="row-t">Клуб «${c.short}»</span><span class="row-s">${c.address}</span></span><span class="row-end">${icon('chev')}</span></button></div>` : ''}
      <div class="sp40"></div>
    </article>`;
    const el = page({ title: '', large: true, clear: !!n.image, body });
    el.classList.add('nws-screen');
    if (n.image) solidBar(el, n.title, () => $('.nws-hero', el)?.offsetHeight || 300);
    else { $('.bar-title', el).textContent = n.title; const sc = $('.scroll', el), bar = $('.bar', el); sc.addEventListener('scroll', () => bar.classList.toggle('is-scrolled', sc.scrollTop > 60), { passive: true }); }
    bind(el, { club: b => nav.push('club', { id: c.id }, { from: b }) });
    return rise(el);
  },
});
