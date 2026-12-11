// Atletica — модель прототипа: состояние (сохраняется между запусками), выборки и действия.
// Данные клуба настоящие (data/club.js). Пользователь, посещения, оплаты — демо.
import * as D from '../data/club.js';
import { createStore, iso, addDays, toDate, daysBetween, uid } from './ui.js';

export const DATA = D;
export const DEMO_USER = { name: 'Тимур', phone: '+7 928 555-01-42', side: 'men' };

const DEFAULTS = {
  v: 4,
  user: null,            // {name, phone, side:'men'|'women'} — после входа
  clubId: 'beybulatova', // «мой клуб»
  membership: null,      // см. buy()
  visits: [],            // [{t: ISO-время входа, clubId, min}]
  bookings: [],          // [{id, kind:'class'|'pt', date:'YYYY-MM-DD', time:'19:00', title, trainer, trainerId?, clubId, hallId?, classId?}]
  guests: [],            // [{id, name, date, clubId, code, status:'sent'|'used'|'cancelled'}]
  payments: [],          // [{id, t, title, sub, amount, method, receipt}]
  payMethod: 'sbp',
  cards: [],
  settings: { push: true, haptics: true, face: false, remind: true, crowd: true },
  secret: Math.random().toString(36).slice(2, 10),
  flags: {},             // мелочи интерфейса: что уже показывали
};
// ?ns=ios|and — отдельное хранилище для каждого телефона на витрине (один адрес, два независимых приложения)
const NS = (typeof location !== 'undefined' && new URLSearchParams(location.search).get('ns')) || '';
export const store = createStore('atletica.app' + (/^[a-z0-9]{1,8}$/.test(NS) ? '.' + NS : ''), DEFAULTS);
const S = () => store.get();

/* ───────── время и календарь ───────── */
export const now = () => new Date();
export const today = () => iso(new Date());
/** день недели 1..7 (1 — понедельник) */
export const wdOf = d => ((toDate(d).getDay() + 6) % 7) + 1;
const at = (d, hhmm) => { const x = new Date(toDate(d)); const [h, m] = hhmm.split(':').map(Number); x.setHours(h, m, 0, 0); return x; };
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0); };
const rnd = s => (hash(s) % 10000) / 10000;
export const addMonths = (d, n) => { const x = new Date(toDate(d)); const day = x.getDate(); x.setMonth(x.getMonth() + n); if (x.getDate() < day) x.setDate(0); return x; };

