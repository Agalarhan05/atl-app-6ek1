// «Ритм» — личная история человека в клубе: недели подряд, эта неделя, полгода по дням, недели, своё время, итоги.
// Только то, что знает турникет: когда пришёл, сколько пробыл, в какой клуб.
import { html, raw, icon, bind, defineScreen, nav, page, $, $$, haptic, odometer, nPlural, plural, fmtDate, weekday, iso, toDate, addDays, cap } from '../ui.js';
import { store, rhythm, membership, myClub, club, loadToday, wdOf, today } from '../model.js';
import { openPass } from './pass.js';
import { openBuy } from './buy.js';

/* ───────── чистые расчёты по посещениям ───────── */
const TR = ['тренировка', 'тренировки', 'тренировок'];
const WEEKS = ['неделя', 'недели', 'недель'];
const MON_IN = ['январе', 'феврале', 'марте', 'апреле', 'мае', 'июне', 'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре'];
const MON_S = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const WD_DAT = ['', 'понедельникам', 'вторникам', 'средам', 'четвергам', 'пятницам', 'субботам', 'воскресеньям'];
const WD_S = ['', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
const dec = n => String(Math.round(n * 10) / 10).replace('.', ',');
const mondayOf = d => addDays(toDate(iso(d)), -(wdOf(d) - 1));
const hh = h => `${String(h % 24).padStart(2, '0')}:00`;

/** Дни с тренировками: Map(iso → {min, t, clubId}); в один день — первый вход, минуты складываются */
function byDay(visits) {
  const m = new Map();
  [...visits].sort((a, b) => a.t.localeCompare(b.t)).forEach(v => {
    const k = iso(v.t), x = m.get(k);
    if (x) x.min += v.min || 0; else m.set(k, { min: v.min || 0, t: v.t, clubId: v.clubId });
  });
  return m;
}
/** Самая длинная серия недель подряд с хотя бы одной тренировкой */
function longestStreak(days) {
  const weeks = [...new Set([...days.keys()].map(d => iso(mondayOf(d))))].sort();
  let best = 0, run = 0, prev = null;
  weeks.forEach(w => { run = prev && iso(addDays(prev, 7)) === w ? run + 1 : 1; best = Math.max(best, run); prev = w; });
  return best;
}
/** Первая тренировка текущей серии (для подписи «с 14 апреля») */
function streakSince(days, streak, countThisWeek) {
  if (streak < 1) return null;
  const mon = addDays(mondayOf(new Date()), -7 * (streak - (countThisWeek ? 1 : 0)));
  const end = iso(addDays(mon, 7));
  return [...days.keys()].sort().find(d => d >= iso(mon) && d < end) || null;
}
const monthCount = (days, y, mo) => [...days.keys()].filter(d => { const x = toDate(d); return x.getFullYear() === y && x.getMonth() === mo; }).length;
/** Распределение входов по часам 6..23 и по дням недели 1..7 */
function habits(visits) {
  const hours = Array.from({ length: 18 }, (_, i) => ({ h: i + 6, n: 0 })), wds = Array.from({ length: 7 }, (_, i) => ({ wd: i + 1, n: 0 }));
  visits.forEach(v => { const d = new Date(v.t), h = d.getHours(); if (h >= 6) hours[h - 6].n++; wds[wdOf(d) - 1].n++; });
  return { hours, wds };
}
function habitLine({ hours, wds }) {
  const top = hours.reduce((a, b) => (b.n > a.n ? b : a)), sorted = [...wds].sort((a, b) => b.n - a.n);
  const two = sorted[1].n >= sorted[0].n * .8 ? [sorted[0], sorted[1]].sort((a, b) => a.wd - b.wd) : [sorted[0]];
  return `Чаще всего вы приходите в ${top.h} ${plural(top.h, ['час', 'часа', 'часов'])} по ${two.map(x => WD_DAT[x.wd]).join(' и ')}`;
}
function favClub(visits) {
  const c = {}; visits.forEach(v => { c[v.clubId] = (c[v.clubId] || 0) + 1; });
  const id = Object.keys(c).sort((a, b) => c[b] - c[a])[0];
  return id ? { id, share: c[id] / visits.length } : null;
}
const avg = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);

