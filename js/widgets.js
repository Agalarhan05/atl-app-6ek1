// Общие блоки Atletica: лента загруженности дня, неделя мужских и женских дней, карта абонемента, ритм недели.
import { html, raw, icon, $, $$, haptic, odometer, fmtDate, weekday, hm, nPlural, DAYS, toDate, iso, cap } from './ui.js';
import { hallStatus, loadToday, loadWord, weekPlan, side, sideWord, membership, rhythm, today } from './model.js';

const hh = h => `${String(h % 24).padStart(2, '0')}:00`;
const closeWord = d => (d.getHours() === 0 && d.getMinutes() === 0 ? 'до полуночи' : `до ${hm(d)}`);
const dayWord = d => { const n = Math.round((toDate(iso(d)) - toDate(today())) / 864e5); return n === 0 ? 'сегодня' : n === 1 ? 'завтра' : `в ${['воскресенье', 'понедельник', 'вторник', 'среду', 'четверг', 'пятницу', 'субботу'][d.getDay()]}`; };

/** Слова о состоянии зала: {open, head, tail, line, poster:[строка1, строка2]} */
export function statusWords(clubId, sd = side(), d = new Date()) {
  const s = hallStatus(clubId, sd, d);
  if (s.open) return { ...s, head: 'Открыто', tail: closeWord(s.closeAt), line: `Открыто ${closeWord(s.closeAt)}`, poster: ['Открыто', closeWord(s.closeAt)] };
  const when = s.openAt ? `${dayWord(s.openAt)} с ${hm(s.openAt)}` : '';
  if (s.shared && !s.mineToday) { const other = sideWord(sd === 'men' ? 'women' : 'men', 'day'); return { ...s, head: other, tail: `${sideWord(sd, 'adj')} — ${when}`, line: `Сегодня ${other.toLowerCase()}`, poster: [other.split(' ')[0], 'день'] }; }
  const sameDay = s.openAt && iso(s.openAt) === iso(d);
  return { ...s, head: 'Закрыто', tail: sameDay ? `откроется в ${hm(s.openAt)}` : `откроется ${when}`, line: `Закрыто, откроется ${sameDay ? 'в ' + hm(s.openAt) : when}`, poster: ['Закрыто', sameDay ? `до ${hm(s.openAt)}` : `до ${hm(s.openAt)}`] };
}

/** Лента дня: загруженность зала по часам. Столбцы дорисовываются, по ним можно вести пальцем.
 *  dayRibbon(clubId, {sd, date, caption:true}) → Element */
export function dayRibbon(clubId, { sd = side(), date = new Date(), caption = true } = {}) {
  const { curve, now, best } = loadToday(clubId, sd, date);
  if (!curve.length) return html`<div class="rb is-empty"></div>`;
  const isToday = iso(date) === today(), H = date.getHours();
  const capNow = () => (isToday && now ? { t: 'Сейчас ' + loadWord(now.v), s: best && best.from > H ? `Свободнее всего с ${hh(best.from).slice(0, 2)} до ${hh(best.to).slice(0, 2)}` : 'Обычная загруженность в этот день' } : { t: best ? `Свободнее всего с ${hh(best.from).slice(0, 2)} до ${hh(best.to).slice(0, 2)}` : 'Загруженность по часам', s: 'Обычная загруженность в этот день' });
  const c0 = capNow();
  const el = html`<div class="rb">
    ${caption ? html`<div class="rb-cap"><div class="rb-t">${c0.t}</div><div class="rb-s">${c0.s}</div></div>` : ''}
    <div class="rb-bars">${curve.map((p, i) => html`<i class="rb-b ${isToday && p.h < H ? 'is-past' : ''} ${isToday && p.h === H ? 'is-now' : ''} ${best && p.h >= best.from && p.h < best.to && !(isToday && p.h <= H) ? 'is-best' : ''}" data-h="${p.h}" data-v="${p.v}" style="height:${Math.round(p.v * 100)}%;transition-delay:${i * 16}ms"></i>`)}</div>
    <div class="rb-axis">${curve.map(p => html`<span>${p.h % 3 === 0 || p.h === curve[0].h ? String(p.h).padStart(2, '0') : ''}</span>`)}</div>
  </div>`;
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('is-in')));
  const bars = $('.rb-bars', el), t = $('.rb-t', el), s = $('.rb-s', el);
  let last = null;
  const pick = x => {
    const r = bars.getBoundingClientRect(), i = Math.max(0, Math.min(curve.length - 1, Math.floor((x - r.left) / r.width * curve.length))), p = curve[i];
    if (last === i) return; last = i; haptic('select');
    $$('.rb-b', bars).forEach((b, k) => b.classList.toggle('is-pick', k === i)); bars.classList.add('is-scrub');
    if (t) { t.textContent = `${hh(p.h)} — ${loadWord(p.v)}`; s.textContent = isToday && p.h < H ? 'Этот час уже прошёл' : 'Обычно в это время'; }
  };
  const stop = () => { last = null; bars.classList.remove('is-scrub'); $$('.rb-b', bars).forEach(b => b.classList.remove('is-pick')); if (t) { const c = capNow(); t.textContent = c.t; s.textContent = c.s; } };
  bars.addEventListener('pointerdown', e => { bars.setPointerCapture(e.pointerId); pick(e.clientX); });
  bars.addEventListener('pointermove', e => { if (bars.hasPointerCapture(e.pointerId)) pick(e.clientX); });
  bars.addEventListener('pointerup', stop); bars.addEventListener('pointercancel', stop);
  return el;
}

