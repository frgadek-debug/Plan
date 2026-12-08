// Start aplikacji: routing (hash), dolna nawigacja, odświeżanie, service worker.
import { h, icon } from './dom.js';
import * as store from './store.js';
import { nowWarsaw } from './dates.js';
import { dayScreen } from './screens/day.js';
import { weekScreen } from './screens/week.js';
import { goalsScreen } from './screens/goals.js';
import { pathsScreen } from './screens/paths.js';
import { settingsScreen, installState } from './screens/settings.js';

const ROUTES = [
  { id: 'dzien', label: 'Dzień', icon: 'day', screen: dayScreen },
  { id: 'tydzien', label: 'Tydzień', icon: 'week', screen: weekScreen },
  { id: 'cele', label: 'Cele', icon: 'goals', screen: goalsScreen },
  { id: 'sciezki', label: 'Ścieżki', icon: 'paths', screen: pathsScreen },
  { id: 'ustawienia', label: 'Ustawienia', icon: 'settings', screen: settingsScreen },
];

const screenEl = document.getElementById('screen');
const tabsEl = document.getElementById('tabs');
let lastRoute = null;

function currentRoute() {
  const m = /^#\/([a-z]+)/.exec(location.hash);
  return ROUTES.find((r) => r.id === (m && m[1])) || ROUTES[0];
}

function renderTabs(active) {
  tabsEl.replaceChildren(...ROUTES.map((r) => h('a', {
    href: `#/${r.id}`, 'aria-current': r.id === active.id ? 'page' : null,
  }, icon(r.icon), r.label)));
}

export function render() {
  const route = currentRoute();
  const y = window.scrollY;
  let node;
  try {
    node = route.screen(render);
  } catch (e) {
    console.error(e);
    node = h('div', { class: 'notice danger' }, `Wystąpił błąd widoku: ${e.message}`);
  }
  screenEl.replaceChildren(node);
  renderTabs(route);
  document.title = `Plan – ${route.label}`;
  window.scrollTo(0, lastRoute === route.id ? y : 0);
  lastRoute = route.id;
}

// ---------- uruchomienie ----------

store.load();
store.requestPersistence();
store.subscribe(() => render());
window.addEventListener('hashchange', () => { render(); screenEl.focus({ preventScroll: true }); });
render();

// odświeżanie osi czasu (linia „teraz”) i zmiana dnia o północy
let lastKey = (() => { const n = nowWarsaw(); return `${n.date} ${n.minutes}`; })();
setInterval(() => {
  const n = nowWarsaw();
  const key = `${n.date} ${n.minutes}`;
  if (key === lastKey) return;
  lastKey = key;
  const a = document.activeElement;
  const typing = a && screenEl.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
  if (currentRoute().id === 'dzien' && !typing) render();
}, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

// ---------- instalacja ----------

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installState.prompt = e;
  if (currentRoute().id === 'ustawienia') render();
});
window.addEventListener('appinstalled', () => { installState.prompt = null; if (currentRoute().id === 'ustawienia') render(); });

// ---------- service worker i pasek „nowa wersja” ----------

function showUpdateBar() {
  document.getElementById('update-bar').hidden = false;
}
document.getElementById('update-btn').addEventListener('click', () => location.reload());

// sprzątanie po starej aplikacji „Plan obowiązków” (jej cache zostaje, jeśli stary service worker odtworzy go po aktywacji nowego)
if ('caches' in window) caches.delete('plan-v7').catch(() => {});

if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) showUpdateBar(); });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    const check = () => reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    setInterval(check, 60 * 60 * 1000);
    if (reg.waiting && navigator.serviceWorker.controller) showUpdateBar();
  }).catch((e) => console.warn('Service worker nie wystartował:', e));
}
