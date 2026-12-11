// «Профиль»: кто я, абонемент, записи, оплата, клуб, настройки; платежи и чеки; режим показа для презентации.
import { html, raw, icon, bind, defineScreen, nav, page, $, $$, rise, openSheet, confirmSheet, toast, segmented,
  haptic, countUp, money, nPlural, plural, fmtDate, hm, relDay, cap, uid, env } from '../ui.js';
import { DATA, store, me, side, club, myClub, membership, priceFrom, rhythm, upcoming, signOut, demo, today } from '../model.js';
import { memberCard, statusWords } from '../widgets.js';
import { openBuy, openReceipt } from './buy.js';
import { openGuest } from './member.js';
import { openAsk } from './ask.js';

/* ───────── вибрация выключается по-настоящему ─────────
   Ядро не смотрит на settings.haptics, поэтому здесь перехватываются все три пути отдачи:
   navigator.vibrate (Android), Capacitor Haptics (сборки), скрытый системный переключатель (iOS-PWA). */
const hapticsOn = () => store.get().settings?.haptics !== false;
if (navigator.vibrate) { const v = navigator.vibrate.bind(navigator); navigator.vibrate = p => (hapticsOn() ? v(p) : false); }
const HP = window.Capacitor?.Plugins?.Haptics;
if (HP) ['impact', 'notification', 'selectionChanged', 'vibrate'].forEach(k => { const f = HP[k]?.bind(HP); if (f) HP[k] = (...a) => (hapticsOn() ? f(...a) : Promise.resolve()); });
{ const click = HTMLElement.prototype.click;
  HTMLElement.prototype.click = function () { if (!hapticsOn() && this.tagName === 'LABEL' && this.style.left === '-99px' && this.firstChild?.hasAttribute?.('switch')) return; return click.call(this); }; }

/* ───────── слова ───────── */
const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const sideFem = sd => (sd === 'women' ? 'женская' : 'мужская');
const brandOf = n => (/^2/.test(n) ? 'Мир' : /^4/.test(n) ? 'Visa' : /^5/.test(n) ? 'Mastercard' : 'Карта');
const cardWord = c => `${c.brand} •• ${c.last4}`;
export function methodWord(m) {
  if (!m || m === 'sbp') return 'СБП';
  const c = store.get().cards.find(x => x.id === m);
  return c ? cardWord(c) : 'Банковская карта';
}
const sortedUp = () => [...upcoming()].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
const weeksWord = n => nPlural(n, ['неделя', 'недели', 'недель']);
function rhythmLine() {
  const r = rhythm();
  if (r.streak > 1) return `${weeksWord(r.streak)} подряд`;
  if (r.count > 0) return `${nPlural(r.count, ['тренировка', 'тренировки', 'тренировок'])} на этой неделе`;
  if (r.total === 0) return 'Начнётся с первой тренировки';
  return `Последняя тренировка ${fmtDate(r.last.t, { short: true })}`;
}
/** какое состояние показа сейчас на экране (по данным, а не по памяти: после покупки «гость» уже не гость) */
function presetNow() {
  const m = membership();
  if (!m) return 'guest';
  if (m.state === 'frozen' || m.freezePlanned) return 'frozen';
  if (m.state === 'soon' || m.state === 'expired') return 'ending';
  return m.used < 14 ? 'fresh' : 'regular';
}
/** перезапуск без ?demo/&tab, иначе адрес снова включит демо-состояние */
function restart() {
  const q = new URLSearchParams(location.search);
  ['demo', 'side', 'tab'].forEach(k => q.delete(k));
  const s = q.toString();
  location.replace(location.pathname + (s ? '?' + s : ''));
}

