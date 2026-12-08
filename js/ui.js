// Wspólne elementy interfejsu: arkusze (okna od dołu), potwierdzenia, komunikaty, stan widoków.
import { h } from './dom.js';
import { subscribe } from './store.js';
import { nowWarsaw } from './dates.js';

/** Stan widoków trzymany w pamięci (nie w danych). null = „dziś”/„bieżący tydzień”. */
export const view = {
  date: null,
  week: null,
  pathTab: 'python',
  openStage: null,
  editingList: false,
  bannerDismissed: false,
};

export const today = () => nowWarsaw().date;
export const selectedDate = () => view.date || today();

const sheetStack = [];

/**
 * Otwiera arkusz. `build(ctx)` zwraca zawartość; przy `live: true` jest wołane ponownie
 * po każdej zmianie danych (dla podglądów). Formularze używają `live: false`.
 */
export function openSheet({ title, build, live = false, onClose }) {
  const root = document.getElementById('sheets');
  const opener = document.activeElement;
  const backdrop = h('div', { class: 'sheet-backdrop' });
  const body = h('div', { class: 'sheet-body' });
  let closed = false;

  const ctx = {
    close() {
      if (closed) return;
      closed = true;
      if (unsub) unsub();
      backdrop.remove();
      const i = sheetStack.indexOf(entry);
      if (i >= 0) sheetStack.splice(i, 1);
      if (onClose) onClose();
      if (opener && opener.isConnected && typeof opener.focus === 'function') { try { opener.focus({ preventScroll: true }); } catch { /* ignoruj */ } }
    },
    render() {
      const top = body.scrollTop;
      const content = build(ctx);
      body.replaceChildren(...(Array.isArray(content) ? content : [content]));
      body.scrollTop = top;
    },
  };

  const panel = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1' },
    h('div', { class: 'sheet-head' },
      h('h2', {}, title),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Zamknij', onclick: () => ctx.close() }, '×')),
    body);
  backdrop.append(panel);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) ctx.close(); });

  const entry = { ctx };
  sheetStack.push(entry);
  const unsub = live ? subscribe(() => { if (!closed) ctx.render(); }) : null;
  ctx.render();
  root.append(backdrop);
  panel.focus({ preventScroll: true });
  return ctx;
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && sheetStack.length) sheetStack[sheetStack.length - 1].ctx.close();
});

/** Okno potwierdzenia. */
export function confirmSheet({ title, text, confirmLabel = 'Tak', cancelLabel = 'Anuluj', danger = false, onConfirm, onCancel }) {
  return openSheet({
    title,
    build: (ctx) => h('div', { class: 'stack' },
      typeof text === 'string' ? h('p', {}, text) : text,
      h('div', { class: 'btn-grid' },
        h('button', { class: 'btn', type: 'button', onclick: () => { ctx.close(); if (onCancel) onCancel(); } }, cancelLabel),
        h('button', { class: `btn ${danger ? 'danger solid' : 'primary'}`, type: 'button', onclick: () => { ctx.close(); onConfirm(); } }, confirmLabel))),
  });
}

export function toast(text, ms = 2800) {
  const root = document.getElementById('toasts');
  while (root.children.length >= 2) root.firstChild.remove();
  const el = h('div', { class: 'toast', role: 'status' }, text);
  root.append(el);
  setTimeout(() => el.remove(), ms);
}

/** Jedno pole z etykietą. */
export function field(label, control, hint) {
  const id = `f${Math.random().toString(36).slice(2, 8)}`;
  if (control.setAttribute && !control.id) control.id = id;
  return h('div', { class: 'field' }, h('label', { for: control.id || id }, label), control, hint ? h('div', { class: 'hint' }, hint) : null);
}

/** Wiersz przycisków-chipów (jednokrotny wybór). */
export function chipRow(options, selected, onPick, { color } = {}) {
  return h('div', { class: 'chips', role: 'group' }, options.map((o) => h('button', {
    class: 'chip', type: 'button', 'aria-pressed': String(o.value === selected),
    style: { '--c': o.color || color || 'var(--accent)' },
    onclick: () => onPick(o.value),
  }, o.icon ? h('span', {}, o.icon) : null, o.label)));
}

const pad2 = (n) => String(n).padStart(2, '0');

/** Wybór godziny w formacie 24 h (dwa selecty) – niezależny od ustawień systemu telefonu. */
export function timeSelect(value, onChange, label) {
  const [hh, mm] = String(value).split(':').map(Number);
  const mins = [...new Set([...Array.from({ length: 12 }, (_, i) => i * 5), mm])].sort((a, b) => a - b);
  const hs = h('select', { 'aria-label': `${label}: godzina` },
    Array.from({ length: 24 }, (_, i) => h('option', { value: String(i), selected: i === hh }, pad2(i))));
  const ms = h('select', { 'aria-label': `${label}: minuty` },
    mins.map((m) => h('option', { value: String(m), selected: m === mm }, pad2(m))));
  const fire = () => onChange(`${pad2(hs.value)}:${pad2(ms.value)}`);
  hs.addEventListener('change', fire);
  ms.addEventListener('change', fire);
  return h('div', { class: 'time-sel', role: 'group', 'aria-label': label }, hs, h('span', { 'aria-hidden': 'true' }, ':'), ms);
}
