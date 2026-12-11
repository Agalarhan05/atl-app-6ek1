// «Тренировки»: расписание групповых (только женские залы) с записью, лист занятия и экран своей записи.
import { html, raw, icon, bind, photo, rise, $, $$, defineScreen, nav, page, openSheet, confirmSheet, toast, segmented,
  haptic, countUp, nPlural, plural, fmtDate, weekday, cap, iso, toDate, addDays, daysBetween, env } from '../ui.js';
import { DATA, store, side, club, myClub, hallOf, clubPhotos, clubHero, loadCurve, loadWord, membership,
  classesOn, hasClasses, book, unbook, trainer, today } from '../model.js';
import { trainersView } from './trainers.js';
import { openBuy } from './buy.js';

const NB = ' ';
const SEATS = ['место', 'места', 'мест'];
const RIBBON = 14;
const WD_IN = ['в воскресенье', 'в понедельник', 'во вторник', 'в среду', 'в четверг', 'в пятницу', 'в субботу'];
const LOC = { beybulatova: 'на Бейбулатова', etazhi: 'в Этажах', mirkato: 'в Миркато' };
const loc = id => LOC[id] || `в клубе «${club(id).short}»`;
// условие из данных клуба (SCHEDULE_NOTE), дословно
const NOTE = DATA.SCHEDULE_NOTE.split(/(?<=\.)\s+/);
const NOTE_PAY = NOTE.find(s => /абонемент/i.test(s)) || '';
const NOTE_ROOM = NOTE.find(s => /отдельном зале/i.test(s)) || '';

const at = (d, hhmm) => { const x = toDate(d); const [h, m] = hhmm.split(':').map(Number); const y = new Date(x); y.setHours(h, m, 0, 0); return y; };
const endOf = (date, time, min = 60) => new Date(at(date, time).getTime() + min * 60000);
const hhmm = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
/** 'future' | 'now' (идёт) | 'past' */
const phase = c => { const n = Date.now(), s = at(c.date, c.time).getTime(), e = s + (c.durationMin || 60) * 60000; return n >= e ? 'past' : n >= s ? 'now' : 'future'; };
const dayTitle = d => `${cap(weekday(d))}, ${fmtDate(d)}`;
const bookingOf = id => store.get().bookings.find(b => b.id === id);
const waitPos = key => 1 + ([...key].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 3);
const clubsWithClasses = () => DATA.CLUBS.filter(c => DATA.SCHEDULE.some(s => s.clubId === c.id && hallOf(c.id, side()).id === s.hallId));
const save = () => { try { localStorage.setItem('atletica.app', JSON.stringify(store.get())); } catch { /* приватный режим */ } };

/* ───────── состояние вкладки (живёт между перерисовками) ───────── */
const ui = { clubId: null, date: null, first: true };

function pickClub() {
  const list = clubsWithClasses();
  if (!ui.clubId || !list.some(c => c.id === ui.clubId)) ui.clubId = (list.find(c => c.id === myClub().id) || list[0])?.id;
  return list;
}
/** Ближайший день с занятиями, которые ещё не начались, начиная с from (включительно) */
function nextDay(clubId, from, { skipFrom = false } = {}) {
  for (let i = skipFrom ? 1 : 0; i < 28; i++) {
    const d = iso(addDays(from, i)); if (d < today()) continue;
    const list = classesOn(d, { clubId }).filter(c => phase(c) === 'future');
    if (list.length) return { date: d, first: list[0] };
  }
  return null;
}
function pickDate() {
  if (ui.date && ui.date >= today()) return;
  ui.date = today();
  const list = classesOn(ui.date, { clubId: ui.clubId });
  // сегодня всё уже прошло — сразу показываем ближайший день, где можно записаться
  if (list.length && list.every(c => phase(c) !== 'future')) { const n = nextDay(ui.clubId, today(), { skipFrom: true }); if (n && daysBetween(today(), n.date) < RIBBON) ui.date = n.date; }
}