/* ───────── вкладка «Профиль» ───────── */
function header() {
  const u = me(), c = myClub();
  return html`<header class="me-top wrap rise">
    <button class="me-name" data-act="name" aria-label="Изменить имя"><span class="me-name-t">${u.name}</span>${icon('edit')}</button>
    <p class="me-phone">${u.phone}</p><p class="me-line"><span>${cap(sideFem(u.side))} сторона</span><span>${c.short}</span></p>
  </header>`;
}
function plan() {
  const card = memberCard({ compact: true });
  if (card) return html`<div class="wrap me-card rise">${card}</div>`;
  const pf = priceFrom(myClub().id);
  return html`<section class="wrap me-offer rise">
    <div class="me-offer-k">${store.get().flags.single?.date === today() ? raw('Разовое посещение на сегодня оплачено.<br>Абонемента пока нет') : 'Абонемента пока нет'}</div>
    ${pf ? html`<div class="me-offer-p"><b class="t-num">от ${money(pf.perMonth)}</b> в месяц</div><div class="t-sub">при абонементе на год в клубе ${myClub().short}</div>` : ''}
    <button class="btn y" data-act="buy">Выбрать абонемент</button>
  </section>`;
}
const row = ({ act, ic, t, s = '', end = '', href = '' }) => {
  const inner = html`<span class="row-ic">${icon(ic)}</span><span class="row-main"><span class="row-t">${t}</span>${s ? html`<span class="row-s">${s}</span>` : ''}</span><span class="row-end">${end}${href ? '' : icon('chev')}</span>`;
  return href ? html`<a class="row" href="${href}">${inner}</a>` : html`<button class="row" data-act="${act}">${inner}</button>`;
};
function lists() {
  const m = membership(), s = store.get(), up = sortedUp(), last = s.payments[0], c = myClub();
  const next = up[0];
  return html`<div class="me-groups">
    <div class="me-h rise">Тренировки</div>
    <div class="rows rise">
      ${row({ act: 'stats', ic: 'flame', t: 'Ритм', s: rhythmLine() })}
      ${row({ act: 'bookings', ic: 'calendar', t: 'Мои записи', s: next ? `Ближайшая ${relDay(next.date)} в ${next.time}` : 'Пока ничего не записано', end: up.length ? html`<span class="row-val">${up.length}</span>` : '' })}
      ${m ? row({ act: 'guest', ic: 'ticket', t: 'Гостевые визиты', s: `Осталось ${m.guestLeft} из ${nPlural(m.guestTotal, ['визита', 'визитов', 'визитов'])}` }) : ''}
    </div>
    <div class="me-h rise">Оплата</div>
    <div class="rows rise">
      ${row({ act: 'payments', ic: 'receipt', t: 'Платежи и чеки', s: last ? `${money(last.amount)}, ${fmtDate(last.t, { short: true })}` : 'Здесь появятся чеки' })}
      ${row({ act: 'method', ic: 'card', t: 'Способ оплаты', s: methodWord(s.payMethod) })}
    </div>
    <div class="me-h rise">Клуб</div>
    <div class="rows rise">
      ${row({ act: 'club', ic: 'pin', t: 'Мой клуб', s: `${c.short}, ${statusWords(c.id).poster.join(' ').toLowerCase()}` })}
      ${row({ act: 'ask', ic: 'ask', t: 'Спросите клуб', s: 'Онлайн-помощник ответит здесь же' })}
      ${row({ ic: 'phone', t: 'Позвонить в клуб', s: c.phone, href: `tel:${c.phoneE164}` })}
    </div>
    <div class="me-h rise">Приложение</div>
    <div class="rows rise">
      ${row({ act: 'settings', ic: 'bell', t: 'Напоминания и вибрация', s: settingsLine() })}
      ${row({ act: 'show', ic: 'play', t: 'Режим показа', s: 'Состояния приложения для демонстрации' })}
    </div>
    <div class="me-quiet rise">
      <button data-act="logout">Выйти из профиля</button>
    </div>
  </div>`;
}
function settingsLine() {
  const st = store.get().settings, on = SETTINGS.filter(x => x.group === 'remind' && st[x.k] !== false).length;
  return on === 0 ? 'Напоминания выключены' : on === 3 ? 'Все напоминания включены' : `${on} из 3 напоминаний включены`;
}