/* ───────── график рисуется один раз при появлении ───────── */
let io = null;
function onSeen(el) {
  if (!('IntersectionObserver' in window)) { requestAnimationFrame(() => el.classList.add('is-in')); return; }
  io = io || new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }), { threshold: .15 });
  io.observe(el);
}
/** Ведение пальцем по столбцам: pick(i) / pick(null) на отпускании */
function scrub(bars, n, pick) {
  let last = -1, on = false;
  const at = x => { const r = bars.getBoundingClientRect(); const i = Math.max(0, Math.min(n - 1, Math.floor((x - r.left) / r.width * n))); if (i !== last) { last = i; haptic('select'); pick(i); } };
  const stop = () => { if (!on) return; on = false; last = -1; pick(null); };
  bars.addEventListener('pointerdown', e => { on = true; try { bars.setPointerCapture(e.pointerId); } catch { /* синтетическое касание */ } at(e.clientX); });
  bars.addEventListener('pointermove', e => { if (on) at(e.clientX); });
  bars.addEventListener('pointerup', stop); bars.addEventListener('pointercancel', stop); bars.addEventListener('lostpointercapture', stop);
}

/* ───────── 1. Главное число ───────── */
function hero(r, days) {
  const d = new Date(), monthN = monthCount(days, d.getFullYear(), d.getMonth());
  const pm = new Date(d.getFullYear(), d.getMonth() - 1, 1), prevN = monthCount(days, pm.getFullYear(), pm.getMonth());
  let n, unit, line, sub;
  if (r.streak >= 2) {
    const since = streakSince(days, r.streak, r.count);
    n = r.streak; unit = [plural(n, WEEKS), 'подряд'];
    line = `Вы приходите хотя бы раз в неделю${since ? ' с\u00a0' + fmtDate(since, { year: toDate(since).getFullYear() !== d.getFullYear() }) : ''}`;
    const fz = membership()?.state === 'frozen' ? membership().frozen : null;
    sub = r.count ? 'Эта неделя уже в счёте' : fz ? `Абонемент заморожен до ${fmtDate(fz.to)}` : 'Чтобы серия продолжилась, достаточно прийти до воскресенья';
  } else {
    const first = [...days.keys()].sort()[0], fv = days.get(first);
    n = monthN; unit = [plural(n, TR), `в ${MON_IN[d.getMonth()]}`];
    line = days.size <= 2 ? `Вы впервые пришли в клуб ${fmtDate(first)} в ${new Date(fv.t).toTimeString().slice(0, 5)}` : prevN ? `В ${MON_IN[pm.getMonth()]} было ${nPlural(prevN, TR)}` : `Всего в клубе ${nPlural(days.size, TR)}`;
    sub = r.count ? 'Каждая неделя с тренировкой продлевает серию' : 'Одна тренировка на этой неделе начнёт серию';
  }
  const el = html`<section class="sx-hero">
    <div class="sx-big"><b class="t-num" data-odo></b><span>${unit[0]}<br>${unit[1]}</span></div>
    <p class="sx-line">${line}</p><p class="sx-sub">${sub}</p>
  </section>`;
  odometer($('[data-odo]', el), String(n), { from0: true, dur: 900 });
  return el;
}

/* ───────── 2. Эта неделя ───────── */
function thisWeek(r, days) {
  const left = Math.max(0, r.goal - r.count);
  const msg = left === 0 ? 'Норма недели выполнена' : membership()?.state === 'frozen' ? 'Абонемент заморожен, норма недели подождёт' : r.count === 0 ? 'До нормы недели три тренировки' : left === 1 ? 'Ещё одна тренировка до нормы недели' : 'Ещё две тренировки до нормы недели';
  const el = html`<section class="sx-sec sx-week">
    <div class="sx-k"><span>Эта неделя</span><span class="t-num sx-of"><b>${r.count}</b> из ${r.goal}</span></div>
    <h2 class="sx-t">${msg}</h2>
    <div class="sx-days">${r.week.map((d, i) => { const v = days.get(d.date); return html`<div class="sx-d ${d.on ? 'is-on' : ''} ${d.today ? 'is-today' : ''} ${d.future ? 'is-future' : ''}" style="--i:${i}">
      <i>${d.on ? icon('check') : ''}</i><em>${weekday(d.date, true)}</em><small>${v ? v.min + ' мин' : d.today ? 'сегодня' : ''}</small></div>`; })}</div>
  </section>`;
  onSeen($('.sx-days', el));
  return el;
}

