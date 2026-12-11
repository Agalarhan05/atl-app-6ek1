// Пропуск: жёлтый экран с кодом. Работает без сети: код считается на телефоне и меняется каждые 30 секунд.
import { html, raw, icon, $, openSheet, haptic, odometer, fmtDate, hm, nPlural, toast, wait, iso, relDay } from '../ui.js';
import { membership, me, passCode, passPayload, checkIn, rhythm, unfreeze, hallStatus, sideWord, side, store, myClub } from '../model.js';
import { openBuy } from './buy.js';

/** QR как SVG: тёмные модули на жёлтом поле */
export function qrSvg(text, { cls = '' } = {}) {
  const q = window.qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return raw(`<svg class="${cls}" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg>`);
}
const spaced = code => `${code.slice(0, 3)} ${code.slice(3)}`;

export function openPass(fromEl) {
  const m = membership(), single = store.get().flags.single, hasSingle = single && single.date === new Date().toISOString().slice(0, 10);
  if (!m && !hasSingle) return noPass(fromEl);
  if (m && m.state === 'expired') return noPass(fromEl, true);
  if (m && m.state === 'frozen') return frozenPass();
  const c = m ? m.club : myClub(), st = hallStatus(c.id);
  const body = html`<div class="pass">
    <div class="pass-head"><div class="pass-club">${c.short}</div></div>
    <button class="pass-qr" data-scan aria-label="Код пропуска"><span class="pass-qr-in"></span></button>
    <div class="pass-code"><span class="pass-code-l">Код для стойки</span><b class="t-num" data-code></b></div>
    <div class="pass-timer"><i></i></div>
    <div class="pass-notes">
      <div><span class="pass-who">${me()?.name ? me().name + ' · ' : ''}${m ? 'абонемент' : 'разовое посещение'}</span><b>${m ? `до ${fmtDate(m.end, { year: true })}` : 'сегодня'}</b></div>
      <div class="pass-off">${icon('offline')}<span>Работает без сети. Код меняется каждые 30 секунд</span></div>
    </div>
    ${st.shared && !st.mineToday ? html`<div class="pass-warn">Сегодня в клубе ${sideWord(side() === 'men' ? 'women' : 'men', 'day').toLowerCase()}. Ваш следующий день — ${st.openAt ? fmtDate(st.openAt) : ''}</div>` : ''}
    <div class="pass-demo">Демо: нажмите на код, чтобы сыграть проход через турникет</div>
  </div>`;
  const ok = html`<div class="pass-ok" hidden><div class="pass-ok-in">${icon('check')}<h2>Проход открыт</h2><p data-ok></p></div></div>`;
  let timer, lock;
  const qrBox = $('.pass-qr-in', body), codeEl = $('[data-code]', body), bar = $('.pass-timer i', body);
  const draw = first => {
    const now = Date.now(), code = passCode(now);
    qrBox.replaceChildren(html`<div class="pass-qr-svg">${qrSvg(passPayload(now))}</div>`);
    odometer(codeEl, spaced(code), { from0: first, dur: 600 });
    const left = 30000 - (now % 30000);
    bar.style.transition = 'none'; bar.style.transform = `scaleX(${left / 30000})`;
    requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transition = `transform ${left}ms linear`; bar.style.transform = 'scaleX(0)'; }));
    timer = setTimeout(() => draw(false), left + 30);
  };
  const s = openSheet({ full: true, cls: 'pass-sheet', title: 'Пропуск', body, onClose: () => { clearTimeout(timer); lock?.release?.().catch(() => {}); } });
  s.el.appendChild(ok);
  draw(true);
  navigator.wakeLock?.request?.('screen').then(l => { lock = l; }).catch(() => {});
  $('[data-scan]', body).addEventListener('click', async () => {
    if (!ok.hidden) return;
    haptic('success');
    const now = hallStatus(c.id);
    if (now.open) {
      checkIn(c.id);
      const r = rhythm();
      $('[data-ok]', ok).textContent = `${hm(new Date())}, ${c.short}. ${r.count >= r.goal ? 'Норма недели выполнена' : `Тренировка ${r.count} из ${r.goal} на этой неделе`}`;
    } else {   // клуб закрыт или сегодня день другой стороны: проход показываем, но посещение не записываем
      $('[data-ok]', ok).textContent = `Так выглядит проход. Сейчас ${now.shared && !now.mineToday ? 'в клубе день другой стороны' : 'клуб закрыт'}${now.openAt ? ', ваш зал откроется ' + (iso(now.openAt) === iso(new Date()) ? 'в ' : relDay(now.openAt) + ' в ') + hm(now.openAt) : ''}. Посещение не записано`;
    }
    ok.hidden = false; requestAnimationFrame(() => ok.classList.add('is-on'));
    await wait(2200); s.close();
  });
  return s;
}

function noPass(fromEl, expired = false) {
  const body = html`<div class="pass-none"><p>${expired ? 'Срок абонемента закончился. Продлите его, и пропуск заработает сразу.' : 'Пропуск появится сразу после оплаты абонемента или разового посещения. Менеджер не нужен.'}</p></div>`;
  const foot = html`<button class="btn y">${expired ? 'Продлить абонемент' : 'Выбрать абонемент'}</button>`;
  const s = openSheet({ title: expired ? 'Абонемент закончился' : 'Пропуска пока нет', body, foot });
  foot.addEventListener('click', () => { haptic('medium'); s.close(); setTimeout(() => openBuy({ renew: expired }), 240); });
  return s;
}
function frozenPass() {
  const m = membership();
  const body = html`<div class="pass-none"><p>Заморозка идёт до ${fmtDate(m.frozen.to)}. Если планы изменились, разморозьте абонемент сейчас: неиспользованные дни вернутся в запас, пропуск заработает сразу.</p></div>`;
  const foot = html`<button class="btn y">Разморозить и открыть пропуск</button>`;
  const s = openSheet({ title: 'Абонемент заморожен', body, foot });
  foot.addEventListener('click', () => { haptic('medium'); const back = unfreeze(); s.close(); toast(back > 0 ? `Вернули ${nPlural(back, ['день', 'дня', 'дней'])} заморозки` : 'Абонемент разморожен'); setTimeout(() => openPass(), 420); });
  return s;
}