const handlers = {
  name: () => nameSheet(),
  membership: el => nav.push('membership', {}, { from: el }),
  buy: el => openBuy({}, el),
  stats: el => nav.push('stats', {}, { from: el }),
  bookings: el => bookingsSheet(el),
  guest: () => openGuest(),
  payments: el => nav.push('payments', {}, { from: el }),
  method: () => methodSheet(),
  club: el => clubSheet(el),
  ask: () => openAsk(),
  settings: el => nav.push('settings', {}, { from: el }),
  show: () => showSheet(),
  logout: async () => {
    const ok = await confirmSheet({ title: 'Выйти из профиля?', text: 'Абонемент и записи останутся в клубе, на этом телефоне данные сотрутся', ok: 'Выйти', danger: true });
    if (ok) { signOut(); restart(); }
  },
};

defineScreen('me', {
  render() {
    if (!me()) return html`<div class="scroll top-pad"></div>`;
    const el = html`<div class="scroll top-pad me">${header()}${plan()}${lists()}</div>`;
    bind(el, handlers);
    return rise(el);
  },
});

/* ───────── лист: имя ───────── */
function nameSheet() {
  const body = html`<div class="me-form"><label class="field"><span class="field-l">Как к вам обращаться</span>
    <input class="input" maxlength="40" autocomplete="given-name" autocapitalize="words" enterkeyhint="done" value="${me().name}"></label></div>`;
  const foot = html`<button class="btn y" data-save>Сохранить</button>`;
  const s = openSheet({ title: 'Изменить имя', body, foot });
  const inp = $('input', body), btn = foot;
  const check = () => btn.classList.toggle('is-off', !inp.value.trim() || inp.value.trim() === me().name);
  check(); inp.addEventListener('input', check);
  const save = () => {
    const v = inp.value.trim().replace(/\s+/g, ' ');
    if (!v || v === me().name) return;
    store.set(st => { st.user.name = v; });
    haptic('success'); s.close(); toast('Имя сохранено');
  };
  btn.addEventListener('click', save);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
  setTimeout(() => { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }, 420);
}

/* ───────── лист: мои записи ───────── */
function bookingsSheet(from) {
  const up = sortedUp();
  const body = up.length
    ? html`<div class="rows me-bk">${up.map(b => html`<button class="row" data-id="${b.id}">
        <span class="bk-time t-num">${b.time}</span>
        <span class="row-main"><span class="row-t">${b.title}</span><span class="row-s">${cap(relDay(b.date))} · ${b.kind === 'pt' ? (b.trainer || 'персональная') : (b.trainer || club(b.clubId).short)}</span></span>
        <span class="row-end">${icon('chev')}</span></button>`)}</div>`
    : html`<div class="me-sheet-empty"><p>Запишитесь на групповое занятие или к тренеру, и запись появится здесь.</p></div>`;
  const foot = up.length ? null : html`<button class="btn y">К расписанию</button>`;
  const s = openSheet({ title: 'Мои записи', sub: up.length ? `${nPlural(up.length, ['запись', 'записи', 'записей'])} впереди` : 'Записей пока нет', body, foot });
  body.addEventListener('click', e => { const r = e.target.closest('[data-id]'); if (!r) return; s.close(); nav.push('booking', { id: r.dataset.id }, { from }); });
  foot?.addEventListener('click', () => { haptic('medium'); s.close(); nav.tab('train'); });
}