/* ───────── 3. Полгода по дням ───────── */
const HM_W = 26;
function heatmap(days, { sample = false } = {}) {
  const mon0 = addDays(mondayOf(new Date()), -7 * (HM_W - 1)), t = today();
  const cols = Array.from({ length: HM_W }, (_, c) => Array.from({ length: 7 }, (_, r) => iso(addDays(mon0, c * 7 + r))));
  const months = cols.map((col, c) => { const f = col.find(d => d.endsWith('-01')); return c === 0 ? MON_S[toDate(col[0]).getMonth()] : f ? MON_S[toDate(f).getMonth()] : ''; });
  if (months[1] && months[0]) months[0] = '';   // не налезать подписями
  const inRange = cols.flat().filter(d => days.has(d) && d <= t).length;
  const lvl = m => (m >= 85 ? 3 : m >= 65 ? 2 : 1);
  const el = html`<section class="sx-sec sx-hm ${sample ? 'is-sample' : ''}">
    <div class="sx-k"><span>Полгода по дням</span></div>
    <div class="sx-cap"><h2 class="sx-t">${sample ? 'Каждая тренировка ляжет сюда квадратом' : nPlural(inRange, TR) + ' за полгода'}</h2><p class="sx-s">${sample ? 'Чем дольше вы в зале, тем ярче день' : 'Нажмите на день, чтобы увидеть время'}</p></div>
    <div class="hm">
      <div class="hm-wd"><span></span>${WD_S.slice(1).map((w, i) => html`<span>${i % 2 === 0 ? w : ''}</span>`)}</div>
      <div class="hm-sc"><div class="hm-in">
        <div class="hm-mo">${months.map(m => html`<span>${m}</span>`)}</div>
        <div class="hm-g">${cols.map((col, c) => html`<div class="hm-col" style="--c:${c}">${col.map(d => { const v = days.get(d); return html`<i class="hm-c ${d > t ? 'is-future' : v ? 'l' + lvl(v.min) : ''} ${d === t ? 'is-today' : ''}" data-d="${d}"></i>`; })}</div>`)}</div>
      </div></div>
    </div>
  </section>`;
  const sc = $('.hm-sc', el), g = $('.hm-g', el), tt = $('.sx-t', el), ss = $('.sx-s', el);
  const toEnd = () => { sc.scrollLeft = sc.scrollWidth; };
  requestAnimationFrame(toEnd); setTimeout(toEnd, 60);
  onSeen(g);
  if (sample) return el;
  let cur = null;
  const pick = cell => {
    if (!cell || cell === cur || cell.classList.contains('is-future')) return;
    cur?.classList.remove('is-pick'); cur = cell; cell.classList.add('is-pick'); haptic('select');
    const d = cell.dataset.d, v = days.get(d);
    tt.textContent = cap(`${weekday(d)}, ${fmtDate(d)}`);
    ss.textContent = v ? `${nPlural(v.min, ['минута', 'минуты', 'минут'])} в зале, вход в ${new Date(v.t).toTimeString().slice(0, 5)}` : d === t ? 'Сегодня вы ещё не были в зале' : 'В этот день без тренировки';
  };
  const cellAt = (x, y) => document.elementFromPoint(x, y)?.closest?.('.hm-c');
  // касание выбирает день; удержание и ведение пальцем ведёт по дням (прокрутка карты при этом не мешает)
  let hold = null, drag = false, x0 = 0, y0 = 0;
  g.addEventListener('pointerdown', e => {
    x0 = e.clientX; y0 = e.clientY; pick(cellAt(e.clientX, e.clientY));
    drag = e.pointerType === 'mouse';
    clearTimeout(hold); hold = setTimeout(() => { drag = true; }, 260);
  });
  g.addEventListener('pointermove', e => {
    if (!drag && Math.hypot(e.clientX - x0, e.clientY - y0) > 8) clearTimeout(hold);
    if (drag && (e.buttons || e.pointerType !== 'mouse')) pick(cellAt(e.clientX, e.clientY));
  });
  const end = () => { clearTimeout(hold); drag = false; };
  g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
  g.addEventListener('touchmove', e => { if (drag) { e.preventDefault(); const p = e.touches[0]; pick(cellAt(p.clientX, p.clientY)); } }, { passive: false });
  return el;
}