/* ───────── лента дат ───────── */
function ribbon() {
  const mine = new Set(store.get().bookings.map(b => b.id));
  return html`<div class="tr-days" role="tablist">${Array.from({ length: RIBBON }, (_, i) => {
    const d = iso(addDays(today(), i)), list = classesOn(d, { clubId: ui.clubId });
    const open = list.filter(c => !(i === 0 && phase(c) === 'past'));
    return html`<button class="tr-d ${d === ui.date ? 'is-on' : ''} ${open.length ? '' : 'is-empty'} ${i === 0 ? 'is-today' : ''}" data-act="day" data-d="${d}" role="tab" aria-label="${dayTitle(d)}">
      <span class="tr-dw">${weekday(d, true)}</span><span class="tr-dn t-num">${toDate(d).getDate()}</span>
      <span class="tr-dots">${list.slice(0, 6).map(c => raw(`<i class="${mine.has(c.key) ? 'is-mine' : ''}"></i>`))}</span></button>`;
  })}</div>`;
}

/* ───────── строка занятия ───────── */
function seatsEnd(c, ph) {
  const b = c.booked ? bookingOf(c.key) : null;
  if (b?.waitlist) return html`<span class="tr-end tr-wait"><b>В листе ожидания</b><span>вы ${b.waitPos}-я</span></span>`;
  if (b) return html`<span class="tag y tr-tag">${icon('check')}Вы записаны</span>`;
  if (ph === 'past') return html`<span class="tr-end">Закончилось</span>`;
  if (ph === 'now') return html`<span class="tr-end tr-now"><span class="dot"></span>Идёт</span>`;
  if (c.left === 0) return html`<span class="tr-end is-full">мест нет</span>`;
  if (c.left <= 3) return html`<span class="tr-end is-few">осталось ${nPlural(c.left, SEATS)}</span>`;
  return html`<span class="tr-end">${nPlural(c.left, SEATS)}</span>`;
}
function classRow(c) {
  const ph = phase(c), off = ph !== 'future' && !c.booked;
  const inner = [
    html`<span class="tr-time t-num">${c.time}</span>`,
    html`<span class="row-main"><span class="row-t">${c.title}</span><span class="row-s">${c.trainer}${NB}·${NB}${c.durationMin}${NB}мин</span></span>`,
    seatsEnd(c, ph),
  ];
  return off
    ? html`<div class="row tr-row is-past">${inner}</div>`
    : html`<button class="row tr-row ${c.booked ? 'is-mine' : ''} ${c.left === 0 && !c.booked ? 'is-full' : ''}" data-act="cls" data-key="${c.key}">${inner}</button>`;
}

function emptyDay(d, all) {
  const c = club(ui.clubId), n = nextDay(ui.clubId, d, { skipFrom: true }) || nextDay(ui.clubId, today());
  const menDay = c.sharedHall && !hallOf(c.id).hours[((toDate(d).getDay() + 6) % 7) + 1];
  const head = all.length ? 'На сегодня занятия закончились'
    : menDay ? `${cap(WD_IN[toDate(d).getDay()])} ${loc(c.id)} мужской день` : `${cap(WD_IN[toDate(d).getDay()])} ${loc(c.id)} занятий нет`;
  const nd = n && daysBetween(today(), n.date);
  const when = !n ? '' : nd === 1 ? 'завтра' : `${WD_IN[toDate(n.date).getDay()]}, ${fmtDate(n.date)}`;
  const text = n ? `Ближайшие занятия ${all.length ? '' : loc(c.id) + ' '}${when}, первое в${NB}${n.first.time}.` : 'Новое расписание появится в начале месяца.';
  const btn = n ? (nd === 1 ? 'Показать завтра' : `Показать ${weekday(n.date)}`.replace('среда', 'среду').replace('пятница', 'пятницу').replace('суббота', 'субботу')) : '';
  return html`<div class="tr-empty"><h3>${head}</h3><p>${text}</p>${n ? html`<button class="btn line sm" data-act="day" data-d="${n.date}">${btn}${icon('arrow')}</button>` : ''}</div>`;
}