/* ───────── лист: способ оплаты ───────── */
function methodSheet() {
  const body = html`<div class="rows me-pick"></div>`;
  const draw = () => {
    const st = store.get(), cur = st.payMethod;
    const opt = (id, ic, t, sub) => html`<button class="row ${cur === id ? 'is-cur' : ''}" data-id="${id}"><span class="row-ic">${icon(ic)}</span><span class="row-main"><span class="row-t">${t}</span>${sub ? html`<span class="row-s">${sub}</span>` : ''}</span><span class="row-end me-mark">${cur === id ? icon('check') : ''}</span></button>`;
    body.replaceChildren(
      opt('sbp', 'bolt', 'СБП', 'Оплата из приложения банка'),
      ...st.cards.map(c => opt(c.id, 'card', cardWord(c), c.exp ? `Действует до ${c.exp}` : 'Сохранённая карта')),
      html`<button class="row" data-add><span class="row-ic">${icon('plus')}</span><span class="row-main"><span class="row-t">Добавить карту</span></span><span class="row-end">${icon('chev')}</span></button>`,
    );
  };
  draw();
  const s = openSheet({ title: 'Способ оплаты', sub: 'Им будем оплачивать абонемент и продление', body });
  body.addEventListener('click', e => {
    if (e.target.closest('[data-add]')) { cardSheet(() => s.close()); return; }
    const r = e.target.closest('[data-id]'); if (!r) return;
    const id = r.dataset.id;
    if (id !== store.get().payMethod) { haptic('select'); store.set(st => { st.payMethod = id; }); draw(); }
    setTimeout(() => s.close(), 160);
  });
}
function cardSheet(done) {
  const body = html`<div class="me-form">
    <label class="field"><span class="field-l">Номер карты <b class="me-brand"></b></span><input class="input t-num" data-n inputmode="numeric" autocomplete="cc-number" placeholder="0000 0000 0000 0000" maxlength="19"></label>
    <label class="field"><span class="field-l">Срок действия</span><input class="input t-num me-exp" data-e inputmode="numeric" autocomplete="cc-exp" placeholder="ММ/ГГ" maxlength="5"></label>
    <p class="me-note">${icon('lock')}<span>Демо: данные карты никуда не передаются, сохраняются только последние четыре цифры</span></p>
  </div>`;
  const foot = html`<button class="btn y is-off" data-save>Сохранить карту</button>`;
  const s = openSheet({ title: 'Новая карта', body, foot });
  const n = $('[data-n]', body), ex = $('[data-e]', body), btn = foot, brand = $('.me-brand', body);
  const digits = el => el.value.replace(/\D/g, '');
  const expOk = () => { const d = digits(ex); if (d.length !== 4) return false; const mm = +d.slice(0, 2), yy = +d.slice(2); if (mm < 1 || mm > 12) return false; const now = new Date(), y = now.getFullYear() % 100; return yy > y || (yy === y && mm >= now.getMonth() + 1); };
  const check = () => { const d = digits(n); brand.textContent = d.length ? brandOf(d) : ''; btn.classList.toggle('is-off', !(d.length === 16 && expOk())); ex.classList.toggle('is-bad', digits(ex).length === 4 && !expOk()); };
  n.addEventListener('input', () => { const d = digits(n).slice(0, 16); n.value = d.replace(/(\d{4})(?=\d)/g, '$1 '); check(); if (d.length === 16 && !digits(ex)) ex.focus(); });
  ex.addEventListener('input', e => { let d = digits(ex).slice(0, 4); if (d.length === 1 && +d > 1) d = '0' + d; ex.value = d.length > 2 || (d.length === 2 && e.inputType !== 'deleteContentBackward') ? d.slice(0, 2) + '/' + d.slice(2) : d; check(); });
  btn.addEventListener('click', () => {
    const d = digits(n); if (btn.classList.contains('is-off')) return;
    const c = { id: uid('c'), brand: brandOf(d), last4: d.slice(-4), exp: ex.value };
    store.set(st => { st.cards.push(c); st.payMethod = c.id; });
    haptic('success'); s.close(); done?.(); toast(`Карта ${cardWord(c)} сохранена`);
  });
  setTimeout(() => n.focus(), 420);
}

/* ───────── лист: мой клуб ───────── */
function clubSheet(from) {
  const m = membership(), cur = myClub().id;
  const body = html`<div>
    ${m ? html`<p class="me-lock">${icon('lock')}<span>Абонемент действует в клубе ${m.club.short}, поэтому клуб выбран по нему. Другие клубы можно открыть и посмотреть.</span></p>` : ''}
    <div class="rows me-pick">${DATA.CLUBS.map(c => { const w = statusWords(c.id); return html`<button class="row ${c.id === cur ? 'is-cur' : ''}" data-id="${c.id}">
      <span class="row-main"><span class="row-t">${c.short}</span><span class="row-s">${c.address}</span><span class="row-s me-st"><i class="dot ${w.open ? '' : 'off'}"></i>${w.line}</span></span>
      <span class="row-end me-mark">${c.id === cur ? icon('check') : m ? icon('chev') : ''}</span></button>`; })}</div></div>`;
  const s = openSheet({ title: 'Мой клуб', sub: m ? '' : 'Его покажем на главном экране и в расписании', body });
  body.addEventListener('click', e => {
    const r = e.target.closest('[data-id]'); if (!r) return;
    const id = r.dataset.id;
    if (m) { s.close(); if (id !== cur) nav.push('club', { id }, { from }); return; }
    if (id !== cur) { haptic('select'); $$('.row', body).forEach(x => { const on = x === r; x.classList.toggle('is-cur', on); $('.me-mark', x).innerHTML = on ? icon('check').__raw : ''; }); store.set(st => { st.clubId = id; }); toast(`Ваш клуб: ${club(id).short}`); }
    setTimeout(() => s.close(), 220);
  });
}