/* ───────── 4. Тренировок в неделю ───────── */
function weekBars(r, { sample = false } = {}) {
  const ws = r.weeks, max = Math.max(4, ...ws), mon = mondayOf(new Date());
  const done = ws.slice(0, 11), a = avg(done.slice(-4)), b = avg(done.slice(-8, -4));
  const head = `В среднем ${dec(a)} в неделю`;
  const sub = b === 0 && a === 0 ? 'Норма клуба: три тренировки в неделю' : Math.abs(a - b) < .05 ? 'Так же, как месяц назад' : `Месяц назад было ${dec(b)}`;
  const wkLabel = i => { const m = addDays(mon, -7 * (11 - i)); return `${m.getDate()} ${MON_S[m.getMonth()]}`; };
  const el = html`<section class="sx-sec sx-wb ${sample ? 'is-sample' : ''}">
    <div class="sx-k"><span>Тренировок в неделю</span></div>
    <div class="sx-cap"><h2 class="sx-t">${head}</h2><p class="sx-s">${sub}</p></div>
    <div class="ch">
      <div class="ch-goal" style="bottom:${(r.goal / max) * 100}%"><span>норма ${r.goal}</span></div>
      <div class="ch-bars">${ws.map((n, i) => html`<i class="ch-b ${i === 11 ? 'is-now' : n >= r.goal ? 'is-met' : ''} ${n === 0 ? 'is-zero' : ''}" style="height:${n ? (n / max) * 100 : 0}%;--i:${i}"></i>`)}</div>
    </div>
    <div class="ch-ax">${ws.map((_, i) => html`<span>${i === 11 ? 'эта' : i % 4 === 0 ? wkLabel(i) : ''}</span>`)}</div>
  </section>`;
  const bars = $('.ch-bars', el);
  onSeen($('.ch', el));
  if (sample) return el;
  const tt = $('.sx-t', el), ss = $('.sx-s', el);
  scrub(bars, 12, i => {
    $$('.ch-b', bars).forEach((x, k) => x.classList.toggle('is-pick', k === i)); bars.classList.toggle('is-scrub', i != null);
    if (i == null) { tt.textContent = head; ss.textContent = sub; return; }
    const m = addDays(mon, -7 * (11 - i)), e = addDays(m, 6);
    tt.textContent = ws[i] ? nPlural(ws[i], TR) : 'Без тренировок';
    ss.textContent = i === 11 ? 'Эта неделя' : `Неделя с ${fmtDate(m)} по ${fmtDate(e)}`;
  });
  return el;
}

