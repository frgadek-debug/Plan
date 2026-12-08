// Ekran „Dzień”: zakładki Dziś/Jutro/Pojutrze, wybór daty, oś czasu z dostępnymi godzinami.
import { h } from '../dom.js';
import { get } from '../store.js';
import { view, today, selectedDate, toast } from '../ui.js';
import { openBlockForm, openBlockSheet } from '../blocks.js';
import { addDays, fmtDur, fmtLong, fromMin, isDateStr, nowWarsaw, toMin, weekdayIndex } from '../dates.js';
import { blockEndMin, blockInfo, blocksOn, timeRange } from '../model.js';
import { isActiveBlock } from '../scheduler.js';
import { backupBanner } from './banner.js';

const PX = 1.6; // pikseli na minutę

function layoutColumns(blocks) {
  // przydziela kolumny nakładającym się blokom
  const items = blocks.map((b) => ({ b, s: toMin(b.start), e: blockEndMin(b), col: 0, cols: 1 }));
  let cluster = [];
  let clusterEnd = -1;
  const flush = () => {
    if (!cluster.length) return;
    const colEnds = [];
    for (const it of cluster) {
      let c = colEnds.findIndex((end) => end <= it.s);
      if (c === -1) { c = colEnds.length; colEnds.push(0); }
      colEnds[c] = it.e;
      it.col = c;
    }
    for (const it of cluster) it.cols = colEnds.length;
    cluster = [];
  };
  for (const it of items) {
    if (it.s >= clusterEnd) { flush(); clusterEnd = it.e; } else clusterEnd = Math.max(clusterEnd, it.e);
    cluster.push(it);
  }
  flush();
  return items;
}

export function setDate(date) {
  view.date = date === today() ? null : date;
}

export function dayScreen(rerender) {
  const st = get();
  const td = today();
  const date = selectedDate();
  const now = nowWarsaw();
  const wins = st.settings.availability[weekdayIndex(date)];
  const blocks = blocksOn(st, date);
  const drafts = st.draft ? st.draft.blocks.filter((b) => b.date === date) : [];

  const tabs = [['Dziś', td], ['Jutro', addDays(td, 1)], ['Pojutrze', addDays(td, 2)]];
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Dzień' },
    tabs.map(([label, d]) => h('button', {
      type: 'button', 'aria-pressed': String(d === date),
      onclick: () => { setDate(d); rerender(); },
    }, label)));

  const datePick = h('label', { class: 'btn date-pick' }, '📅 Inna data',
    h('input', {
      type: 'date', value: date, 'aria-label': 'Wybierz datę',
      onchange: (e) => { if (isDateStr(e.target.value)) { setDate(e.target.value); rerender(); } },
    }));

  const planned = blocks.filter((b) => b.status !== 'skipped').reduce((s, b) => s + b.dur, 0);
  const availText = wins.length ? wins.map((w) => `${w.start}–${w.end}`).join(', ') : 'brak dostępności';
  const overdue = blocks.filter((b) => b.status === 'planned' && (date < now.date || (date === now.date && blockEndMin(b) <= now.minutes)));

  const header = h('div', { class: 'head' },
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Poprzedni dzień', onclick: () => { setDate(addDays(date, -1)); rerender(); } }, '‹'),
    h('h1', { class: 'center' }, fmtLong(date).replace(/^./, (c) => c.toUpperCase()),
      h('div', { class: 'sub' }, `Dostępne: ${availText}${planned ? ` · zaplanowane ${fmtDur(planned)}` : ''}`)),
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Następny dzień', onclick: () => { setDate(addDays(date, 1)); rerender(); } }, '›'));

  return h('div', { class: 'stack' },
    backupBanner(),
    seg,
    h('div', { class: 'row between' }, datePick, date !== td ? h('button', { class: 'btn ghost', type: 'button', onclick: () => { setDate(td); rerender(); } }, 'Wróć do dziś') : null),
    header,
    overdue.length ? h('div', { class: 'notice warn' }, `Nierozliczone bloki: ${overdue.length}. Dotknij bloku i oznacz go jako zrobiony albo pominięty.`) : null,
    drafts.length ? h('div', { class: 'notice' }, `W szkicu planu tygodnia jest tu ${drafts.length} ${drafts.length === 1 ? 'blok' : 'bloków'} (przerywana ramka). Zaakceptuj lub odrzuć szkic w widoku Tydzień.`) : null,
    timeline({ st, date, wins, blocks, drafts, now }),
    h('button', { class: 'btn primary fab', type: 'button', onclick: () => openBlockForm({ date }) }, '+ Dodaj blok'));
}