/* ───────── режим показа ───────── */
const PRESETS = [
  ['guest', 'Новый гость', 'Без абонемента: клуб, цены, покупка'],
  ['fresh', 'Только что купил', 'Абонемент на год, первый день'],
  ['regular', 'Ходит восемь месяцев', 'Ритм, записи, гость уже приходил'],
  ['ending', 'Абонемент заканчивается', 'Осталось меньше двух недель'],
  ['frozen', 'Абонемент заморожен', 'Заморозка на 10 дней, идёт третий день'],
];
function showSheet() {
  const cur = presetNow();
  const body = html`<div>
    <div class="rows me-pick">${PRESETS.map(([id, t, sub]) => html`<button class="row ${id === cur ? 'is-cur' : ''}" data-p="${id}">
      <span class="row-main"><span class="row-t">${t}</span><span class="row-s">${sub}</span></span><span class="row-end me-mark">${id === cur ? icon('check') : ''}</span></button>`)}</div>
    <div class="me-show-side wrap"><div data-seg></div><p class="t-sub">Женская сторона видит только женские залы, тренеров и расписание групповых</p></div>
    <div class="wrap me-show-reset"><button class="me-reset" data-reset>Сбросить всё и начать с первого экрана</button></div>
  </div>`;
  const s = openSheet({ title: 'Перемотать время', sub: 'Прототип работает на демо-данных. Здесь можно показать приложение в разные моменты жизни клиента', body, tall: false });
  $('[data-seg]', body).replaceWith(segmented([{ id: 'men', label: 'Мужская сторона' }, { id: 'women', label: 'Женская сторона' }], side(), sd => {
    const p = presetNow();
    store.set(st => { st.user.side = sd; if (st.user.name === 'Тимур' && sd === 'women') st.user.name = 'Амина'; else if (st.user.name === 'Амина' && sd === 'men') st.user.name = 'Тимур'; });   // демо-имя по стороне, своё имя не трогаем
    demo(p); store.set(st => { st.flags.preset = p; });
    toast(sd === 'women' ? 'Показываем женскую сторону' : 'Показываем мужскую сторону');
  }));
  body.addEventListener('click', async e => {
    const r = e.target.closest('[data-p]');
    if (r) {
      const p = r.dataset.p, label = PRESETS.find(x => x[0] === p)[1];
      haptic('medium'); s.close();
      demo(p); store.set(st => { st.flags.preset = p; });
      nav.home('home');
      toast(`Показываем: ${label.toLowerCase()}`);
      return;
    }
    if (e.target.closest('[data-reset]')) {
      const ok = await confirmSheet({ title: 'Сбросить всё?', text: 'Профиль, абонемент, записи и настройки на этом телефоне сотрутся, приложение откроется с первого экрана', ok: 'Сбросить', danger: true });
      if (ok) { signOut(); restart(); }
    }
  });
}

