// «Спросите клуб» — онлайн-помощник Atletica внутри приложения. Ответ — короткая фраза и карточка действия.
// Ответы собираются здесь же из настоящих данных клуба (model.js / DATA); сети и живых запросов нет.
import { html, icon, bind, photo, rise, $, $$, nav, openSheet, confirmSheet, toast, haptic, odometer,
  money, nPlural, DAYS, fmtDate, weekday, iso, toDate, addDays, daysBetween, cap, uid, wait } from '../ui.js';
import { DATA, store, me, side, club, myClub, hallOf, dayOwner, sideWord, loadToday, loadWord,
  tariffsFor, singlesFor, membership, freeze, unfreeze, classesOn, hasClasses, book, unbook, upcoming,
  trainersFor, today } from '../model.js';
import { dayRibbon, weekStrip, statusWords } from '../widgets.js';
import { openBuy, openReceipt } from './buy.js';
import { openFreeze, openGuest } from './member.js';
import { openPass } from './pass.js';

const MAX = 30;
const WHERE = { beybulatova: 'на Бейбулатова', etazhi: 'в «Этажах»', mirkato: 'в Миркато' };
const WD_GEN = ['воскресенья', 'понедельника', 'вторника', 'среды', 'четверга', 'пятницы', 'субботы'];
const WD_ACC = ['воскресенье', 'понедельник', 'вторник', 'среду', 'четверг', 'пятницу', 'субботу'];
const WD_DAT = ['воскресеньям', 'понедельникам', 'вторникам', 'средам', 'четвергам', 'пятницам', 'субботам'];
const GUESTS = ['гостевой визит', 'гостевых визита', 'гостевых визитов'];

/* ───────── слова ───────── */
const dt = d => fmtDate(d, { year: toDate(d).getFullYear() !== new Date().getFullYear() });
const hh = h => (h >= 24 ? 'полуночи' : String(h));
const hrs = x => (x ? `${x.open}–${x.close}` : '');
const otherSide = sd => (sd === 'men' ? 'women' : 'men');
const hallName = (id, sd = side()) => (club(id).sharedHall ? club(id).short : `${club(id).short} · ${sideWord(sd, 'adj')} зал`);
const hallWhere = (id, sd = side()) => (club(id).sharedHall ? WHERE[id] : `в ${sd === 'men' ? 'мужском' : 'женском'} зале ${WHERE[id]}`);
const listAnd = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' и ' + a[a.length - 1]);
const range = (a, b) => { const x = toDate(a), y = toDate(b); return x.getMonth() === y.getMonth() ? `${x.getDate()}–${fmtDate(y)}` : `${fmtDate(x)} – ${fmtDate(y)}`; };
const fromWord = d => { const n = daysBetween(today(), d); return n <= 0 ? 'с сегодняшнего дня' : n === 1 ? 'с завтра' : `с ${WD_GEN[toDate(d).getDay()]}, ${fmtDate(d)},`; };
const short = s => String(s).split(/:| — /)[0].trim();
const rest = s => { const m = String(s).match(/(?::| — )(.+)$/); return m ? m[1].trim() : ''; };
const tel = c => `tel:${c.phoneE164}`;
const route = c => (c.geo ? `https://yandex.ru/maps/?rtext=~${c.geo[0]},${c.geo[1]}&rtt=auto` : `https://yandex.ru/maps/?text=${encodeURIComponent('Махачкала, ' + c.address)}`);