/* ───────── 5. Ваше время ───────── */
function yourTime(visits) {
  const hb = habits(visits), maxH = Math.max(...hb.hours.map(x => x.n)), maxW = Math.max(...hb.wds.map(x => x.n));
  const topH = hb.hours.findIndex(x => x.n === maxH), line = habitLine(hb);
  const el = html`<section class="sx-sec sx-time">
    <div class="sx-k"><span>Ваше время</span></div>
    <div class="sx-cap"><h2 class="sx-t">${line}</h2><p class="sx-s">Время входа по всем тренировкам</p></div>
    <div class="hr-ch"><div class="hr-bars">${hb.hours.map((x, i) => html`<i class="ch-b ${i === topH ? 'is-top' : ''} ${x.n === 0 ? 'is-zero' : ''}" style="height:${x.n ? Math.max(4, (x.n / maxH) * 100) : 0}%;--i:${i}"></i>`)}</div></div>
    <div class="ch-ax hr-ax">${hb.hours.map(x => html`<span>${x.h % 3 === 0 ? String(x.h).padStart(2, '0') : ''}</span>`)}</div>
    <div class="wdb">${hb.wds.map((x, i) => html`<div class="wdb-r"><span class="wdb-l">${WD_S[x.wd]}</span><span class="wdb-t"><i class="${x.n === maxW ? 'is-top' : ''}" style="transform:scaleX(${maxW ? x.n / maxW : 0});--i:${i}"></i></span><span class="wdb-n t-num">${x.n}</span></div>`)}</div>
  </section>`;
  onSeen($('.hr-ch', el)); onSeen($('.wdb', el));
  const bars = $('.hr-bars', el), tt = $('.sx-t', el), ss = $('.sx-s', el);
  scrub(bars, hb.hours.length, i => {
    $$('.ch-b', bars).forEach((x, k) => x.classList.toggle('is-pick', k === i)); bars.classList.toggle('is-scrub', i != null);
    if (i == null) { tt.textContent = line; ss.textContent = 'Время входа по всем тренировкам'; return; }
    const x = hb.hours[i];
    tt.textContent = `С ${hh(x.h)} до ${hh(x.h + 1)}`;
    ss.textContent = x.n ? `${nPlural(x.n, ['вход', 'входа', 'входов'])} в этот час за всё время` : 'В этот час вы не приходили';
  });
  return el;
}

/* ───────── 6. Итоги строками ───────── */
function totals(visits, days) {
  const mins = visits.reduce((s, v) => s + (v.min || 0), 0), fav = favClub(visits), first = [...days.keys()].sort()[0], ls = longestStreak(days);
  const c = fav && club(fav.id);
  return html`<section class="sx-sec sx-tot"><div class="sx-k"><span>За всё время</span></div>
    <div class="rows">
      <div class="row"><span class="row-main"><span class="row-t">Тренировок</span><span class="row-s">Первая ${fmtDate(first, { year: true })}</span></span><span class="row-end"><span class="row-val sx-v">${days.size}</span></span></div>
      <div class="row"><span class="row-main"><span class="row-t">Часов в зале</span><span class="row-s">В среднем ${nPlural(Math.round(mins / Math.max(1, visits.length)), ['минута', 'минуты', 'минут'])} за раз</span></span><span class="row-end"><span class="row-val sx-v">${mins < 600 ? dec(mins / 60) : Math.round(mins / 60)}</span></span></div>
      <div class="row"><span class="row-main"><span class="row-t">Самая длинная серия</span><span class="row-s">Без пропущенных недель</span></span><span class="row-end"><span class="row-val sx-v">${ls}</span><span class="sx-u">${plural(ls, ['неделя', 'недели', 'недель'])}</span></span></div>
      ${c ? html`<button class="row" data-act="club" data-id="${c.id}"><span class="row-main"><span class="row-t">Любимый клуб</span><span class="row-s">${c.short}, ${Math.round(fav.share * 100)} % тренировок</span></span><span class="row-end">${icon('chev')}</span></button>` : ''}
    </div></section>`;
}

