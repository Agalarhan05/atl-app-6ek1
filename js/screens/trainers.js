// Тренеры: редакционная лента для вкладки «Тренировки», экран тренера и запись на персональную.
import { html, raw, icon, bind, $, $$, defineScreen, nav, page, openSheet, haptic, rise,
  nPlural, weekday, fmtDate, cap, iso, addDays, toDate, uid } from '../ui.js';
import { DATA, store, side, club, myClub, trainersFor, trainer, ptSlots, book, upcoming, wdOf } from '../model.js';

const TR = ['тренер', 'тренера', 'тренеров'];
const hallOfId = id => DATA.CLUBS.flatMap(c => c.halls).find(h => h.id === id);
const WD_SHORT = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
const WD_ACC = { 1: 'В понедельник', 2: 'Во вторник', 3: 'В среду', 4: 'В четверг', 5: 'В пятницу', 6: 'В субботу', 7: 'В воскресенье' };

/** Клубы, где у этой стороны есть тренеры, в порядке данных */
const clubsWithTrainers = () => DATA.CLUBS.filter(c => trainersFor(c.id).length);
/** «Мужской зал» / «Мужские дни: пн, ср, пт, вс» */
function hallLine(t) {
  const c = club(t.clubId), h = hallOfId(t.hallId);
  if (!c.sharedHall) return h?.name || '';
  const days = h?.genderDays?.weekdays?.map(d => WD_SHORT[d - 1]).join(', ');
  return days ? `${h.name}: ${days}` : h?.name || '';
}
/** Стаж: {big:'13', word:'лет стажа'} для «Стаж 13 лет», иначе {text} как в данных */
function expParts(e) {
  if (!e) return null;
  const m = e.match(/^Стаж\s+([\d,–-]+)\s+(лет|года|год)$/);
  return m ? { big: m[1], word: `${m[2]} стажа` } : { text: e };
}
/** Портрет с ленивой загрузкой и плавным проявлением (тот же облик, что photo()) */
/* «Фитнес-директор; Старший тренер» из данных → «Фитнес-директор, старший тренер» */
const listLine = s => s.split(/;\s*/).map((x, i) => (i ? x.charAt(0).toLowerCase() + x.slice(1) : x)).join(', ');
const portrait = (t, cls, { lazy = true, shade = false } = {}) => t.photo
  ? html`<div class="ph ${cls}"><img src="${t.photo}" alt="${t.name}" ${raw(lazy ? 'loading="lazy"' : 'fetchpriority="high"')} decoding="async" onload="this.classList.add('is-in')" onerror="this.remove()">${shade ? raw('<div class="shade"></div>') : ''}</div>`
  : html`<div class="ph ${cls} tl-noph"><span>${t.name.charAt(0)}</span>${shade ? raw('<div class="shade"></div>') : ''}</div>`;
/** Плакатное имя ужимается под ширину: длинное «Магомедрасул» не вылезает за край */
const posterName = (name, cls = '') => html`<h2 class="t-poster tl-pname ${cls}" style="--n:${Math.max(6, name.length)}">${name}</h2>`;

/* ───────────── лента для вкладки «Тренировки» ───────────── */
let pick = null;   // выбранный клуб ('all' | clubId), живёт, пока открыто приложение

function heroItem(t) {
  return html`<button class="tl-hero tap" data-act="open" data-id="${t.id}">
    ${portrait(t, 'tl-hero-ph', { lazy: false, shade: true })}
    <span class="tl-hero-txt">
      ${posterName(t.name)}
      ${t.role ? html`<span class="tl-hero-role">${listLine(t.role)}</span>` : ''}
      ${t.experience ? html`<span class="tl-hero-exp">${t.experience}</span>` : ''}
    </span></button>`;
}
function rowItem(t) {
  return html`<button class="tl-row" data-act="open" data-id="${t.id}">
    ${portrait(t, 'tl-row-ph')}
    <span class="tl-row-main">
      <span class="tl-row-n">${t.name}</span>
      ${t.role ? html`<span class="tl-row-r">${listLine(t.role)}</span>` : ''}
      ${t.experience ? html`<span class="tl-row-e">${t.experience}</span>` : ''}
    </span></button>`;
}
function clubBlock(c, { first }) {
  const list = trainersFor(c.id);
  if (!list.length) return '';
  const [lead, ...rest] = list;
  return html`<section class="tl-club">
    <header class="tl-club-h wrap"><h2 class="t-title">${c.short}</h2><span class="t-sub">${hallLine(lead)} · ${nPlural(list.length, TR)}</span></header>
    ${heroItem(lead)}
    <div class="tl-rows">${rest.map(rowItem)}</div>
  </section>`;
}
function feed(sel) {
  const cs = sel === 'all' ? clubsWithTrainers() : [club(sel)];
  return html`<div class="tl-feed">${cs.map((c, i) => clubBlock(c, { first: i === 0 }))}</div>`;
}