function timeline({ st, date, wins, blocks, drafts, now }) {
  const marks = [];
  for (const w of wins) marks.push(toMin(w.start), toMin(w.end));
  for (const b of [...blocks, ...drafts]) marks.push(toMin(b.start), blockEndMin(b));
  if (marks.length === 0) {
    return h('div', { class: 'card empty' },
      h('p', {}, 'Ten dzień nie ma godzin dostępności i żadnych bloków.'),
      h('p', { class: 'small-text mt' }, 'Dostępność zmienisz w Ustawieniach. Blok możesz dodać mimo to.'));
  }
  const startH = Math.floor(Math.min(...marks) / 60);
  const endH = Math.min(24, Math.ceil(Math.max(...marks) / 60));
  const t0 = startH * 60;
  const height = (endH - startH) * 60 * PX;

  const el = h('div', { class: 'timeline', style: { height: `${height}px` } });
  for (let hr = startH; hr <= endH; hr++) {
    el.append(h('div', { class: 'tl-hour', style: { top: `${(hr - startH) * 60 * PX}px` } }, h('span', {}, `${String(hr).padStart(2, '0')}:00`)));
  }
  for (const w of wins) {
    const s = toMin(w.start), e = toMin(w.end);
    el.append(h('div', { class: 'tl-avail', style: { top: `${(s - t0) * PX}px`, height: `${(e - s) * PX}px` }, title: `Dostępne ${w.start}–${w.end}` }));
  }
  if (blocks.length === 0 && drafts.length === 0) {
    el.append(h('div', { class: 'empty', style: { position: 'absolute', left: 0, right: 0, top: `${Math.max(0, (toMin(wins[0] ? wins[0].start : '08:00') - t0) * PX) + 10}px`, zIndex: 3 } }, 'Brak bloków. Dodaj pierwszy przyciskiem poniżej.'));
  }
  const all = [...blocks.map((b) => ({ b, draft: false })), ...drafts.map((b) => ({ b, draft: true }))]
    .sort((x, y) => toMin(x.b.start) - toMin(y.b.start));
  const draftIds = new Set(drafts.map((b) => b.id));
  for (const it of layoutColumns(all.map((x) => x.b))) {
    const { b } = it;
    const isDraft = draftIds.has(b.id);
    const info = blockInfo(st, b);
    const top = (it.s - t0) * PX;
    const hgt = b.dur * PX - 3;
    const widthPct = 100 / it.cols;
    const isOver = b.status === 'planned' && (date < now.date || (date === now.date && it.e <= now.minutes));
    const tall = b.dur >= 60;
    const lessonShort = b.lessonRef ? lessonLabelShort(st, b) : '';
    el.append(h('button', {
      type: 'button',
      class: `blk ${isDraft ? 'draft' : b.status}${isOver && !isDraft ? ' overdue' : ''}`,
      style: { '--c': info.color, top: `${top}px`, height: `${hgt}px`, left: `calc(${it.col * widthPct}% + 2px)`, width: `calc(${widthPct}% - 4px)` },
      'aria-label': `${info.name}, ${timeRange(b)}, ${b.status === 'done' ? 'zrobiony' : b.status === 'skipped' ? 'pominięty' : 'zaplanowany'}`,
      onclick: () => (isDraft ? toast('To propozycja ze szkicu. Zaakceptuj lub odrzuć ją w widoku Tydzień.') : openBlockSheet(b.id)),
    },
    h('div', { class: 't' }, `${info.icon} ${info.name}${isDraft ? ' (szkic)' : ''}`),
    h('div', { class: 'm' }, `${timeRange(b)} · ${fmtDur(b.status === 'done' ? (b.actualMin ?? b.dur) : b.dur)}`),
    tall && (b.note || lessonShort) ? h('div', { class: 'n' }, b.note || lessonShort) : null));
  }
  if (date === now.date && now.minutes >= t0 && now.minutes <= endH * 60) {
    el.append(h('div', { class: 'tl-now', style: { top: `${(now.minutes - t0) * PX}px` }, 'aria-label': `Teraz ${fromMin(now.minutes)}` }));
  }
  return el;
}

function lessonLabelShort(st, b) {
  const l = b.lessonRef;
  if (!l) return '';
  return l.path === 'python' ? `Lekcja ${l.id}` : '📖 lekcja';
}