/* ───────── 7. Возвращающее действие ───────── */
function nudge(r) {
  const m = membership(), visitedToday = r.week.some(d => d.today && d.on);
  if (!m || m.state === 'expired') return html`<section class="sx-sec sx-cta"><h2 class="sx-t">Абонемент закончился</h2><p class="sx-s">Продлите, и ритм продолжится с той же недели</p><button class="btn y" data-act="renew">Продлить абонемент</button></section>`;
  if (m.state === 'frozen') return html`<section class="sx-sec sx-cta"><h2 class="sx-t">Абонемент заморожен до ${fmtDate(m.frozen.to)}</h2><p class="sx-s">Разморозить можно в любой день, неиспользованные дни вернутся в запас</p><button class="btn line" data-act="membership">Открыть абонемент</button></section>`;
  if (visitedToday) return html`<section class="sx-sec sx-cta"><h2 class="sx-t">Сегодня вы уже были в зале</h2><p class="sx-s">${r.count >= r.goal ? 'Норма недели выполнена, следующая начнётся в понедельник' : 'Тренировка засчитана в эту неделю'}</p></section>`;
  const { best } = loadToday(myClub().id);
  const bestLine = best ? `Сегодня в зале свободнее всего с ${hh(best.from)} до ${best.to >= 24 ? 'полуночи' : hh(best.to)}` : 'Следующая тренировка ляжет в эту неделю';
  if (r.count >= r.goal) return html`<section class="sx-sec sx-cta"><h2 class="sx-t">${bestLine}</h2><p class="sx-s">Норма недели уже выполнена, эта тренировка будет сверху</p><button class="btn line" data-act="pass">${icon('qr')}Открыть пропуск</button></section>`;
  return html`<section class="sx-sec sx-cta"><h2 class="sx-t">${bestLine}</h2><p class="sx-s">Обычная загруженность в этот день</p><button class="btn y" data-act="pass">${icon('qr')}Открыть пропуск</button></section>`;
}

/* ───────── 8. Пустое состояние: образец вместо «нет данных» ───────── */
function sampleDays() {
  const m = new Map(), t = new Date();
  for (let i = 1; i < 182; i++) { const d = addDays(t, -i), wd = wdOf(d), k = (i * 37 + wd * 11) % 10; if ([1, 3, 5].includes(wd) ? k < 7 : k < 1) m.set(iso(d), { min: 50 + (k * 9) % 50, t: d.toISOString() }); }
  return m;
}
function empty() {
  const m = membership(), ok = m && m.state !== 'expired';
  const sd = sampleDays(), weeks = [2, 3, 3, 2, 3, 4, 3, 2, 3, 3, 3, 1];
  const el = html`<div class="sx-empty">
    <section class="sx-hero"><h2 class="sx-inv">Здесь будет ваш ритм</h2>
      <p class="sx-line">После первой тренировки здесь появятся недели подряд, ваше любимое время и полгода по дням</p>
      <button class="btn y" data-act="${ok ? 'pass' : 'buy'}">${ok ? html`${icon('qr')}<span>Открыть пропуск</span>` : 'Выбрать абонемент'}</button></section>
    <p class="sx-note">Так будет выглядеть ваш ритм через полгода</p>
  </div>`;
  el.append(heatmap(sd, { sample: true }), weekBars({ weeks, goal: 3 }, { sample: true }));
  return el;
}

/* ───────── экран ───────── */
function body() {
  const s = store.get(), visits = s.visits || [];
  if (!visits.length) return empty();
  const r = rhythm(), days = byDay(visits);
  const root = html`<div class="sx"></div>`;
  const firstWeek = mondayOf([...days.keys()].sort()[0]), weeksIn = Math.round((mondayOf(new Date()) - firstWeek) / 6048e5) + 1;
  root.append(hero(r, days), thisWeek(r, days), heatmap(days));
  if (weeksIn >= 5) root.append(weekBars(r));   // сравнение «месяц назад» имеет смысл, когда есть хотя бы пять недель
  if (visits.length >= 6) root.append(yourTime(visits));
  root.append(totals(visits, days), nudge(r));
  return root;
}

defineScreen('stats', {
  live: true,
  render() {
    const el = page({ title: 'Ритм', body: body() });
    bind(el, {
      pass: b => { haptic('medium'); openPass(b); },
      buy: b => { haptic('medium'); openBuy({}, b); },
      renew: b => { haptic('medium'); openBuy({ renew: true }, b); },
      membership: b => nav.push('membership', {}, { from: b }),
      club: b => nav.push('club', { id: b.dataset.id }, { from: b }),
    });
    return el;
  },
});