export function trainersView() {
  const cs = clubsWithTrainers();
  if (!cs.length) return html`<div class="empty"><h3>Тренеров пока нет в списке</h3><p>Спросите в клубе, кто ведёт персональные тренировки.</p></div>`;
  if (!pick || (pick !== 'all' && !cs.some(c => c.id === pick))) pick = cs.some(c => c.id === myClub().id) ? myClub().id : 'all';
  if (cs.length === 1) pick = cs[0].id;
  const chips = cs.length > 1
    ? html`<div class="chips tl-chips">${[{ id: 'all', short: 'Все' }, ...cs].map(c => html`<button class="chip ${c.id === pick ? 'is-on' : ''}" data-act="club" data-id="${c.id}">${c.short}</button>`)}</div>`
    : '';
  const el = html`<div class="tl-view">${chips}<div class="tl-slot">${feed(pick)}</div></div>`;
  bind(el, {
    club(b) {
      if (b.dataset.id === pick) return;
      haptic('select');
      pick = b.dataset.id;
      $$('.chip', el).forEach(x => x.classList.toggle('is-on', x === b));
      b.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      const slot = $('.tl-slot', el), f = feed(pick);
      slot.replaceChildren(f);
      f.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.16,1,.3,1)' });
      const sc = el.closest('.scroll');
      if (sc && sc.scrollTop > el.offsetTop) sc.scrollTo({ top: Math.max(0, el.offsetTop - 8), behavior: 'smooth' });
    },
    open(b) { haptic('light'); nav.push('trainer', { id: b.dataset.id }, { from: $('.ph', b) || b }); },
  });
  return el;
}

/* ───────────── экран тренера ───────────── */
const nextBooking = id => upcoming().find(b => b.kind === 'pt' && b.trainerId === id);
const whenWords = (date, time) => `${weekday(date, true)}, ${fmtDate(date)}, ${time}`;

defineScreen('trainer', {
  live: true,
  render({ id }) {
    const t = trainer(id);
    if (!t) return page({ title: 'Тренер', body: html`<div class="empty"><h3>Тренер не найден</h3><p>Список тренеров обновился. Вернитесь назад и выберите тренера снова.</p></div>` });
    const c = club(t.clubId), e = expParts(t.experience), bk = nextBooking(t.id);
    const edu = (t.education || '').split(/;\s*/).map(s => s.trim()).filter(Boolean);
    const specs = (t.specializations || []).filter(Boolean);
    const body = html`<div class="trp-body">
      <header class="trp-hero">
        <div class="trp-ph-wrap">${portrait(t, 'trp-ph', { lazy: false, shade: true })}</div>
        <div class="trp-hero-txt"><div class="trp-where">${c.short} · ${hallLine(t)}</div>${posterName(t.name, 'trp-name')}</div>
      </header>
      <div class="trp-intro wrap rise">
        ${e ? html`<div class="trp-exp">${e.big ? html`<b class="t-num">${e.big}</b><span>${e.word}</span>` : html`<span class="trp-exp-t">${e.text}</span>`}</div>` : ''}
        ${t.role ? html`<p class="trp-role">${listLine(t.role)}</p>` : ''}
        ${t.titles ? html`<p class="trp-titles">${listLine(t.titles)}</p>` : ''}
      </div>
      ${bk ? html`<div class="rows trp-bk rise"><button class="row" data-act="booking" data-id="${bk.id}"><span class="row-ic y">${icon('calendar')}</span><span class="row-main"><span class="row-t">${cap(whenWords(bk.date, bk.time))}</span><span class="row-s">Вы записаны на персональную</span></span><span class="row-end">${icon('chev')}</span></button></div>` : ''}
      ${t.about ? html`<section class="sec rise"><div class="sec-h"><h2>О себе</h2></div><p class="trp-about">${t.about}</p></section>` : ''}
      ${specs.length ? html`<section class="sec rise"><div class="sec-h"><h2>Чем занимается</h2></div><ul class="trp-list">${specs.map(s => html`<li>${s}</li>`)}</ul></section>` : ''}
      ${edu.length ? html`<section class="sec rise"><div class="sec-h"><h2>Образование</h2></div><ul class="trp-list trp-edu">${edu.map(s => html`<li>${s}</li>`)}</ul></section>` : ''}
      <section class="sec rise"><div class="sec-h"><h2>Где тренирует</h2></div></section>
      <div class="rows trp-club rise"><button class="row" data-act="club"><span class="row-main"><span class="row-t">${c.name}</span><span class="row-s">${hallLine(t)}${c.address ? ` · ${c.address}` : ''}</span></span><span class="row-end">${icon('chev')}</span></button></div>
      <p class="trp-note wrap rise">Стоимость подтвердит тренер. Оплата в клубе.</p>
    </div>`;
    const foot = html`<button class="btn y" data-act="pt">Записаться на персональную</button>`;
    const el = page({ title: t.name, body, foot, clear: true });
    el.classList.add('trp');
    $('.page-title', el)?.remove();
    const handlers = {
      pt: () => { haptic('medium'); openBooking(t.id); },
      club: b => nav.push('club', { id: c.id }, { from: b }),
      booking: b => nav.push('booking', { id: b.dataset.id }, { from: b }),
    };
    bind(body, handlers); bind(foot, handlers);
    // шапка становится сплошной, когда портрет ушёл; портрет едет медленнее текста
    const sc = $('.scroll', el), bar = $('.bar', el), ph = $('.trp-ph-wrap', el);
    let raf = 0;
    sc.addEventListener('scroll', () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const y = sc.scrollTop, H = ph.offsetHeight;
        bar.classList.toggle('tl-solid', y > H - bar.offsetHeight - 24);
        if (y < H) ph.style.transform = `translateY(${Math.max(0, y) * .35}px)`;
      });
    }, { passive: true });
    return rise(el);
  },
});

