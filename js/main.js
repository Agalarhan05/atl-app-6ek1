// Atletica — запуск приложения
import { nav, env, $, haptic } from './ui.js';
import { store, me, side, demo, signIn, DEMO_USER } from './model.js';
import './screens/home.js';
import { openPass } from './screens/pass.js';
import './screens/buy.js';
import './screens/classes.js';
import './screens/trainers.js';
import './screens/clubs.js';
import './screens/me.js';
import './screens/member.js';
import './screens/stats.js';
import './screens/ask.js';
import { startFlow, installGate } from './screens/start.js';

const q = env.params;
// рамка телефона на витрине: ?sat=54&sab=34 задаёт безопасные зоны, которых в iframe нет
if (q.has('sat')) document.documentElement.style.setProperty('--sat', q.get('sat') + 'px');
if (q.has('sab')) document.documentElement.style.setProperty('--sab', q.get('sab') + 'px');
// быстрые состояния для показа и снимков: ?demo=guest|fresh|regular|ending|frozen, ?side=women
if (q.has('demo')) { if (!me()) { const sd = q.get('side') === 'women' ? 'women' : 'men'; signIn({ ...DEMO_USER, side: sd, ...(sd === 'women' ? { name: 'Амина', phone: '+7 928 555-01-67' } : {}) }); } demo(q.get('demo')); }

const applySide = () => document.body.classList.toggle('t-women', side() === 'women');

function boot() {
  if (installGate()) return;                       // в браузере телефона — экран «как установить»
  applySide();
  nav.init({
    tabs: [
      { name: 'home', label: 'Сегодня', icon: 'today' },
      { name: 'train', label: 'Тренировки', icon: 'dumbbell' },
      { name: 'clubs', label: 'Клубы', icon: 'pin' },
      { name: 'me', label: 'Профиль', icon: 'user' },
    ],
    key: { icon: 'qr', label: 'Пропуск', onTap: el => { haptic('medium'); openPass(el); } },
  });
  nav.tab(q.get('tab') || 'home', { instant: true });
  store.on(() => { applySide(); nav.refresh(); });
  if (!me()) startFlow();
  window.Capacitor?.Plugins?.SplashScreen?.hide?.();
  document.documentElement.classList.add('is-ready');
}
boot();
window.__atl = { nav, store, demo };              // для проверки в консоли и сценариев снимков