/* ───────── понимание вопроса ───────── */
const norm = s => ' ' + String(s).toLowerCase().replace(/ё/g, 'е').replace(/[«»"“”„.,!?;:()]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
function clubIn(t) {
  if (/бейбулат|редукт|редух/.test(t)) return 'beybulatova';
  if (/ этажи | этажах | этажей | этажам |кирова|калинина|гамидова/.test(t)) return 'etazhi';
  if (/миркат|троллейб|акушинск/.test(t)) return 'mirkato';
  return null;
}
const NUMW = { одну: 1, один: 1, два: 2, две: 2, три: 3, четыре: 4, пять: 5, шесть: 6, семь: 7, восемь: 8, девять: 9, десять: 10, четырнадцать: 14, пятнадцать: 15, двадцать: 20, тридцать: 30 };
const numOf = w => (/^\d+$/.test(w) ? +w : NUMW[w] || 0);
function parseDays(t) {
  let m;
  if ((m = t.match(/ (\d+|[а-я]+) (дн|день|дня|сут)/)) && numOf(m[1])) return numOf(m[1]);
  if ((m = t.match(/ (\d+|[а-я]+) недел/)) && numOf(m[1])) return numOf(m[1]) * 7;
  if (/ пару недель/.test(t)) return 14;
  if (/ недел/.test(t)) return 7;
  if ((m = t.match(/ (\d+|[а-я]+) месяц/)) && numOf(m[1])) return numOf(m[1]) * 30;
  if (/ месяц/.test(t)) return 30;
  return 0;
}
const MON = ['январ', 'феврал', 'март', 'апрел', 'ма[яй]', 'июн', 'июл', 'август', 'сентябр', 'октябр', 'ноябр', 'декабр'];
function parseFrom(t) {
  const t0 = toDate(today());
  if (/послезавтра/.test(t)) return iso(addDays(t0, 2));
  if (/завтра/.test(t)) return iso(addDays(t0, 1));
  if (/ с сегодня| сегодня | сейчас /.test(t)) return iso(t0);
  const wd = t.match(/ (?:с|со|в|во|от) (понедельник|вторник|сред|четверг|пятниц|суббот|воскресен)/);
  if (wd) { const k = ['воскресен', 'понедельник', 'вторник', 'сред', 'четверг', 'пятниц', 'суббот'].indexOf(wd[1]); let n = (k - t0.getDay() + 7) % 7; if (n === 0) n = 7; return iso(addDays(t0, n)); }
  const dm = t.match(/ с (\d{1,2})(?:-?го)?(?: (\S+))?/);
  if (dm && +dm[1] >= 1 && +dm[1] <= 31) {
    const mi = dm[2] ? MON.findIndex(r => new RegExp('^' + r).test(dm[2])) : -1;
    let d = new Date(t0); d.setDate(1);
    if (mi >= 0) { d.setMonth(mi); if (d < new Date(t0.getFullYear(), t0.getMonth(), 1)) d.setFullYear(d.getFullYear() + 1); }
    d.setDate(+dm[1]);
    if (mi < 0 && d < t0) { d = new Date(t0.getFullYear(), t0.getMonth() + 1, +dm[1], 12); }
    if (d >= t0) return iso(d);
  }
  return null;
}

/* ───────── подсказки по состоянию человека ───────── */
function starters() {
  const m = membership(), h = new Date().getHours(), sd = side();
  const late = h >= 21;
  const busy = late ? 'Когда завтра свободно' : 'Когда сегодня свободно';
  if (!m) return ['Сколько стоит абонемент', late ? busy : 'Когда в зале свободно', 'Чей сегодня день в «Этажах»', 'Что входит в абонемент', ...(sd === 'women' ? ['Что из групповых сегодня'] : [])];
  const a = [];
  if (m.state === 'expired') a.push('Продлить абонемент');
  if (m.frozen) a.push('Разморозить абонемент');
  if (m.state === 'soon') a.push('Продлить абонемент');
  if (upcoming().length) a.push('Мои записи');
  if (sd === 'women' && hasClasses('women')) a.push(late ? 'Какие групповые завтра' : 'Что из групповых сегодня');
  if (!m.frozen && m.state !== 'expired') a.push('Заморозить абонемент на неделю');
  a.push(busy, 'Привести друга', 'Записаться к тренеру', 'Сколько дней осталось', 'Продлить абонемент');
  return [...new Set(a)].slice(0, 7);
}

/* ───────── ответы: {text, k, d, chips} ───────── */
function answer(q) {
  const t = norm(q);
  const has = re => re.test(t);
  const words = t.trim().split(' ').length;
  if (has(/ (привет|здравств\S*|добрый|доброе|доброго|салам|ассалам\S*|салам алейкум) /) && words < 6) return aHello();
  if (has(/спасиб|благодар/) && words < 6) return aThanks();
  if (has(/ не работает| сломал| сломан|грязн|жалоб|жалов|претензи|недовол|ужасн|хамят|хамств|нагруб|нет горяч|холодная вода|верните деньги|вернуть деньги/)) return aHuman(t, true);
  if (has(/нейросет|искусственн| ии |робот| бот |chatgpt|gpt|кто ты|ты кто|ты человек|ты живой|с кем я/)) return aWho();
  if (has(/оператор|живой|человек|администратор|менеджер|позвон|связаться|номер клуба|телефон клуба|whatsapp|ватсап|вотсап/)) return aHuman(t);
  if (has(/разморо|отмени\S* замороз/)) return aUnfreeze();
  if (has(/заморо|заморож|пауз|приостанов|в отпуск|уезжаю/)) return aFreeze(t);
  if (has(/продл/)) return aRenew();
  if (has(/мои записи|моя запись|мою запись|моя тренировка|я записан|куда я записан/)) return aMine();
  if (has(/сколько\S*( дней)? остал|остал\S* дн|мой абонемент|до какого|когда закончи|когда заканчива|срок абонем/)) return aLeft();
  if (has(/ гост|друг|подруг|привест|привести|приведу|привожу/)) return aGuest();
  if (has(/пропуск| qr|кьюар|куар| код | кодом|войти| вход |турникет/)) return aPass();
  if (has(/персонал/)) return aTrainers(t);
  if (has(/входит|включен|хаммам|саун|парн|бассейн|джакузи| спа |полотенц|душ|шкаф|локер|бочк|сквош|солярий|массаж|wi-?fi|вайфай| бар |коктейл|детск|молельн|теннис|бокс|единоборств|октагон/)) return aIncluded(t);
  if (has(/ разов|один раз|на один день|однораз/)) return aSingle(t);
  if (has(/сколько сто|стоимост| цен|прайс|абонемент|тариф|купить|почем|сколько за|оплатить/)) return aPrice(t);
  if (has(/свободн|загруж|народ|людн|много людей| пик|когда лучше|когда прийти|пусто/)) return aLoad(t);
  if (has(/группов|йог|расписан|заняти|танц|стретч|сайкл|пилатес|бачат|интенсив|зумб/)) return aClasses(t);
  if (has(/тренер|тренировк/)) return aTrainers(t);
  if (has(/открыт|часы|до скольки|во сколько|работает|закрыва|режим|график/)) return aHours(t);
  if (has(/женск|мужск| чей | дни |день/)) return aDays(t);
  if (has(/адрес| где |как добрат|доехать|дойти|парков|найти|этаже|маршрут|навигатор/)) return aAddress(t);
  if (has(/ чек|платеж|оплат|списал|квитанц/)) return aPayments();
  return aUnknown();
}

function aHello() { const n = me()?.name; return { text: `Здравствуйте${n ? ', ' + n : ''}. Чем помочь?`, chips: starters().slice(0, 3) }; }
function aWho() { return { text: 'Я онлайн-помощник Atletica: отвечаю на вопросы о клубе и помогаю с абонементом. Если нужен человек, покажу, как связаться с администратором.', chips: starters().slice(0, 3) }; }
function aThanks() { return { text: 'Пожалуйста. Если понадобится что-то ещё, пишите.', chips: starters().slice(0, 3) }; }
function aUnknown() { return { text: 'Этого я пока не знаю. Могу помочь с этим:', k: 'menu', d: { items: starters().slice(0, 4), clubId: myClub().id } }; }
function aHuman(t, complaint = false) {
  const id = clubIn(t) || myClub().id;
  return { text: complaint ? 'Спасибо, что сказали. Такое лучше сразу решить с администратором клуба: позвоните или напишите.' : 'С этим поможет администратор клуба. Быстрее всего позвонить, можно и написать в WhatsApp.', k: 'human', d: { clubId: id } };
}

function aPrice(t, pre = '') {
  const id = clubIn(t) || myClub().id, others = Object.keys(WHERE).filter(x => x !== id);
  return { text: `${pre}Вот цены на абонементы ${hallWhere(id)}.`, k: 'price', d: { clubId: id, sd: side() },
    chips: ['Что входит в абонемент', ...others.map(o => `Цены ${WHERE[o]}`), 'Разовое посещение'].slice(0, 3) };
}
function aSingle(t) {
  const id = clubIn(t) || myClub().id, ss = singlesFor(id);
  if (!ss.length) return aPrice(t);
  const text = ss.length === 1 ? `Разовое посещение ${hallWhere(id)} стоит ${money(ss[0].price)}.`
    : `Разовое посещение ${hallWhere(id)} стоит ${listAnd(ss.map(s => `${money(s.price)} ${s.priceNote || ''}`.trim()))}.`;
  return { text, k: 'single', d: { clubId: id }, chips: ['Сколько стоит абонемент', 'Когда в зале свободно'] };
}

function aFreeze(t) {
  const m = membership();
  if (!m) {
    const months = [...new Set(tariffsFor(myClub().id).filter(x => x.freezeDays > 0 && !/дневн/i.test(x.title)).map(x => x.months))].sort((a, b) => a - b);
    return { ...aPrice(t, `У вас пока нет абонемента, поэтому замораживать нечего. Заморозка входит в абонементы на ${listAnd(months.map(String))} месяцев. `), chips: ['Что входит в абонемент', 'Когда в зале свободно'] };
  }
  if (m.state === 'expired') return { text: `Абонемент закончился ${dt(m.end)}, замораживать уже нечего. Могу помочь продлить.`, k: 'renew' };
  if (m.frozen) return aUnfreeze();
  if (m.freezeLeft <= 0) return { text: 'В вашем абонементе дней заморозки не осталось. Если нужен перерыв, администратор клуба подскажет, что можно сделать.', k: 'human', d: { clubId: m.clubId } };
  let days = parseDays(t) || 7, cut = '';
  const from = parseFrom(t) || iso(addDays(toDate(today()), 1));
  if (days > m.freezeLeft) { cut = `В запасе ${nPlural(m.freezeLeft, DAYS)} заморозки, поэтому предлагаю на все. `; days = m.freezeLeft; }
  const newEnd = iso(addDays(m.end, days)), left = m.freezeLeft - days;
  const tail = left > 0 ? `в запасе останется ${nPlural(left, DAYS)}` : 'запас заморозки на этом закончится';
  return { text: `${cut}Могу заморозить ${fromWord(from)} на ${nPlural(days, DAYS)}. Абонемент закончится ${dt(newEnd)}, ${tail}.`,
    k: 'freeze', d: { from, days, oldEnd: m.end, newEnd, left }, chips: ['Сколько дней осталось', 'Привести друга'] };
}
function aUnfreeze() {
  const m = membership();
  if (!m?.frozen) return { text: m ? 'Абонемент сейчас не заморожен, размораживать нечего.' : 'У вас пока нет абонемента.', chips: m ? ['Заморозить абонемент на неделю', 'Сколько дней осталось'] : ['Сколько стоит абонемент'] };
  const planned = m.freezePlanned;
  return { text: planned ? `Заморозка запланирована с ${fmtDate(m.frozen.from)} по ${fmtDate(addDays(m.frozen.to, -1))}. Могу её отменить, дни вернутся в запас.`
    : `Абонемент заморожен до ${fmtDate(m.frozen.to)}. Могу разморозить сегодня, неиспользованные дни вернутся в запас.`, k: 'unfreeze', d: { planned } };
}
function aRenew() {
  const m = membership();
  if (!m) return aPrice('', 'У вас пока нет абонемента, продлевать нечего. ');
  if (m.state === 'expired') return { text: `Абонемент закончился ${dt(m.end)}. Новый срок начнётся с сегодняшнего дня.`, k: 'renew' };
  return { text: `Абонемент действует до ${dt(m.end)}, осталось ${nPlural(m.left, DAYS)}. Новый срок прибавится к этой дате, ничего не пропадёт.`, k: 'renew', chips: ['Сколько стоит абонемент', 'Заморозить абонемент на неделю'] };
}
function aLeft() {
  const m = membership();
  if (!m) return aPrice('', 'У вас пока нет абонемента. ');
  if (m.state === 'expired') return { text: `Абонемент закончился ${dt(m.end)}.`, k: 'renew' };
  const text = m.frozenNow ? `Абонемент заморожен до ${fmtDate(m.frozen.to)}. Осталось ${nPlural(m.left, DAYS)}, он действует до ${dt(m.end)}.`
    : `Осталось ${nPlural(m.left, DAYS)}, абонемент действует до ${dt(m.end)}.`;
  return { text, k: 'left', chips: m.state === 'soon' ? ['Продлить абонемент'] : ['Заморозить абонемент на неделю', 'Привести друга'] };
}
function aGuest() {
  const m = membership(), id = myClub().id;
  const single = singlesFor(id)[0];
  if (!m || m.state === 'expired') {
    const ts = tariffsFor(id).filter(x => x.guestVisits > 0 && !/дневн/i.test(x.title)).sort((a, b) => a.months - b.months);
    return { text: `Гостевые визиты входят в абонементы на ${listAnd(ts.map(x => String(x.months)))} месяцев: ${listAnd(ts.map(x => String(x.guestVisits)))} визитов.${single ? ` Без абонемента друг может прийти по разовому посещению за ${money(single.price)}.` : ''}`, k: 'price', d: { clubId: id, sd: side() } };
  }
  if (m.guestLeft <= 0) return { text: `Гостевые визиты по абонементу закончились.${single ? ` Друг может прийти по разовому посещению за ${money(single.price)}.` : ''}`, k: 'single', d: { clubId: id } };
  return { text: `У вас ${nPlural(m.guestLeft, GUESTS)} из ${m.guestTotal}. Билет на имя друга можно создать здесь и отправить ему ссылкой.`, k: 'guest', chips: ['Когда в зале свободно', 'Чей сегодня день в «Этажах»'] };
}
function aPass() {
  const m = membership();
  if (!m && !store.get().flags.single) return aPrice('', 'Пропуск появится, как только у вас будет абонемент или разовое посещение. ');
  return { text: 'Пропуск всегда под жёлтой кнопкой внизу экрана. Код работает и без интернета, а если сканер его не прочитает, назовите на стойке шесть цифр под кодом.', k: 'pass' };
}
function aMine() {
  const up = upcoming();
  if (!up.length) return { text: 'Записей пока нет. Можно записаться на групповое занятие или к тренеру.', chips: [hasClasses(side()) ? 'Что из групповых сегодня' : 'Записаться к тренеру', 'Записаться к тренеру'].filter((x, i, a) => a.indexOf(x) === i) };
  return { text: up.length === 1 ? 'У вас одна запись.' : `У вас ${nPlural(up.length, ['запись', 'записи', 'записей'])}.`, k: 'mine' };
}

function aLoad(t) {
  const id = clubIn(t) || myClub().id, sd = side(), c = club(id), now = new Date();
  const tomorrow = /завтра/.test(t);
  const date = tomorrow ? (() => { const x = addDays(now, 1); x.setHours(5, 0, 0, 0); return x; })() : now;
  const lt = loadToday(id, sd, date);
  if (!lt.curve.length) {
    const o = dayOwner(id, date);
    const next = Array.from({ length: 7 }, (_, i) => addDays(date, i + 1)).find(x => hallOf(id, sd).hours[((x.getDay() + 6) % 7) + 1]);
    return { text: `${tomorrow ? 'Завтра' : 'Сегодня'} ${WHERE[id]} ${o === 'both' ? 'зал не работает' : sideWord(o, 'adj') + ' день'}.${next ? ` Ваш ближайший день: ${WD_ACC[next.getDay()]}, ${fmtDate(next)}.` : ''}`, k: 'days', d: { clubId: id } };
  }
  let text;
  const st = statusWords(id, sd, now);
  if (tomorrow) text = lt.best ? `Завтра обычно свободнее всего с ${hh(lt.best.from)} до ${hh(lt.best.to)}.` : 'Завтра зал работает весь день.';
  else {
    text = lt.now ? `Сейчас ${loadWord(lt.now.v)}.` : st.open ? '' : `Сейчас зал закрыт, откроется ${st.openAt && iso(st.openAt) === iso(now) ? 'в ' + st.openAt.toTimeString().slice(0, 5) : 'завтра'}.`;
    if (lt.best && lt.best.from > now.getHours()) text += ` Свободнее всего сегодня с ${hh(lt.best.from)} до ${hh(lt.best.to)}.`;
    else { const tb = loadToday(id, sd, (() => { const x = addDays(now, 1); x.setHours(5, 0, 0, 0); return x; })()).best; if (tb) text += ` Завтра свободнее всего с ${hh(tb.from)} до ${hh(tb.to)}.`; }
  }
  return { text: text.trim(), k: 'load', d: { clubId: id, date: tomorrow ? iso(date) : null }, chips: [c.sharedHall ? 'Какие дни мужские и женские' : 'До скольки сегодня открыто', 'Где клуб и как добраться'] };
}
function aHours(t) {
  const id = clubIn(t) || myClub().id, st = statusWords(id);
  const tm = hallOf(id).hours[((addDays(new Date(), 1).getDay() + 6) % 7) + 1];
  return { text: `${st.line}.${tm ? ` Завтра ${WHERE[id]} открыто с ${tm.open} до ${tm.close === '00:00' ? 'полуночи' : tm.close}.` : ''}`, k: 'hours', d: { clubId: id }, chips: ['Когда в зале свободно', 'Где клуб и как добраться'] };
}
function genderText(id) {
  const c = club(id), hs = c.halls.filter(h => h.genderDays);
  const part = h => `${h.kind === 'men' ? 'мужчины' : 'женщины'} ${/^в[тс]/.test(WD_ACC[h.genderDays.weekdays[0] % 7]) ? 'во' : 'в'} ${listAnd(h.genderDays.weekdays.map(w => WD_ACC[w % 7]))}`;
  return cap(hs.map(part).join(', ')) + '.';
}
function aDays(t) {
  const asked = clubIn(t), id = asked || myClub().id, c = club(id);
  if (!c.sharedHall) {
    const fl = c.halls.map(h => `${sideWord(h.kind, 'adj')} на ${h.floor} этаже`);
    return { text: `${cap(WHERE[id])} мужской и женский залы раздельные и работают каждый день: ${fl.join(', ')}.`, k: 'halls', d: { clubId: id }, chips: ['Чей сегодня день в «Этажах»', 'Чей сегодня день в Миркато'] };
  }
  const o = dayOwner(id);
  return { text: `Сегодня ${WHERE[id]} ${sideWord(o, 'adj')} день. ${genderText(id)}`, k: 'days', d: { clubId: id }, chips: [id === 'etazhi' ? 'Чей сегодня день в Миркато' : 'Чей сегодня день в «Этажах»', 'Где клуб и как добраться'] };
}
function aAddress(t) {
  const id = clubIn(t) || myClub().id, c = club(id), others = Object.keys(WHERE).filter(x => x !== id);
  return { text: `Вот как найти клуб ${WHERE[id]}.${/парков/.test(t) ? ` Парковка ${c.parking}.` : ''}`, k: 'address', d: { clubId: id }, chips: others.map(o => `Адрес ${o === 'etazhi' ? '«Этажей»' : club(o).short}`) };
}
const ITEMS = [/хаммам/, /саун|парн/, /полотенц/, /душ/, /шкаф|локер/, /бочк/, /сквош/, /солярий/, /массаж/, /wi-?fi|вайфай/, / бар |коктейл/, /детск/, /молельн/, /теннис/, /бокс|единоборств|октагон/];
const MATCH = [/хаммам/, /саун|парн/, /полотенц/, /душ/, /шкаф|локер/, /бочк/, /сквош/, /солярий/, /массаж/, /wi-fi/, /бар|коктейл/, /детск/, /молельн/, /теннис/, /бокс|единоборств|октагон/];
function aIncluded(t) {
  const id = clubIn(t) || myClub().id, sd = side(), inc = DATA.INCLUDED.byClub[id];
  const mine = x => x.side === 'both' || x.side === sd;
  const IN = inc.inMembership.filter(mine), PAID = inc.paidExtra.filter(mine);
  const wanted = ITEMS.map((re, i) => (re.test(t) ? MATCH[i] : null)).filter(Boolean);
  const unknown = /бассейн|джакузи| спа |аквааэроб|кафе|ресторан/.test(t);
  if (wanted.length || unknown) {
    const hitIn = IN.filter(x => wanted.some(re => re.test(x.name.toLowerCase())));
    const hitPaid = PAID.filter(x => wanted.some(re => re.test(x.name.toLowerCase())));
    if (unknown || (!hitIn.length && !hitPaid.length)) return { text: 'Про это точно не скажу, поэтому не буду гадать. Быстрее всего уточнить у администратора по телефону.', k: 'human', d: { clubId: id } };
    const items = [...hitIn.map(x => ({ n: short(x.name), s: rest(x.name), v: 'В абонементе' })), ...hitPaid.map(x => ({ n: short(x.name), s: x.priceNote || '', v: 'Отдельно' }))];
    return { text: hitIn.length ? `Да, ${hallWhere(id, sd)} это есть, и это входит в абонемент.` : `Это есть ${hallWhere(id, sd)}, но оплачивается отдельно.`, k: 'incl', d: { clubId: id, items }, chips: ['Что входит в абонемент', 'Сколько стоит абонемент'] };
  }
  const items = IN.map(x => ({ n: short(x.name), s: '' }));
  return { text: `Вот что входит в абонемент ${hallWhere(id, sd)}. Ещё к абонементам на срок от трёх месяцев прилагаются заморозка, гостевые визиты и коктейли из бара.`, k: 'incl', d: { clubId: id, items, all: true }, chips: ['Сколько стоит абонемент', 'Когда в зале свободно'] };
}
function aPayments() {
  const p = store.get().payments[0];
  if (!p) return { text: 'Платежей пока нет. Первый появится здесь сразу после покупки, вместе с чеком.', chips: ['Сколько стоит абонемент'] };
  return { text: `Последний платёж прошёл ${dt(p.t)}: ${p.title.toLowerCase()}, ${money(p.amount)}.`, k: 'pay' };
}
function pickTrainers(id) {
  let list = trainersFor(id);
  if (!list.length) { list = trainersFor(null); id = list[0]?.clubId || id; }
  const sorted = [...list].sort((a, b) => (/старш/i.test(b.role) ? 1 : 0) - (/старш/i.test(a.role) ? 1 : 0));
  return { id, ids: sorted.slice(0, 3).map(x => x.id), total: list.length };
}
function aTrainers(t) {
  const want = clubIn(t) || myClub().id, p = pickTrainers(want);
  const moved = p.id !== want ? `Тренеры для вас сейчас есть ${WHERE[p.id]}. ` : '';
  return { text: `${moved}${moved ? '' : `Вот тренеры ${hallWhere(p.id)}. `}У каждого можно выбрать время и записаться. Стоимость персональной тренировки подтвердит тренер.`, k: 'trainers', d: { clubId: p.id, ids: p.ids, total: p.total } };
}
function aClasses(t) {
  const sd = side();
  if (!hasClasses(sd) || sd === 'men') {
    const p = pickTrainers(myClub().id);
    return { text: 'Групповые занятия идут в женских залах. В мужских залах есть тренажёрный зал и персональные тренировки.', k: 'trainers', d: { clubId: p.id, ids: p.ids, total: p.total } };
  }
  const id = clubIn(t) || myClub().id, now = new Date(), hm0 = now.toTimeString().slice(0, 5), items = [];
  const onlyTomorrow = /завтра/.test(t);
  for (let i = onlyTomorrow ? 1 : 0; i < 8 && items.length < 3; i++) {
    const d = addDays(now, i);
    classesOn(d, { clubId: id }).filter(c => i > 0 || c.time > hm0).forEach(c => { if (items.length < 3) items.push({ key: c.key, date: c.date, time: c.time, title: c.title, trainer: c.trainer, clubId: c.clubId, hallId: c.hallId, left: c.left }); });
  }
  if (!items.length) return { text: `${cap(WHERE[id])} на ближайшую неделю занятий в расписании нет.`, chips: ['Записаться к тренеру'] };
  const first = items[0].date === today() ? '' : (/сегодня/.test(t) ? 'Сегодня занятий больше нет. ' : '');
  return { text: `${first}Ближайшие групповые ${WHERE[id]}. Запишитесь прямо здесь, место закрепится за вами.`, k: 'classes', d: { clubId: id, items } };
}

/* ───────── карточка действия ───────── */
const btnEl = b => (b.href
  ? html`<a class="btn ac-b ${b.y ? 'y' : 'line'}" href="${b.href}" ${b.href.startsWith('http') ? 'target="_blank" rel="noopener"' : ''}>${b.ic ? icon(b.ic) : ''}<span>${b.label}</span></a>`
  : html`<button class="btn ac-b ${b.y ? 'y' : b.ghost ? 'ghost' : 'line'}" data-act="${b.act}" ${b.id ? `data-id="${b.id}"` : ''}>${b.ic ? icon(b.ic) : ''}<span>${b.label}</span></button>`);
function rowEl(r) {
  const inner = html`<span class="ac-lead">${r.lead || ''}</span><span class="ac-m"><span class="ac-rt">${r.t}</span>${r.s ? html`<span class="ac-rs">${r.s}</span>` : ''}</span>${r.v != null ? html`<span class="ac-v ${r.vCls || ''}">${r.v}</span>` : ''}${r.end || ''}${r.act ? icon('chev', 'ac-chev') : ''}`;
  if (!r.lead) inner.firstElementChild?.remove?.();
  return r.act ? html`<button class="ac-r tap" data-act="${r.act}" data-id="${r.id || ''}" data-q="${r.q || ''}">${inner}</button>` : html`<div class="ac-r">${inner}</div>`;
}
function card({ head, rows = [], body = null, note = '', btns = [], two = false, done = null, cls = '' }) {
  return html`<div class="ac ${done ? 'is-done' : ''} ${cls}">
    ${done ? html`<div class="ac-done">${icon('check')}<div><div class="ac-dt">${done.t}</div>${done.s ? html`<div class="ac-ds">${done.s}</div>` : ''}</div></div>` : ''}
    ${head && !done ? html`<div class="ac-h">${head}</div>` : ''}
    ${body ? html`<div class="ac-body">${body}</div>` : ''}
    ${rows.length ? html`<div class="ac-rows">${rows.map(rowEl)}</div>` : ''}
    ${note ? html`<div class="ac-note">${note}</div>` : ''}
    ${btns.length ? html`<div class="ac-btns ${two ? 'two' : ''}">${btns.map(btnEl)}</div>` : ''}
  </div>`;
}
const callBtns = c => [{ label: 'Позвонить в клуб', href: tel(c), ic: 'phone', y: true }, { label: 'Написать в WhatsApp клуба', href: c.whatsapp }];

const CARDS = {
  menu: (d) => card({ rows: d.items.map(q => ({ t: q, act: 'sug', q })), btns: [{ label: 'Позвонить в клуб', href: tel(club(d.clubId)), ic: 'phone', y: true }], cls: 'is-menu' }),
  human: (d) => { const c = club(d.clubId); return card({ head: `${c.short} · администратор`, rows: [{ t: 'Телефон клуба', v: c.phone }], btns: callBtns(c) }); },
  price: (d) => {
    const ts = tariffsFor(d.clubId, d.sd), main = ts.filter(x => !/дневн/i.test(x.title)), day = ts.filter(x => /дневн/i.test(x.title));
    const sub = x => [x.freezeDays ? `заморозка ${nPlural(x.freezeDays, DAYS)}` : '', x.guestVisits ? nPlural(x.guestVisits, ['гостевой визит', 'гостевых', 'гостевых']) : ''].filter(Boolean).join(' · ');
    return card({ head: hallName(d.clubId, d.sd),
      rows: main.map(x => ({ t: x.title, s: sub(x), v: money(x.price) })),
      note: day.length ? `Есть дневные абонементы, посещение до 16:00: ${listAnd(day.map(x => `${x.months === 12 ? 'на год' : x.months === 1 ? 'на месяц' : 'на ' + x.months + ' мес.'} за ${money(x.price)}`))}.` : '',
      btns: [{ label: 'Выбрать абонемент', act: 'buy', id: d.clubId, y: true }] });
  },
  single: (d) => card({ head: hallName(d.clubId), rows: singlesFor(d.clubId).map(x => ({ t: 'Разовое посещение', s: x.priceNote || '', v: money(x.price) })), btns: [{ label: 'Купить разовое посещение', act: 'single', id: d.clubId, y: true }] }),
  freeze: (d, done) => {
    if (done?.ok) return card({ done: { t: 'Абонемент заморожен', s: `${range(d.from, addDays(d.from, d.days - 1))}` }, rows: [{ t: 'Абонемент до', v: dt(d.newEnd) }, { t: 'Осталось в запасе', v: nPlural(d.left, DAYS) }], btns: [{ label: 'Отменить', act: 'freeze-undo', ghost: true }] });
    if (done?.undone) return card({ done: { t: 'Заморозку отменили', s: `Абонемент снова до ${dt(d.oldEnd)}` }, cls: 'is-quiet' });
    if (done?.stale) return card({ note: 'Условия уже поменялись. Спросите ещё раз, и я посчитаю заново.', btns: [{ label: 'Выбрать даты заморозки', act: 'freeze-more' }] });
    return card({ head: 'Заморозка',
      rows: [{ t: 'Даты', v: range(d.from, addDays(d.from, d.days - 1)) }, { t: 'Абонемент до', s: `было ${dt(d.oldEnd)}`, v: dt(d.newEnd) }, { t: 'Останется в запасе', v: nPlural(d.left, DAYS) }],
      btns: [{ label: `Заморозить на ${nPlural(d.days, DAYS)}`, act: 'freeze', y: true }, { label: 'Выбрать другие даты', act: 'freeze-more', ghost: true }] });
  },
  unfreeze: (d, done) => {
    if (done) return card({ done: { t: done.planned ? 'Заморозку отменили' : 'Абонемент разморожен', s: `Вернули ${nPlural(done.back, DAYS)} в запас` }, rows: [{ t: 'Абонемент до', v: dt(done.end) }] });
    const m = membership();
    if (!m?.frozen) return card({ note: 'Абонемент уже не заморожен.' });
    return card({ head: 'Заморозка', rows: [{ t: d.planned ? 'Запланирована' : 'Заморожен до', v: d.planned ? range(m.frozen.from, addDays(m.frozen.to, -1)) : fmtDate(m.frozen.to) }, { t: 'Абонемент до', v: dt(m.end) }],
      btns: [{ label: d.planned ? 'Отменить заморозку' : 'Разморозить сегодня', act: 'unfreeze', y: true }] });
  },
  renew: () => { const m = membership(); if (!m) return ''; return card({ head: `${m.club.short} · ${m.title}`, rows: [{ t: 'Осталось', v: nPlural(m.left, DAYS) }, { t: m.state === 'expired' ? 'Закончился' : 'Действует до', v: dt(m.end) }], btns: [{ label: 'Продлить', act: 'renew', y: true }] }); },
  left: () => {
    const m = membership(); if (!m) return '';
    const big = html`<div class="ac-big"><b class="t-num" data-odo>${m.left}</b><span>${nPlural(m.left, DAYS).replace(/^\d+\s/, '')}<br>до ${dt(m.end)}</span></div><div class="meter"><i style="transform:scaleX(${1 - m.pct})"></i></div>`;
    return card({ head: `${m.club.short} · ${m.title}`, body: big,
      rows: [{ t: 'Заморозка в запасе', v: nPlural(m.freezeLeft, DAYS) }, { t: 'Гостевые визиты', v: `${m.guestLeft} из ${m.guestTotal}` }],
      btns: [m.state === 'soon' ? { label: 'Продлить', act: 'renew', y: true } : { label: 'Открыть абонемент', act: 'membership' }] });
  },
  guest: () => {
    const m = membership(); if (!m) return '';
    const g = store.get().guests.slice(0, 2).map(x => ({ t: x.name, s: `${fmtDate(x.date)} · ${x.status === 'used' ? 'пришёл' : x.status === 'cancelled' ? 'отменён' : 'билет отправлен'}` }));
    return card({ head: 'Гостевые визиты', rows: [{ t: 'Осталось', v: `${m.guestLeft} из ${m.guestTotal}` }, ...g], btns: [{ label: 'Создать билет для друга', act: 'guest', y: true, ic: 'ticket' }] });
  },
  pass: () => card({ btns: [{ label: 'Открыть пропуск', act: 'pass', y: true, ic: 'qr' }] }),
  load: (d) => {
    const date = d.date ? toDate(d.date) : new Date();
    const r = dayRibbon(d.clubId, { date, caption: false });
    return card({ head: `${hallName(d.clubId)} · ${d.date ? 'завтра' : 'сегодня'}`, body: r, note: `Так обычно бывает по ${WD_DAT[date.getDay()]}.`, btns: [{ label: 'Открыть клуб', act: 'club', id: d.clubId }] });
  },
  hours: (d) => {
    const h = hallOf(d.clubId), c = club(d.clubId);
    const day = i => { const x = addDays(new Date(), i), w = ((x.getDay() + 6) % 7) + 1, o = c.sharedHall ? dayOwner(d.clubId, x) : 'both'; return { t: `${i ? 'Завтра' : 'Сегодня'}, ${weekday(x)}`, v: h.hours[w] ? hrs(h.hours[w]) : `${sideWord(o === 'both' ? otherSide(side()) : o, 'day')}` }; };
    return card({ head: hallName(d.clubId), rows: [day(0), day(1)], btns: [{ label: 'Маршрут', href: route(c), ic: 'route' }] });
  },
  days: (d) => card({ head: `${club(d.clubId).short} · неделя`, body: weekStrip(d.clubId), cls: 'has-wk' }),
  halls: (d) => { const c = club(d.clubId); return card({ head: c.short, rows: c.halls.map(h => ({ t: sideWord(h.kind, 'hall'), s: `${h.floor} этаж`, v: hrs(h.hours[((new Date().getDay() + 6) % 7) + 1]) })) }); },
  address: (d) => { const c = club(d.clubId); return card({ head: c.short, rows: [{ t: c.address, s: '' }, ...c.howToGet.slice(1, 3).map(x => ({ t: x, s: '', cls: 'w' })), { t: 'Парковка', s: c.parking }], btns: [{ label: 'Маршрут', href: route(c), ic: 'route', y: true }, { label: 'Позвонить', href: tel(c), ic: 'phone' }], two: true, cls: 'is-addr' }); },
  incl: (d) => card({ head: d.all ? `Входит в абонемент · ${hallName(d.clubId)}` : hallName(d.clubId), rows: d.items.map(x => ({ t: x.n, s: x.s, v: x.v })), cls: d.all ? 'is-list' : '' }),
  pay: () => { const p = store.get().payments[0]; if (!p) return ''; return card({ rows: [{ t: p.title, s: `${dt(p.t)} · чек ${p.receipt}`, v: money(p.amount), act: 'receipt', id: p.id }], btns: [{ label: 'Все платежи и чеки', act: 'payments' }] }); },
  mine: () => card({ rows: upcoming().slice(0, 3).map(b => ({ lead: html`<span class="ac-time t-num">${b.time}</span>`, t: b.title, s: `${cap(dayLabel(b.date))} · ${b.kind === 'pt' ? 'персональная' : b.trainer || ''}`, act: 'booking', id: b.id })) }),
  trainers: (d) => card({ head: `Тренеры · ${hallName(d.clubId)}`,
    rows: d.ids.map(id => DATA.TRAINERS.find(x => x.id === id)).filter(Boolean).map(x => ({ lead: x.photo ? photo(x.photo, { cls: 'ac-ph' }) : html`<span class="ac-ph"></span>`, t: x.name, s: x.role, act: 'trainer', id: x.id })),
    btns: [{ label: d.total > d.ids.length ? `Все тренеры, ${d.total}` : 'Все тренеры', act: 'trainers' }] }),
  classes: (d) => {
    const mine = new Set(store.get().bookings.map(b => b.id));
    return card({ head: `Групповые · ${club(d.clubId).short}`,
      rows: d.items.map((c, i) => ({ lead: html`<span class="ac-time t-num">${c.time}</span>`, t: c.title, s: `${cap(dayLabel(c.date))} · ${c.trainer}`,
        end: mine.has(c.key) ? html`<button class="ac-mini is-on" data-act="unbook" data-i="${i}">${icon('check')}<span>Записаны</span></button>` : html`<button class="ac-mini" data-act="book" data-i="${i}">Записаться</button>` })),
      btns: [{ label: 'Всё расписание', act: 'schedule' }] });
  },
};
const dayLabel = d => { const n = daysBetween(today(), d); return n === 0 ? 'сегодня' : n === 1 ? 'завтра' : `${weekday(d)}, ${fmtDate(d)}`; };

/* ───────── история ───────── */
const history = () => store.get().flags.ask || [];
function save(fn) { store.set(s => { const a = s.flags.ask || []; fn(a); s.flags.ask = a.slice(-MAX); }); }
const findMsg = id => history().find(m => m.id === id);

/* ───────── лист ───────── */
let cur = null;

function msgEl(m, last) {
  if (m.me) return html`<div class="ask-msg ask-me" data-mid="${m.id}"><p>${m.text}</p></div>`;
  let c = '';
  try { c = m.k && CARDS[m.k] ? CARDS[m.k](m.d || {}, m.done) : ''; } catch (e) { console.warn(e); c = ''; }
  return html`<div class="ask-msg ask-club ${last ? '' : 'is-old'}" data-mid="${m.id}">
    <p class="ask-text">${m.text}</p>${c || ''}
    ${last && m.chips?.length ? html`<div class="ask-chips chips">${m.chips.map(q => html`<button class="chip" data-act="sug" data-q="${q}">${q}</button>`)}</div>` : ''}
  </div>`;
}
function emptyEl() {
  return html`<div class="ask-empty">
    <div class="ask-cap rise">Можно спросить так</div>
    <div class="ask-sugs">${starters().map(q => html`<button class="ask-sug rise" data-act="sug" data-q="${q}"><span>${q}</span>${icon('arrow')}</button>`)}</div>
  </div>`;
}
function paint() {
  const h = history(), log = cur.log;
  log.replaceChildren();
  if (!h.length) { log.appendChild(emptyEl()); rise(log, { step: 40, start: 60 }); }
  else h.forEach((m, i) => log.appendChild(msgEl(m, i === h.length - 1)));
  cur.clear.classList.toggle('hide', !h.length);
  odoIn(log);
}
function odoIn(root) { $$('[data-odo]', root).forEach(el => { if (!el.dataset.v) odometer(el, el.textContent.trim(), { from0: true, dur: 900 }); }); }
function scrollTo(anchor) {
  const b = cur.body;
  requestAnimationFrame(() => {
    const max = b.scrollHeight - b.clientHeight;
    let top = max;
    if (anchor) { const a = b.scrollTop + anchor.getBoundingClientRect().top - b.getBoundingClientRect().top - 12; top = Math.min(max, a); }
    b.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  });
}
function replaceMsg(id) {
  const el = $(`[data-mid="${id}"]`, cur.log), h = history(), i = h.findIndex(m => m.id === id);
  if (!el || i < 0) return;
  const n = msgEl(h[i], i === h.length - 1); const ac = $('.ac', n); if (ac) ac.classList.add('ask-swap');
  el.replaceWith(n); odoIn(n);
}
function setDone(id, done) { save(a => { const m = a.find(x => x.id === id); if (m) m.done = done; }); replaceMsg(id); }

function send(text) {
  text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 500);
  if (!text || !cur) return;
  const q = { id: uid('q'), me: true, text };
  if (!history().length) cur.log.replaceChildren();
  save(a => a.push(q));
  cur.clear.classList.remove('hide');
  $$('.ask-chips', cur.log).forEach(el => el.remove());
  const qe = msgEl(q, true); qe.classList.add('ask-in'); cur.log.appendChild(qe);
  scrollTo();
  const c = cur;
  c.chain = c.chain.then(() => reply(text, qe, c));
}
async function reply(text, qe, c) {
  const typing = html`<div class="ask-typing" aria-label="Печатает"><i></i><i></i><i></i></div>`;
  c.log.appendChild(typing); scrollTo();
  await wait(500 + Math.random() * 400);
  typing.remove();
  if (cur !== c) return;
  let a;
  try { a = answer(text); } catch (e) { console.warn(e); a = aUnknown(); }
  const m = { id: uid('a'), text: a.text, k: a.k || null, d: a.d || null, chips: a.chips || null };
  save(x => x.push(m));
  $$('.ask-club', c.log).forEach(el => { el.classList.add('is-old'); $('.ask-chips', el)?.remove(); });
  const el = msgEl(m, true); el.classList.add('ask-in'); c.log.appendChild(el); odoIn(el);
  haptic('light');
  scrollTo(qe);
}

function close(then) { const c = cur; if (!c) return; c.api.close(); if (then) setTimeout(then, 0); }
function midOf(el) { return el.closest('[data-mid]')?.dataset.mid; }

const ACTS = {
  sug: el => { haptic('select'); send(el.dataset.q); },
  buy: el => close(() => openBuy({ clubId: el.dataset.id }, el)),
  single: el => close(() => openBuy({ clubId: el.dataset.id, single: true }, el)),
  renew: el => close(() => openBuy({ renew: true }, el)),
  membership: el => close(() => nav.push('membership', {}, { from: el })),
  payments: el => close(() => nav.push('payments', {}, { from: el })),
  receipt: el => openReceipt(el.dataset.id),
  pass: el => close(() => openPass(el)),
  club: el => close(() => nav.push('club', { id: el.dataset.id }, { from: el })),
  trainer: el => close(() => nav.push('trainer', { id: el.dataset.id }, { from: el })),
  trainers: () => close(() => nav.tab('train')),
  schedule: () => close(() => nav.tab('train')),
  booking: el => close(() => nav.push('booking', { id: el.dataset.id }, { from: el })),
  guest: () => openGuest(),
  'freeze-more': () => openFreeze(),
  freeze: el => {
    const id = midOf(el), msg = findMsg(id), d = msg?.d, m = membership();
    if (!d || !m || m.frozen || m.freezeLeft < d.days || d.from < today() || m.end !== d.oldEnd) { setDone(id, { stale: true }); return; }
    haptic('success'); freeze({ from: d.from, days: d.days }); setDone(id, { ok: true });
  },
  'freeze-undo': el => {
    const id = midOf(el); if (!membership()?.frozen) { setDone(id, { stale: true }); return; }
    haptic('medium'); unfreeze(); setDone(id, { undone: true });
  },
  unfreeze: el => {
    const id = midOf(el), m = membership(); if (!m?.frozen) { replaceMsg(id); return; }
    const planned = m.freezePlanned; haptic('success'); const back = unfreeze(); setDone(id, { back, end: membership().end, planned });
  },
  book: el => {
    const id = midOf(el), c = findMsg(id)?.d?.items?.[+el.dataset.i]; if (!c) return;
    haptic('success'); book({ id: c.key, kind: 'class', date: c.date, time: c.time, title: c.title, trainer: c.trainer, clubId: c.clubId, hallId: c.hallId }); replaceMsg(id);
  },
  unbook: el => {
    const id = midOf(el), c = findMsg(id)?.d?.items?.[+el.dataset.i]; if (!c) return;
    haptic('select'); unbook(c.key); replaceMsg(id); toast(`Запись на ${c.time} отменили`);
  },
};

/** Открыть помощника. text — сразу задать этот вопрос. */
export function openAsk(text) {
  if (cur) { if (text) send(text); return; }
  const body = html`<div class="ask"><p class="ask-intro">Онлайн-помощник Atletica. Не только ответит, но и сделает: заморозит, запишет, покажет цены.</p><div class="ask-log"></div></div>`;
  const foot = html`<form class="ask-bar" autocomplete="off"><input class="input ask-input" type="text" enterkeyhint="send" maxlength="500" placeholder="Напишите вопрос" aria-label="Вопрос клубу"><button class="ask-send" type="submit" aria-label="Отправить" disabled>${icon('up')}</button></form>`;
  const c = { chain: Promise.resolve() };
  const api = openSheet({ title: 'Спросите клуб', body, foot, full: true, cls: 'ask-sheet', onClose: () => { if (cur === c) cur = null; vv?.removeEventListener('resize', fit); vv?.removeEventListener('scroll', fit); } });
  const clear = html`<button class="ask-clear hide" aria-label="Очистить разговор">${icon('trash')}</button>`;
  const x = $('.sheet-x', api.el); x?.parentNode.insertBefore(clear, x);
  Object.assign(c, { api, body: api.body, log: $('.ask-log', body), input: $('.ask-input', foot), clear });
  cur = c;
  bind(body, ACTS);
  const input = c.input, sendBtn = $('.ask-send', foot);
  input.addEventListener('input', () => { sendBtn.disabled = !input.value.trim(); });
  foot.addEventListener('submit', e => { e.preventDefault(); const v = input.value; if (!v.trim()) return; haptic('select'); input.value = ''; sendBtn.disabled = true; send(v); });
  clear.addEventListener('click', async () => {
    const ok = await confirmSheet({ title: 'Очистить разговор?', text: 'Вопросы и ответы удалятся с этого телефона.', ok: 'Очистить', danger: true });
    if (!ok || cur !== c) return;
    save(a => { a.length = 0; }); c.chain = Promise.resolve(); paint(); c.body.scrollTop = 0;
  });
  // клавиатура: лист ужимается до видимой области, поле ввода остаётся над ней
  const vv = window.visualViewport;
  function fit() { if (!vv) return; const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop); api.el.style.height = kb > 40 ? `${vv.height}px` : ''; api.el.style.marginBottom = kb > 40 ? `${kb}px` : ''; if (kb > 40) scrollTo(); }
  vv?.addEventListener('resize', fit); vv?.addEventListener('scroll', fit);
  paint();
  if (history().length) requestAnimationFrame(() => { c.body.scrollTop = c.body.scrollHeight; });
  if (text) setTimeout(() => send(text), 380);
}