/** Неделя: чей день в зале (для клубов, где зал один на всех). weekStrip(clubId, {sd, onPick}) → Element */
export function weekStrip(clubId, { sd = side(), n = 7 } = {}) {
  const plan = weekPlan(clubId, sd, new Date(), n);
  return html`<div class="wk">${plan.map((d, i) => html`<div class="wk-d ${d.mine ? 'is-mine' : 'is-other'} ${i === 0 ? 'is-today' : ''}">
    <span class="wk-w">${weekday(d.date, true)}</span><span class="wk-n">${toDate(d.date).getDate()}</span>
    <span class="wk-o">${d.owner === 'both' ? (d.hours ? d.hours.open.slice(0, 5) : '') : d.owner === 'men' ? 'муж' : 'жен'}</span></div>`)}</div>`;
}

/** Карта абонемента — жёлтая плита со срезанным углом. memberCard({big}) → Element | null */
export function memberCard({ compact = false } = {}) {
  const m = membership(); if (!m) return null;
  const el = html`<button class="mcard cut ${compact ? 'is-compact' : ''} is-${m.state}" data-act="membership">
    <span class="mcard-top"><span>${m.club.short}</span><span>${m.state === 'frozen' ? 'Заморожен' : m.state === 'soon' ? 'Скоро закончится' : m.hall?.kind && !m.club.sharedHall ? cap(sideWord(m.hall.kind, 'adj')) + ' зал' : 'Абонемент'}</span></span>
    <span class="mcard-num"><b class="t-num" data-odo></b><span>${nPlural(m.left, DAYS).replace(/^\d+\s/, '')}<br>${m.left % 10 === 1 && m.left % 100 !== 11 ? 'остался' : 'осталось'}</span></span>
    <span class="meter on-y"><i style="transform:scaleX(${1 - m.pct})"></i></span>
    <span class="mcard-bot"><span>${m.title}</span><span>до ${fmtDate(m.end, { year: true })}</span></span>
  </button>`;
  odometer($('[data-odo]', el), String(m.left), { from0: true, dur: 900 });
  return el;
}

/** Ритм недели: семь дней, цель три тренировки. weekRhythm() → Element */
export function weekRhythm() {
  const r = rhythm();
  const left = Math.max(0, r.goal - r.count);
  const msg = r.total === 0 ? 'Первая тренировка откроет счёт' : left === 0 ? 'Норма недели выполнена' : `${left === 1 ? 'Ещё одна тренировка' : 'Ещё ' + left + ' тренировки'} до нормы недели`;
  return html`<button class="rh" data-act="stats">
    <span class="rh-days">${r.week.map(d => html`<span class="rh-d ${d.on ? 'is-on' : ''} ${d.today ? 'is-today' : ''} ${d.future ? 'is-future' : ''}"><i>${d.on ? icon('check') : ''}</i><em>${weekday(d.date, true)}</em></span>`)}</span>
    <span class="rh-row"><span class="rh-msg">${msg}</span>${r.streak > 1 ? html`<span class="rh-streak">${icon('flame')}${nPlural(r.streak, ['неделя', 'недели', 'недель'])} подряд</span>` : ''}</span>
  </button>`;
}