/* ───────── пользователь и клубы ───────── */
export const me = () => S().user;
export const side = () => S().user?.side || 'men';
export const club = id => D.CLUBS.find(c => c.id === id) || D.CLUBS[0];
export const myClub = () => club(S().membership?.clubId || S().clubId);
/** зал клуба для стороны (мужской/женский) */
export const hallOf = (clubId, sd = side()) => { const c = club(clubId); return c.halls.find(h => h.kind === sd) || c.halls[0]; };
/** чей день в зале: 'men' | 'women' | 'both' (на Бейбулатова залы раздельные — 'both') */
export const dayOwner = (clubId, d = new Date()) => { const c = club(clubId); if (!c.sharedHall) return 'both'; const wd = wdOf(d); const h = c.halls.find(x => x.genderDays?.weekdays?.includes(wd)); return h ? h.kind : 'both'; };
export const sideWord = (sd, form = 'adj') => ({ adj: { men: 'мужской', women: 'женский' }, day: { men: 'Мужской день', women: 'Женский день' }, days: { men: 'Мужские дни', women: 'Женские дни' }, hall: { men: 'Мужской зал', women: 'Женский зал' } }[form][sd]);
/** подпись зала на карте абонемента: «Мужской зал» для отдельного зала, «Мужские дни» для общего */
export const hallLabel = (clubId, sd = side()) => sideWord(sd, club(clubId).sharedHall ? 'days' : 'hall');
/** Что входит в абонемент: короткие имена, один перечень для всех экранов (главная, покупка, абонемент) */
export const includedNames = (clubId, sd = side()) => (DATA.INCLUDED.byClub[clubId]?.inMembership || [])
  .filter(x => (x.side === 'both' || x.side === sd) && !(sd === 'men' && /только для женщин/i.test(x.name)))
  .map(x => x.name.split(/: | — | \(/)[0]);
/** фото клуба только своей стороны (мужские и женские кадры не смешиваются) */
export const clubPhotos = (clubId, sd = side()) => club(clubId).photos.filter(p => p.side === sd || p.side === 'neutral');
export const clubHero = (clubId, sd = side()) => club(clubId).hero?.[sd] || clubPhotos(clubId, sd)[0]?.src;

/** Состояние зала на момент d: открыт ли, до скольки, когда откроется, чей день. */
export function hallStatus(clubId, sd = side(), d = new Date()) {
  const c = club(clubId), hall = hallOf(clubId, sd);
  const win = day => { const hrs = hall.hours[wdOf(day)]; if (!hrs) return null; const o = at(day, hrs.open); let cl = at(day, hrs.close); if (cl <= o) cl = addDays(cl, 1); return { o, cl, hrs }; };
  const w = win(d), yw = win(addDays(d, -1));
  let open = false, closeAt = null, openAt = null;
  if (yw && d < yw.cl && d >= yw.o) { open = true; closeAt = yw.cl; }           // после полуночи вчерашней смены
  else if (w && d >= w.o && d < w.cl) { open = true; closeAt = w.cl; }
  if (!open) { for (let i = 0; i < 8; i++) { const day = addDays(d, i), x = win(day); if (x && x.o > d) { openAt = x.o; break; } } }
  return { club: c, hall, open, closeAt, openAt, hours: w?.hrs || null, mineToday: !!w, owner: dayOwner(clubId, d), shared: c.sharedHall };
}
/** Неделя вперёд: [{date, wd, owner, mine, hours}] — для ленты мужских и женских дней */
export function weekPlan(clubId, sd = side(), from = new Date(), n = 7) {
  const hall = hallOf(clubId, sd);
  return Array.from({ length: n }, (_, i) => { const date = addDays(from, i), wd = wdOf(date); return { date: iso(date), wd, owner: dayOwner(clubId, date), mine: !!hall.hours[wd], hours: hall.hours[wd] || null }; });
}

/* ───────── загруженность по часам (обычная, модель для прототипа) ───────── */
const WDAY = { 7: .22, 8: .34, 9: .4, 10: .36, 11: .3, 12: .33, 13: .3, 14: .24, 15: .29, 16: .43, 17: .64, 18: .86, 19: 1, 20: .93, 21: .72, 22: .46, 23: .24 };
const WEND = { 8: .2, 9: .34, 10: .5, 11: .66, 12: .72, 13: .62, 14: .5, 15: .44, 16: .5, 17: .56, 18: .6, 19: .5, 20: .4, 21: .3, 22: .2 };
const CLUB_K = { beybulatova: 1, etazhi: .86, mirkato: .72 };
/** [{h, v:0..1}] по часам работы зала в этот день; пусто, если зал сегодня не работает для этой стороны */
export function loadCurve(clubId, sd = side(), d = new Date()) {
  const hall = hallOf(clubId, sd), wd = wdOf(d), hrs = hall.hours[wd];
  if (!hrs) return [];
  const o = +hrs.open.slice(0, 2), c = hrs.close === '00:00' ? 24 : +hrs.close.slice(0, 2);
  const base = wd >= 6 ? WEND : WDAY, k = CLUB_K[clubId] || .8, out = [];
  for (let h = o; h < c; h++) { const j = (rnd(`${clubId}${sd}${wd}${h}`) - .5) * .12; out.push({ h, v: Math.max(.06, Math.min(1, (base[h] ?? .2) * k + j)) }); }
  return out;
}
export const loadWord = v => (v < .34 ? 'свободно' : v < .62 ? 'умеренно' : v < .84 ? 'людно' : 'час пик');
/** Загруженность сейчас и лучшее окно до закрытия: {now:{h,v}|null, best:{from,to,v}|null, curve} */
export function loadToday(clubId, sd = side(), d = new Date()) {
  const curve = loadCurve(clubId, sd, d), h = d.getHours();
  const cur = curve.find(p => p.h === h) || null;
  let best = null;
  const rest = curve.filter(p => p.h >= h);
  for (let i = 0; i + 1 < rest.length; i++) { const v = (rest[i].v + rest[i + 1].v) / 2; if (!best || v < best.v - .02) best = { from: rest[i].h, to: rest[i].h + 2, v }; }
  return { now: cur, best, curve };
}

/* ───────── тарифы ───────── */
export const tariffsFor = (clubId, sd = side()) => D.TARIFFS.filter(t => t.hallId === hallOf(clubId, sd).id && t.kind === 'membership').sort((a, b) => b.months - a.months || b.price - a.price);
export const singlesFor = (clubId, sd = side()) => D.TARIFFS.filter(t => t.hallId === hallOf(clubId, sd).id && t.kind === 'single');
export const tariff = id => D.TARIFFS.find(t => t.id === id);
export const priceFrom = (clubId, sd = side()) => { const ts = tariffsFor(clubId, sd).filter(t => !t.priceNote || !/дневн|16:00/i.test(t.title + t.priceNote)); const y = ts.find(t => t.months === 12) || ts[0]; return y ? { perMonth: Math.round(y.price / y.months), tariff: y } : null; };

/* ───────── абонемент ───────── */
/** Абонемент с вычисленным состоянием или null.
 *  state: 'active' | 'soon' (≤ 14 дней) | 'frozen' | 'planned' (ещё не начался) | 'expired' */
export function membership() {
  const m = S().membership; if (!m) return null;
  const t = today(), total = daysBetween(m.start, m.end), left = Math.max(0, daysBetween(t, m.end));
  const fr = m.frozen;
  const frozenNow = !!fr && t >= fr.from && t < fr.to;
  const state = left <= 0 ? 'expired' : frozenNow ? 'frozen' : t < m.start ? 'planned' : left <= 14 ? 'soon' : 'active';
  return { ...m, total, left, used: total - left, pct: total ? Math.min(1, Math.max(0, (total - left) / total)) : 0, state, frozenNow, freezePlanned: !!fr && t < fr.from, club: club(m.clubId), hall: D.CLUBS.flatMap(c => c.halls).find(h => h.id === m.hallId) };
}
const pay = (s, { title, sub, amount, method }) => { const p = { id: uid('p'), t: new Date().toISOString(), title, sub, amount, method, receipt: String(100000 + Math.floor(Math.random() * 899999)) }; s.payments.unshift(p); return p; };

/** Купить абонемент. → платёж (для чека) */
export function buy({ tariffId, start = today(), method = S().payMethod }) {
  const t = tariff(tariffId); let payment;
  store.set(s => {
    s.membership = { id: uid('m'), tariffId, clubId: t.clubId, hallId: t.hallId, title: t.title, months: t.months, price: t.price, start, end: iso(addMonths(start, t.months)), freezeLeft: t.freezeDays || 0, freezeTotal: t.freezeDays || 0, guestLeft: t.guestVisits || 0, guestTotal: t.guestVisits || 0, cocktailsLeft: t.cocktails || 0, cocktailsTotal: t.cocktails || 0, frozen: null, log: [{ t: today(), what: 'Куплен' }] };
    s.clubId = t.clubId; s.payMethod = method;
    payment = pay(s, { title: `Абонемент, ${t.title.toLowerCase()}`, sub: club(t.clubId).short, amount: t.price, method });
  });
  return payment;
}
/** Продлить: новый срок прибавляется к концу текущего. → платёж */
export function renew({ tariffId, method = S().payMethod }) {
  const t = tariff(tariffId); let payment;
  store.set(s => {
    const m = s.membership, live = !!m && daysBetween(today(), m.end) > 0, base = live ? m.end : today();
    const months = (live ? m.months || 0 : 0) + t.months;
    const monWord = n => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'месяц' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'месяца' : 'месяцев'}`;
    s.membership = { ...(m || {}), id: m?.id || uid('m'), tariffId, clubId: t.clubId, hallId: t.hallId, title: live ? monWord(months) : t.title, months, price: t.price, start: m && daysBetween(today(), m.end) > 0 ? m.start : today(), end: iso(addMonths(base, t.months)), freezeLeft: (m?.freezeLeft || 0) + (t.freezeDays || 0), freezeTotal: (m?.freezeLeft || 0) + (t.freezeDays || 0), guestLeft: (m?.guestLeft || 0) + (t.guestVisits || 0), guestTotal: (m?.guestLeft || 0) + (t.guestVisits || 0), cocktailsLeft: (m?.cocktailsLeft || 0) + (t.cocktails || 0), cocktailsTotal: (m?.cocktailsLeft || 0) + (t.cocktails || 0), carry: { freeze: m?.freezeLeft || 0, guest: m?.guestLeft || 0, cocktails: m?.cocktailsLeft || 0 }, frozen: m?.frozen || null, log: [...(m?.log || []), { t: today(), what: 'Продлён' }] };
    s.payMethod = method;
    payment = pay(s, { title: `Продление, ${t.title.toLowerCase()}`, sub: club(t.clubId).short, amount: t.price, method });
  });
  return payment;
}
/** Разовое посещение. → платёж */
export function buySingle({ tariffId, method = S().payMethod }) {
  const t = tariff(tariffId); let payment;
  store.set(s => { s.payMethod = method; payment = pay(s, { title: 'Разовое посещение', sub: club(t.clubId).short, amount: t.price, method }); s.flags.single = { clubId: t.clubId, date: today(), code: String(100000 + Math.floor(Math.random() * 899999)) }; });
  return payment;
}
/** Заморозить на days дней с даты from: конец абонемента сдвигается на эти дни */
export function freeze({ from = today(), days }) {
  store.set(s => { const m = s.membership; if (!m || m.frozen || days > m.freezeLeft) return; m.frozen = { from, days, to: iso(addDays(from, days)) }; m.end = iso(addDays(m.end, days)); m.freezeLeft -= days; m.log.push({ t: today(), what: `Заморозка на ${days} дн.` }); });
}
/** Разморозить сейчас: неиспользованные дни возвращаются в запас, конец абонемента — назад */
export function unfreeze() {
  let back = 0;
  store.set(s => { const m = s.membership; if (!m?.frozen) return; const used = Math.max(0, Math.min(m.frozen.days, daysBetween(m.frozen.from, today()))); back = m.frozen.days - used; m.end = iso(addDays(m.end, -back)); m.freezeLeft += back; m.frozen = null; m.log.push({ t: today(), what: 'Разморозка' }); });
  return back;
}

/* ───────── посещения и ритм ───────── */
/** Отметить вход в клуб (в прототипе — нажатием на код пропуска) */
export function checkIn(clubId = myClub().id) { store.set(s => { s.visits.unshift({ t: new Date().toISOString(), clubId, min: 0 }); }); }
const mondayOf = d => { const x = new Date(toDate(iso(d))); x.setDate(x.getDate() - (wdOf(x) - 1)); return x; };
/** Ритм: текущая неделя по дням, цель, недель подряд, всего. goal — три тренировки в неделю */
export function rhythm(goal = 3) {
  const vs = S().visits, days = new Set(vs.map(v => iso(v.t))), mon = mondayOf(new Date());
  const week = Array.from({ length: 7 }, (_, i) => { const d = iso(addDays(mon, i)); return { date: d, wd: i + 1, on: days.has(d), today: d === today(), future: d > today() }; });
  const count = week.filter(x => x.on).length;
  const perWeek = k => { const m = addDays(mon, -7 * k); let n = 0; for (let i = 0; i < 7; i++) if (days.has(iso(addDays(m, i)))) n++; return n; };
  let streak = count >= 1 ? 1 : 0; for (let k = 1; k < 200; k++) { if (perWeek(k) >= 1) streak++; else break; }
  if (count === 0 && streak > 0) { /* неделя ещё идёт — серия не рвётся до воскресенья */ }
  const weeks = Array.from({ length: 12 }, (_, k) => perWeek(11 - k));
  return { week, count, goal, streak, total: days.size, weeks, last: vs[0] || null };
}

/* ───────── групповые ───────── */
/** Занятия на дату для стороны: [{...занятие, date, key, cap, left, booked}] — расписание настоящее, места — демо */
export function classesOn(date, { clubId = null, sd = side() } = {}) {
  const wd = wdOf(date), d = iso(date), mine = new Set(S().bookings.map(b => b.id));
  return D.SCHEDULE.filter(c => c.weekday === wd && (!clubId || c.clubId === clubId) && D.CLUBS.flatMap(x => x.halls).find(h => h.id === c.hallId)?.kind === sd)
    .map(c => { const key = `${c.id}@${d}`, cap = 12 + (hash(c.id) % 9), taken = Math.floor(rnd(key) * (cap + 3)); return { ...c, date: d, key, cap, left: Math.max(0, cap - taken), booked: mine.has(key) }; })
    .sort((a, b) => a.time.localeCompare(b.time));
}
export const hasClasses = (sd = side()) => D.SCHEDULE.some(c => D.CLUBS.flatMap(x => x.halls).find(h => h.id === c.hallId)?.kind === sd);
export function book(b) { store.set(s => { if (!s.bookings.some(x => x.id === b.id)) s.bookings.push(b); s.bookings.sort((a, c) => (a.date + a.time).localeCompare(c.date + c.time)); }); }
export function unbook(id) { store.set(s => { s.bookings = s.bookings.filter(b => b.id !== id); }); }
/** Будущие записи (сегодняшние — пока не прошли) */
export const upcoming = () => { const t = today(), h = new Date().toTimeString().slice(0, 5); return S().bookings.filter(b => b.date > t || (b.date === t && b.time >= h)); };

/* ───────── тренеры ───────── */
export const trainersFor = (clubId = null, sd = side()) => D.TRAINERS.filter(t => t.side === sd && (!clubId || t.clubId === clubId));
export const trainer = id => D.TRAINERS.find(t => t.id === id);
/** Свободные часы тренера на дату (демо): [{time, free}] */
export function ptSlots(trainerId, date) {
  const t = trainer(trainerId), hall = D.CLUBS.flatMap(c => c.halls).find(h => h.id === t.hallId), hrs = hall?.hours[wdOf(date)];
  if (!hrs) return [];
  const o = Math.max(8, +hrs.open.slice(0, 2)), c = Math.min(22, hrs.close === '00:00' ? 24 : +hrs.close.slice(0, 2)), d = iso(date), nowH = d === today() ? new Date().getHours() + 1 : 0, out = [];
  for (let h = o; h < c; h++) { if (h < nowH) continue; out.push({ time: `${String(h).padStart(2, '0')}:00`, free: rnd(`${trainerId}${d}${h}`) > .45 && !S().bookings.some(b => b.kind === 'pt' && b.date === d && b.time.startsWith(String(h).padStart(2, '0'))) }); }
  return out;
}

/* ───────── гости ───────── */
export function addGuest({ name, date, clubId }) { let g; store.set(s => { const m = s.membership; if (!m || m.guestLeft <= 0) return; m.guestLeft--; g = { id: uid('g'), name, date, clubId, code: String(100000 + Math.floor(Math.random() * 899999)), status: 'sent' }; s.guests.unshift(g); }); return g; }
export function cancelGuest(id) { store.set(s => { const g = s.guests.find(x => x.id === id); if (!g || g.status !== 'sent') return; g.status = 'cancelled'; if (s.membership) s.membership.guestLeft++; }); }

/* ───────── пропуск ───────── */
/** Шестизначный код, меняется каждые 30 секунд, считается на телефоне — сеть не нужна */
export const passCode = (t = Date.now()) => String(100000 + (hash(S().secret + Math.floor(t / 30000)) % 900000));
export const passPayload = (t = Date.now()) => `ATLETICA-PASS:1:${S().clubId || ''}:${S().secret}:${passCode(t)}:${Math.floor(t / 30000)}`;

/* ───────── вход и перемотка для показа ───────── */
export function signIn(user) { store.set(s => { s.user = { ...user }; }); }
export function signOut() { store.reset(); }
function demoVisits(daysBack, perWeek = 3) {
  const out = [], t = new Date();
  for (let i = 1; i <= daysBack; i++) {
    const d = addDays(t, -i), wd = wdOf(d), r = rnd('v' + iso(d));
    const p = [0, .62, .3, .58, .22, .5, .34, .12][wd] * (perWeek / 3);
    if (r < p) { const x = new Date(d); x.setHours(wd >= 6 ? 11 + Math.floor(r * 30) % 3 : 18 + Math.floor(r * 40) % 3, Math.floor(r * 977) % 60, 0, 0); out.push({ t: x.toISOString(), clubId: 'beybulatova', min: 55 + Math.floor(r * 613) % 50 }); }
  }
  return out;
}
/** Перемотка: 'guest' | 'fresh' | 'regular' | 'ending' | 'frozen' */
export function demo(preset) {
  const user = S().user || DEMO_USER, sd = user.side, clubId = 'beybulatova';
  const t12 = tariffsFor(clubId, sd).find(t => t.months === 12 && !/дневн/i.test(t.title)) || tariffsFor(clubId, sd)[0];
  const base = { ...structuredClone(DEFAULTS), user, secret: S().secret, settings: S().settings, cards: preset === 'guest' ? [] : [{ id: 'c1', brand: 'Мир', last4: '4421' }] };
  const mk = (start, extra = {}) => ({ id: uid('m'), tariffId: t12.id, clubId, hallId: t12.hallId, title: t12.title, months: 12, price: t12.price, start: iso(start), end: iso(addMonths(start, 12)), freezeLeft: t12.freezeDays, freezeTotal: t12.freezeDays, guestLeft: t12.guestVisits, guestTotal: t12.guestVisits, cocktailsLeft: t12.cocktails, cocktailsTotal: t12.cocktails, frozen: null, log: [{ t: iso(start), what: 'Куплен' }], ...extra });
  const payOf = start => [{ id: uid('p'), t: new Date(toDate(iso(start))).toISOString(), title: `Абонемент, ${t12.title.toLowerCase()}`, sub: club(clubId).short, amount: t12.price, method: 'sbp', receipt: '482115' }];
  if (preset === 'guest') return store.reset(base);
  if (preset === 'fresh') return store.reset({ ...base, membership: mk(new Date()), payments: payOf(new Date()) });
  const t = new Date();
  if (preset === 'regular' || preset === 'frozen') {
    const start = addDays(t, -243), m = mk(start, { guestLeft: t12.guestVisits - 1, cocktailsLeft: t12.cocktails - 8, freezeLeft: t12.freezeDays - 14, log: [{ t: iso(start), what: 'Куплен' }, { t: iso(addDays(t, -120)), what: 'Заморозка на 14 дн.' }] });
    m.end = iso(addDays(m.end, 14));
    if (preset === 'frozen') { m.frozen = { from: iso(addDays(t, -3)), days: 10, to: iso(addDays(t, 7)) }; m.end = iso(addDays(m.end, 10)); m.freezeLeft -= 10; }
    const visits = demoVisits(243).filter(v => preset !== 'frozen' || daysBetween(v.t, t) > 3);
    if (preset === 'regular') { const a = new Date(t); a.setDate(a.getDate() - 1); a.setHours(19, 12, 0, 0); if (!visits.some(v => iso(v.t) === iso(a))) visits.unshift({ t: a.toISOString(), clubId, min: 74 }); }
    return store.reset({ ...base, membership: m, visits, payments: payOf(start), guests: [{ id: uid('g'), name: 'Руслан', date: iso(addDays(t, -40)), clubId, code: '553201', status: 'used' }] });
  }
  if (preset === 'ending') { const start = addDays(addMonths(t, -12), 9); return store.reset({ ...base, membership: mk(start, { guestLeft: 2, cocktailsLeft: 1, freezeLeft: 0 }), visits: demoVisits(350), payments: payOf(start) }); }
}