/* ───────── экран: платежи и чеки ───────── */
defineScreen('payments', {
  live: true,
  render() {
    const ps = [...store.get().payments].sort((a, b) => b.t.localeCompare(a.t));
    if (!ps.length) {
      const body = html`<div class="empty"><h3>Здесь появятся чеки</h3><p>Каждая оплата в приложении сохранится здесь вместе с чеком.</p><button class="btn y" data-act="buy">Выбрать абонемент</button></div>`;
      bind(body, { buy: el => openBuy({}, el) });
      return page({ title: 'Платежи и чеки', body });
    }
    const total = ps.reduce((a, p) => a + (p.amount || 0), 0), first = ps[ps.length - 1];
    const groups = [];
    ps.forEach(p => { const d = new Date(p.t), k = `${d.getFullYear()}-${d.getMonth()}`; let g = groups.find(x => x.k === k); if (!g) groups.push(g = { k, d, list: [] }); g.list.push(p); });
    const yNow = new Date().getFullYear();
    const body = html`<div class="mp">
      <div class="mp-sum wrap rise"><div class="t-cap">Всего оплачено</div><div class="mp-n t-num" data-sum>${money(total)}</div>
        <div class="t-sub">${nPlural(ps.length, ['платёж', 'платежа', 'платежей'])} с ${fmtDate(first.t, { year: true })}</div></div>
      ${groups.map(g => html`<section class="mp-g rise"><div class="me-h">${MONTHS[g.d.getMonth()]}${g.d.getFullYear() !== yNow ? ' ' + g.d.getFullYear() : ''}</div>
        <div class="rows">${g.list.map(p => html`<button class="row mp-r" data-act="receipt" data-id="${p.id}">
          <span class="row-ic">${icon('receipt')}</span>
          <span class="row-main"><span class="row-t wrap-ok">${p.title}</span><span class="row-s wrap-ok">${p.sub} · ${fmtDate(p.t, { short: true })}, ${hm(p.t)}</span></span>
          <span class="mp-end"><b class="t-num">${money(p.amount)}</b><span>${methodWord(p.method)}</span></span></button>`)}</div></section>`)}
      <p class="me-foot-note wrap rise">Нажмите на платёж, чтобы открыть чек</p>
    </div>`;
    bind(body, { receipt: el => { haptic('light'); openReceipt(el.dataset.id); } });
    countUp($('[data-sum]', body), total, { dur: 900, fmt: money });
    return page({ title: 'Платежи и чеки', body: rise(body) });
  },
});

/* ───────── экран: напоминания и вибрация ───────── */
const SETTINGS = [
  { k: 'remind', group: 'remind', t: 'Напоминать о продлении за 14 дней', s: 'Пришлём уведомление, когда до конца абонемента останется две недели' },
  { k: 'push', group: 'remind', t: 'Напоминать о записях за два часа', s: 'О групповых занятиях и тренировках с тренером' },
  { k: 'crowd', group: 'remind', t: 'Подсказывать, когда в зале свободно', s: 'По обычной загруженности вашего зала' },
  { k: 'haptics', group: 'phone', t: 'Вибрация', s: 'Лёгкий отклик на нажатия и выбор' },
];
defineScreen('settings', {
  render() {
    const st = store.get().settings;
    const sw = x => html`<button class="row me-sw" role="switch" aria-checked="${st[x.k] !== false}" data-k="${x.k}">
      <span class="row-main"><span class="row-t wrap-ok">${x.t}</span><span class="row-s wrap-ok">${x.s}</span></span>
      <span class="switch ${st[x.k] !== false ? 'is-on' : ''}"></span></button>`;
    const body = html`<div class="ms">
      <div class="me-h rise">Напоминания</div>
      <div class="rows rise">${SETTINGS.filter(x => x.group === 'remind').map(sw)}</div>
      <p class="me-foot-note wrap rise">В прототипе уведомления не приходят. Они заработают в приложении из App Store и Google Play</p>
      <div class="me-h rise">Телефон</div>
      <div class="rows rise">${SETTINGS.filter(x => x.group === 'phone').map(sw)}</div>
    </div>`;
    body.addEventListener('click', e => {
      const r = e.target.closest('[data-k]'); if (!r) return;
      const k = r.dataset.k, on = store.get().settings[k] === false;
      $('.switch', r).classList.toggle('is-on', on); r.setAttribute('aria-checked', String(on));
      store.set(s => { s.settings[k] = on; });
      haptic('select');
    });
    return page({ title: 'Напоминания и вибрация', body: rise(body) });
  },
});