function dayList() {
  const all = classesOn(ui.date, { clubId: ui.clubId });
  const head = html`<div class="sec-h tr-dh"><h2>${dayTitle(ui.date)}</h2>${all.length ? html`<span class="t-cap">${nPlural(all.length, ['занятие', 'занятия', 'занятий'])}</span>` : ''}</div>`;
  if (!all.length) return html`<div class="tr-list">${head}${emptyDay(ui.date, all)}</div>`;
  const allPast = all.every(c => phase(c) === 'past');
  return html`<div class="tr-list">${head}${allPast ? emptyDay(ui.date, all) : ''}<div class="rows tr-rows ${allPast ? 'is-done' : ''}">${all.map(classRow)}</div></div>`;
}

function animateIn(box, dir = 0) {
  $$('.tr-dh, .tr-empty, .tr-row', box).forEach((el, i) => el.animate(
    [{ opacity: 0, transform: `translate(${dir * 14}px, 6px)` }, { opacity: 1, transform: 'none' }],
    { duration: 300, delay: Math.min(i, 8) * 28, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' }));
}

function classesView() {
  const clubs = pickClub(); pickDate();
  const el = html`<div class="tr-cls">
    ${clubs.length > 1 ? html`<div class="chips tr-clubs">${clubs.map(c => html`<button class="chip ${c.id === ui.clubId ? 'is-on' : ''}" data-act="club" data-id="${c.id}">${c.short}</button>`)}</div>` : ''}
    <div class="tr-rb">${ribbon()}</div>
    <div class="tr-day">${dayList()}</div>
  </div>`;
  const setDay = (d, dir) => {
    ui.date = d;
    $$('.tr-d', el).forEach(b => b.classList.toggle('is-on', b.dataset.d === d));
    const box = $('.tr-day', el); box.replaceChildren(dayList()); animateIn(box, dir);
    const cell = $(`.tr-d[data-d="${d}"]`, el);
    if (cell) { const sc = cell.parentElement, l = cell.offsetLeft - sc.offsetLeft, pad = 20; if (l < sc.scrollLeft + pad || l + cell.offsetWidth > sc.scrollLeft + sc.clientWidth - pad) sc.scrollTo({ left: l - sc.clientWidth / 2 + cell.offsetWidth / 2, behavior: 'smooth' }); }
  };
  bind(el, {
    day(b) { const d = b.dataset.d; if (d === ui.date) return; haptic('select'); setDay(d, d > ui.date ? 1 : -1); },
    club(b) {
      if (b.dataset.id === ui.clubId) return; haptic('select'); ui.clubId = b.dataset.id;
      $$('.tr-clubs .chip', el).forEach(x => x.classList.toggle('is-on', x === b));
      const sl = $('.tr-days', el).scrollLeft; $('.tr-rb', el).replaceChildren(ribbon()); $('.tr-days', el).scrollLeft = sl;
      const box = $('.tr-day', el); box.replaceChildren(dayList()); animateIn(box, 0);
    },
    cls(b) {
      const c = classesOn(ui.date, { clubId: ui.clubId }).find(x => x.key === b.dataset.key); if (!c) return;
      if (c.booked) return nav.push('booking', { id: c.key }, { from: b });
      openClass(c);
    },
  });
  requestAnimationFrame(() => { const cell = $('.tr-d.is-on', el); const sc = $('.tr-days', el); if (cell && sc && cell.offsetLeft + cell.offsetWidth > sc.clientWidth) sc.scrollLeft = cell.offsetLeft - 20; });
  return el;
}

/* ───────── можно ли записаться ───────── */
function access(c) {
  const m = membership(), bad = (head, text, btn = 'Выбрать абонемент', act = 'buy') => ({ ok: false, head, text, btn, act });
  if (!m) return bad('Нужен абонемент от трёх месяцев', `${NOTE_PAY} Абонемента у вас пока нет.`);
  if (m.state === 'expired') return bad('Абонемент закончился', `${NOTE_PAY} Продлите абонемент, и запись откроется.`);
  if ((m.months || 0) < 3) return bad('Групповые не входят в ваш абонемент', `${NOTE_PAY} У вас абонемент на${NB}${nPlural(m.months, ['месяц', 'месяца', 'месяцев'])}.`);
  if (m.clubId !== c.clubId) return bad(`Ваш абонемент действует ${loc(m.clubId)}`, `Чтобы ходить на групповые ${loc(c.clubId)}, нужен абонемент этого клуба.`);
  if (c.date >= m.end) return bad('Абонемент закончится раньше', `Абонемент действует до${NB}${fmtDate(m.end)}. Продлите его, чтобы записаться.`, 'Продлить абонемент', 'renew');
  if (m.frozen && c.date >= m.frozen.from && c.date < m.frozen.to) return bad('В этот день абонемент заморожен', `Заморозка идёт до${NB}${fmtDate(m.frozen.to)}. Запись откроется, когда абонемент снова начнёт действовать.`, 'Открыть абонемент', 'member');
  return { ok: true };
}

/* ───────── лист занятия ───────── */
function openClass(c) {
  const a = access(c), c0 = club(c.clubId), full = c.left === 0;
  const end = hhmm(endOf(c.date, c.time, c.durationMin));
  const body = html`<div class="cs">
    <div class="cs-when"><span class="cs-time t-num">${c.time}</span><span class="cs-day">${dayTitle(c.date)}<span>до${NB}${end} · ${c.durationMin}${NB}минут</span></span></div>
    <div class="cs-kv">
      <div class="kv"><span>Тренер</span><b>${c.trainer}</b></div>
      <div class="kv"><span>Где</span><b>${c0.short}, зал групповых занятий</b></div>
    </div>
    <div class="cs-seats">
      <div class="cs-seats-h"><span class="cs-seats-t"><b class="t-num" data-n>${c.left}</b><span>${full ? 'мест нет, все заняты' : plural(c.left, ['место свободно', 'места свободно', 'мест свободно'])}</span></span><span class="t-cap">из${NB}${c.cap}</span></div>
      <div class="meter"><i></i></div>
    </div>
    ${a.ok ? html`<p class="cs-note">${NOTE_PAY} ${NOTE_ROOM}${full ? ' Если кто-то отменит запись, место перейдёт к первой в листе ожидания.' : ''}</p>`
      : html`<div class="cs-warn"><h4>${a.head}</h4><p>${a.text}</p></div>`}
  </div>`;
  const label = a.ok ? (full ? 'Встать в лист ожидания' : `Записаться на${NB}${c.time}`) : a.btn;
  const foot = html`<button class="btn y cs-go" data-go>${label}</button>`;
  const s = openSheet({ title: c.title, body, foot });
  requestAnimationFrame(() => requestAnimationFrame(() => { $('.meter>i', body).style.transform = `scaleX(${(c.cap - c.left) / c.cap})`; }));
  const n = $('[data-n]', body); if (n && !full) countUp(n, c.left, { from: c.cap, dur: 800 });
  const go = foot;
  go.addEventListener('click', () => {
    if (!a.ok) {
      haptic('medium'); s.close();
      if (a.act === 'member') return nav.push('membership', {});
      return openBuy(a.act === 'renew' ? { renew: true } : { clubId: c.clubId }, go);
    }
    if (go.classList.contains('is-done')) return;
    const pos = full ? waitPos(c.key) : 0;
    book({ id: c.key, kind: 'class', date: c.date, time: c.time, title: c.title, trainer: c.trainer, clubId: c.clubId, hallId: c.hallId, classId: c.id, durationMin: c.durationMin, ...(full ? { waitlist: true, waitPos: pos } : {}) });
    haptic('success');
    go.classList.add('is-done');
    go.replaceChildren(html`<span class="cs-done">${icon('check')}${full ? `Вы в листе ожидания, ${pos}-я` : 'Вы записаны'}</span>`);
    setTimeout(() => {
      s.close();
      toast(full ? `Вы в листе ожидания на${NB}${c.time}` : `Вы записаны на${NB}${c.time}, ${c.title}`, { action: { label: 'Отменить', fn: () => { unbook(c.key); haptic('light'); toast('Запись отменена'); } } });
    }, 900);
  });
  return s;
}

/* ───────── вкладка ───────── */
defineScreen('train', {
  render() {
    const women = hasClasses();
    const seg = women ? (store.get().flags.trainSeg || 'classes') : 'trainers';
    const el = html`<div class="scroll top-pad tr">
      <div class="wrap tr-head ${ui.first ? 'rise' : ''}"><h1 class="t-display">Тренировки</h1></div>
      ${women ? html`<div class="wrap tr-seg ${ui.first ? 'rise' : ''}"></div>` : ''}
      <div class="tr-body ${ui.first ? 'rise' : ''}"></div>
    </div>`;
    const bodyEl = $('.tr-body', el);
    const show = (id, anim) => {
      bodyEl.replaceChildren(id === 'trainers' ? trainersView() : classesView());
      bodyEl.classList.toggle('is-trainers', id === 'trainers');
      if (anim) bodyEl.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.16,1,.3,1)' });
    };
    if (women) $('.tr-seg', el).appendChild(segmented([{ id: 'classes', label: 'Групповые' }, { id: 'trainers', label: 'Тренеры' }], seg, id => {
      // выбор запоминаем без перерисовки всей вкладки: ползунок доезжает, содержимое меняется на месте
      store.get().flags.trainSeg = id; save(); show(id, true);
    }));
    show(seg, false);
    if (ui.first) { ui.first = false; rise(el); }
    return el;
  },
  onShow() { if (ui.date && ui.date < today()) ui.date = null; },
});

/* ───────── экран своей записи (групповое или персональная) ───────── */
const relWhen = b => {
  const s = at(b.date, b.time), n = Date.now(), min = Math.round((s - n) / 60000), dd = daysBetween(today(), b.date);
  if (min <= 0 && n < endOf(b.date, b.time, b.durationMin || 60)) return 'Идёт сейчас';
  if (min <= 0) return 'Уже прошло';
  if (dd === 0) return min < 60 ? `Через ${nPlural(min, ['минуту', 'минуты', 'минут'])}` : `Через ${nPlural(Math.round(min / 60), ['час', 'часа', 'часов'])}`;
  if (dd === 1) return 'Завтра';
  if (dd === 2) return 'Послезавтра';
  return `Через ${nPlural(dd, ['день', 'дня', 'дней'])}`;
};
const icsText = s => String(s).replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\n/g, '\\n');
const icsTime = d => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00`;
function icsFor(b) {
  const c = club(b.clubId), s = at(b.date, b.time), e = endOf(b.date, b.time, b.durationMin || 60), now = new Date();
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Atletica//Club app//RU', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${b.id.replace(/[^\w@.-]/g, '')}@atletica`, `DTSTAMP:${stamp}`, `DTSTART:${icsTime(s)}`, `DTEND:${icsTime(e)}`,
    `SUMMARY:${icsText(`${b.title}, Atletica`)}`, `LOCATION:${icsText(c.addressFull || c.address)}`,
    `DESCRIPTION:${icsText(b.kind === 'pt' ? `Тренер: ${b.trainer}` : `Тренер: ${b.trainer}. ${NOTE_ROOM}`)}`,
    'BEGIN:VALARM', 'TRIGGER:-PT1H', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(b.title)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
function saveIcs(b) {
  const blob = new Blob([icsFor(b)], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `atletica-${b.date}-${b.time.replace(':', '')}.ics`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  haptic('light'); toast('Откройте файл, и запись появится в календаре');
}

defineScreen('booking', {
  live: true,
  render(params, ctx) {
    const b = bookingOf(params.id);
    if (!b) { setTimeout(() => ctx.close(), 0); return page({ title: '', large: false, plain: true }); }
    const c = club(b.clubId), pt = b.kind === 'pt', tr = pt ? trainer(b.trainerId) : null;
    const hall = pt && tr ? DATA.CLUBS.flatMap(x => x.halls).find(h => h.id === tr.hallId) : hallOf(b.clubId);
    const hero = pt ? (tr?.photo || clubHero(b.clubId)) : (clubPhotos(b.clubId, 'women').find(p => p.zone === 'group_room')?.src || clubHero(b.clubId));
    const end = hhmm(endOf(b.date, b.time, b.durationMin || 60));
    const rel = relWhen(b), past = rel === 'Уже прошло';
    const lc = loadCurve(b.clubId, side(), toDate(b.date)).find(p => p.h === +b.time.slice(0, 2));
    const where = pt ? `${c.short}, ${c.sharedHall ? hall?.floor + NB + 'этаж' : (hall?.name || '').toLowerCase() + ', ' + hall?.floor + NB + 'этаж'}` : `${c.short}, зал групповых занятий`;
    const status = b.waitlist ? 'В листе ожидания' : 'Вы записаны';
    const body = html`<div class="bkp">
      <header class="bkp-hero">${photo(hero, { cls: `bkp-ph ${pt ? 'is-pt' : ''}`, shade: true })}
        <div class="bkp-ht"><span class="tag ${b.waitlist ? 'bone' : 'y'}">${b.waitlist ? '' : icon('check')}${status}</span><h1 class="t-display">${b.title}</h1></div></header>
      <div class="wrap bkp-when rise"><span class="bkp-time t-num">${b.time}</span>
        <span class="bkp-wt"><b class="${past ? 'mute' : ''}">${rel}</b><span>${dayTitle(b.date)}</span><span>до${NB}${end}</span></span></div>
      ${b.waitlist ? html`<p class="wrap bkp-wait rise">В листе ожидания, вы ${b.waitPos}-я. Если кто-то отменит запись, место перейдёт к вам и придёт уведомление.</p>` : ''}
      <div class="rows bkp-rows rise">
        ${pt && tr ? html`<button class="row" data-act="trainer"><span class="row-main"><span class="row-s">Тренер</span><span class="row-t">${b.trainer}</span></span><span class="row-end">${icon('chev')}</span></button>`
          : html`<div class="row"><span class="row-main"><span class="row-s">Тренер</span><span class="row-t">${b.trainer || 'Тренер клуба'}</span></span>${b.durationMin ? html`<span class="row-end"><span class="row-val">${b.durationMin}${NB}мин</span></span>` : ''}</div>`}
        <button class="row" data-act="club"><span class="row-main"><span class="row-s">${where}</span><span class="row-t">${c.address}</span></span><span class="row-end">${icon('chev')}</span></button>
        ${lc ? html`<div class="row"><span class="row-main"><span class="row-s">Загруженность клуба</span><span class="row-t">Обычно в это время ${loadWord(lc.v) === 'час пик' ? 'час пик' : loadWord(lc.v)}</span></span><span class="bkp-lv" style="--v:${lc.v}"><i></i></span></div>` : ''}
      </div>
      <div class="rows flush bkp-acts rise">
        ${!env.native && !past ? html`<button class="row" data-act="ics"><span class="row-main"><span class="row-t">Добавить в календарь</span></span><span class="row-end">${icon('calendar')}</span></button>` : ''}
        ${!past ? html`<button class="row" data-act="cancel"><span class="row-main"><span class="row-t red">${b.waitlist ? 'Выйти из листа ожидания' : 'Отменить запись'}</span></span></button>` : ''}
      </div>
      ${pt ? html`<p class="wrap bkp-note rise">Стоимость подтвердит тренер.</p>` : ''}
    </div>`;
    bind(body, {
      club: el => nav.push('club', { id: b.clubId }, { from: el }),
      trainer: el => nav.push('trainer', { id: b.trainerId }, { from: el }),
      ics: () => saveIcs(b),
      async cancel() {
        const ok = await confirmSheet({ title: b.waitlist ? 'Выйти из листа ожидания?' : 'Отменить запись?', text: `${b.title}, ${relDayWord(b.date)} в${NB}${b.time}.`, ok: b.waitlist ? 'Выйти' : 'Отменить запись', cancel: 'Оставить', danger: true });
        if (!ok) return;
        ctx.close(); unbook(b.id);
        toast(b.waitlist ? 'Вы вышли из листа ожидания' : 'Запись отменена', { action: { label: 'Вернуть', fn: () => { book(b); haptic('success'); } } });
      },
    });
    const el = page({ title: b.title, large: false, clear: true, plain: true, body });
    return rise(el);
  },
});
const relDayWord = d => { const n = daysBetween(today(), d); return n === 0 ? 'сегодня' : n === 1 ? 'завтра' : `${WD_IN[toDate(d).getDay()]}, ${fmtDate(d)},`; };