/* ───────────── запись на персональную ───────────── */
function dayInfo(t, d) {
  const slots = ptSlots(t.id, d), hall = hallOfId(t.hallId), open = !!hall?.hours?.[wdOf(d)];
  return { date: iso(d), d: toDate(iso(d)), slots, open, free: slots.filter(s => s.free).length };
}
const partOf = h => (h < 12 ? 'Утро' : h < 17 ? 'День' : 'Вечер');

export function openBooking(trainerId) {
  const t = trainer(trainerId); if (!t) return;
  const c = club(t.clubId);
  const days = Array.from({ length: 14 }, (_, i) => dayInfo(t, addDays(new Date(), i)));
  const firstFree = days.find(x => x.free) || days[0];
  let sel = firstFree.date, time = null, done = false;

  const body = html`<div class="pt">
    <div class="pt-days">${days.map(x => html`<button class="pt-day ${x.open ? '' : 'is-closed'} ${x.open && !x.free ? 'is-full' : ''} ${x.date === sel ? 'is-on' : ''} ${x === days[0] ? 'is-today' : ''}" data-act="day" data-d="${x.date}">
      <span class="pt-wd">${weekday(x.d, true)}</span><b class="t-num">${x.d.getDate()}</b><span class="pt-mo">${fmtDate(x.d, { short: true }).split(' ')[1]}</span></button>`)}</div>
    <div class="pt-slot"></div>
  </div>`;
  const foot = html`<div class="pt-foot"><p class="pt-note pt-note-f">${icon('info')}<span>Стоимость подтвердит тренер. Оплата в клубе</span></p><button class="btn y" data-act="go" disabled>Выберите время</button></div>`;
  const s = openSheet({ title: t.name, sub: `Персональная тренировка · ${c.short}`, body, foot, tall: true, cls: 'pt-sheet' });

  const btn = () => $('[data-act=go]', foot);
  function setBtn() {
    const b = btn(); if (!b) return;
    b.disabled = !time;
    b.textContent = time ? `Записаться на ${whenWords(sel, time)}` : 'Выберите время';
  }
  function slotView() {
    const x = days.find(y => y.date === sel);
    const fresh = dayInfo(t, x.d); x.slots = fresh.slots; x.free = fresh.free;
    if (!x.free) {
      const next = days.find(y => y.date > sel && y.free) || days.find(y => y.free && y.date !== sel);
      const title = !x.open
        ? `${WD_ACC[wdOf(x.d)]} в зале ${side() === 'men' ? 'женский' : 'мужской'} день`
        : x === days[0] ? 'На сегодня свободного времени нет' : 'В этот день у тренера всё занято';
      const p = !x.open ? `${t.name} принимает в ${hallLine(t).split(': ')[1] || 'дни своего зала'}.` : 'Выберите другой день, свободные часы есть рядом.';
      return html`<div class="empty pt-empty"><h3>${title}</h3><p>${p}</p>${next ? html`<button class="btn line" data-act="day" data-d="${next.date}">Перейти на ${weekday(next.d, true)}, ${fmtDate(next.d)}</button>` : ''}</div>`;
    }
    const groups = [];
    x.slots.forEach(sl => { const g = partOf(+sl.time.slice(0, 2)); let last = groups[groups.length - 1]; if (!last || last.g !== g) groups.push(last = { g, items: [] }); last.items.push(sl); });
    return html`<div class="pt-times">
      <div class="pt-date">${cap(weekday(x.d))}, ${fmtDate(x.d)}<span>${nPlural(x.free, ['свободный час', 'свободных часа', 'свободных часов'])}</span></div>
      ${groups.map(g => html`<div class="pt-g"><div class="pt-gl">${g.g}</div><div class="pt-grid">${g.items.map(sl => html`<button class="pt-t t-num ${sl.free ? '' : 'is-taken'} ${sl.time === time ? 'is-on' : ''}" data-act="time" data-t="${sl.time}" ${sl.free ? '' : raw('disabled aria-disabled="true"')}>${sl.time}</button>`)}</div></div>`)}
    </div>`;
  }
  function drawSlots(animate) {
    const holder = $('.pt-slot', body), v = slotView();
    holder.replaceChildren(v);
    if (animate) v.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
    setBtn();
  }
  bind(body, {
    day(b) {
      if (done || b.dataset.d === sel) return;
      haptic('select');
      sel = b.dataset.d; time = null;
      $$('.pt-day', body).forEach(x => x.classList.toggle('is-on', x.dataset.d === sel));
      $(`.pt-day[data-d="${sel}"]`, body)?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      drawSlots(true);
    },
    time(b) {
      if (done || b.disabled) return;
      haptic('select');
      time = b.dataset.t;
      $$('.pt-t', body).forEach(x => x.classList.toggle('is-on', x === b));
      setBtn();
    },
  });
  foot.addEventListener('click', e => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    if (a.dataset.act === 'go' && time && !done) confirm();
    if (a.dataset.act === 'done') { haptic('light'); s.close(true); }
    if (a.dataset.act === 'show') { const id = a.dataset.id; s.close(true); nav.push('booking', { id }); }
  });
  function confirm() {
    done = true;
    const id = uid('pt'), date = sel, at = time, d = toDate(date);
    book({ id, kind: 'pt', trainerId: t.id, date, time: at, title: 'Персональная тренировка', trainer: t.name, clubId: t.clubId, hallId: t.hallId });
    haptic('success');
    const title = $('.sheet-title', s.el), sub = $('.sheet-sub', s.el);
    if (title) title.textContent = 'Вы записаны';
    if (sub) sub.textContent = 'Запись сохранена и видна на главном экране';
    const ok = html`<div class="pt-ok">
      <div class="pt-ok-when rise"><b class="t-num">${at}</b><span>${cap(weekday(d))}, ${fmtDate(d)}</span></div>
      <div class="rows pt-ok-rows rise">
        <div class="row">${portrait(t, 'pt-ok-ph', { lazy: false })}<span class="row-main"><span class="row-t">${t.name}</span><span class="row-s">Персональная тренировка</span></span></div>
        <div class="row"><span class="row-main"><span class="row-t">${c.short}</span><span class="row-s wrap-ok">${hallLine(t)}${c.address ? ` · ${c.address}` : ''}</span></span></div>
      </div>
      <p class="pt-note rise">${icon('info')}<span>Стоимость подтвердит тренер. Оплата в клубе</span></p>
    </div>`;
    const h0 = s.el.offsetHeight;
    body.replaceChildren(ok);
    s.el.classList.remove('is-tall');   // лист садится по содержимому подтверждения
    const h1 = s.el.offsetHeight;
    if (h0 > h1) s.el.animate([{ transform: `translateY(${h1 - h0}px)` }, { transform: 'translateY(0)' }], { duration: 500, easing: 'cubic-bezier(.32,.72,0,1)' });
    s.body.scrollTop = 0;
    foot.replaceChildren(html`<div class="btn-row pt-ok-btns"><button class="btn line" data-act="show" data-id="${id}">Открыть запись</button><button class="btn y" data-act="done">Готово</button></div>`);
    rise(ok);
  }
  drawSlots(false);
  requestAnimationFrame(() => $('.pt-day.is-on', body)?.scrollIntoView({ block: 'nearest', inline: 'center' }));
}
