// Ekran „Tydzień”: 7 dni z blokami, bilans, „Zaplanuj resztę tygodnia” ze szkicem.
import { h } from '../dom.js';
import { get, update } from '../store.js';
import { view, today, openSheet, confirmSheet, toast } from '../ui.js';
import { openBlockSheet } from '../blocks.js';
import { balanceCard } from '../widgets.js';
import { addDays, dayName, fmtDur, fmtShort, fmtWeekRange, nowWarsaw, weekDates, weekStart, weekdayIndex } from '../dates.js';
import {
  blockInfo, blocksOn, lessonQueues, normalizeBlock, reassignLessons, timeRange, uid, weekSummary,
} from '../model.js';
import { isActiveBlock, overlaps, planWeek } from '../scheduler.js';
import { setDate } from './day.js';
import { backupBanner } from './banner.js';

function planRest(ws) {
  const st = get();
  const now = nowWarsaw();
  if (addDays(ws, 6) < now.date) { toast('Ten tydzień już minął – nie ma czego planować.'); return; }
  const res = planWeek({
    weekStart: ws, now, availability: st.settings.availability, goals: st.goals,
    blocks: st.blocks, lessonQueues: lessonQueues(st), breakMin: st.settings.breakMin,
  });
  if (!res.blocks.length && !res.missing.length) {
    update((s) => { s.draft = null; });
    toast('Nic do zaplanowania – cele są już pokryte.');
    return;
  }
  update((s) => {
    s.draft = {
      weekStart: ws, createdAt: new Date().toISOString(),
      blocks: res.blocks.map((b) => normalizeBlock({ id: uid(), status: 'planned', source: 'auto', ...b })),
      missing: res.missing,
    };
  });
}

function acceptDraft() {
  let added = 0, skipped = 0;
  update((s) => {
    const d = s.draft;
    if (!d) return;
    const fresh = [];
    for (const b of d.blocks) {
      if (s.blocks.some((x) => isActiveBlock(x) && overlaps(x, b))) { skipped += 1; continue; }
      const nb = { ...b, id: uid(), source: 'auto' };
      s.blocks.push(nb);
      fresh.push(nb);
    }
    reassignLessons(s, fresh);
    added = fresh.length;
    s.draft = null;
  });
  toast(skipped ? `Dodano ${added} bloków, pominięto ${skipped} nakładających się na Twoje.` : `Dodano ${added} bloków do planu.`);
}

function openDraftBlockSheet(draftId) {
  return openSheet({
    title: 'Blok ze szkicu',
    live: true,
    build(ctx) {
      const st = get();
      const b = st.draft && st.draft.blocks.find((x) => x.id === draftId);
      if (!b) { setTimeout(() => ctx.close(), 0); return h('div'); }
      const info = blockInfo(st, b);
      return h('div', { class: 'stack' },
        h('div', { class: 'card', style: { borderLeft: `6px solid ${info.color}` } },
          h('div', { class: 'row' }, h('span', { style: { fontSize: '28px' } }, info.icon),
            h('div', {}, h('h2', { style: { margin: 0 } }, info.name),
              h('div', { class: 'muted' }, `${dayName(b.date)} ${fmtShort(b.date)} · ${timeRange(b)} (${fmtDur(b.dur)})`)))),
        h('p', { class: 'muted' }, 'To propozycja – dopiero po zaakceptowaniu szkicu stanie się blokiem w planie.'),
        h('button', { class: 'btn danger block', type: 'button', onclick: () => {
          update((s) => { s.draft.blocks = s.draft.blocks.filter((x) => x.id !== draftId); });
          ctx.close();
        } }, 'Usuń ze szkicu'));
    },
  });
}

export function weekScreen(rerender) {
  const st = get();
  const td = today();
  const curWs = weekStart(td);
  const ws = view.week || curWs;
  const dates = weekDates(ws);
  const sum = weekSummary(st, ws, td);
  const draft = st.draft && st.draft.weekStart === ws ? st.draft : null;
  const goName = (id) => (st.goals.find((g) => g.id === id) || { name: 'Cel' }).name;
  const go = (delta) => { const n = addDays(ws, delta * 7); view.week = n === curWs ? null : n; rerender(); };

  const head = h('div', { class: 'head' },
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Poprzedni tydzień', onclick: () => go(-1) }, '‹'),
    h('h1', { class: 'center' }, fmtWeekRange(ws), h('div', { class: 'sub' }, ws === curWs ? 'Bieżący tydzień' : 'Inny tydzień')),
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Następny tydzień', onclick: () => go(1) }, '›'));

  const planBtn = h('button', { class: 'btn primary block', type: 'button', onclick: () => planRest(ws) },
    draft ? 'Zaplanuj ponownie' : 'Zaplanuj resztę tygodnia');

  let draftPanel = null;
  if (draft) {
    const total = draft.blocks.reduce((s, b) => s + b.dur, 0);
    draftPanel = h('div', { class: 'card stack', style: { borderColor: 'var(--accent)' } },
      h('h2', {}, 'Szkic planu'),
      h('p', {}, draft.blocks.length
        ? `${draft.blocks.length} bloków, razem ${fmtDur(total)}. Twoje ręczne bloki zostają bez zmian. Przejrzyj dni poniżej (szkic jest rysowany przerywaną linią).`
        : 'Nie udało się dodać żadnych bloków.'),
      draft.missing.length ? h('div', { class: 'notice warn' },
        h('strong', {}, 'Nie zmieściło się: '),
        draft.missing.map((m) => `${goName(m.goalId)} – ${fmtDur(m.minutes)}`).join(', '), '.') : h('div', { class: 'muted small-text' }, 'Wszystko, co brakowało, się zmieściło.'),
      h('div', { class: 'btn-grid' },
        h('button', { class: 'btn primary', type: 'button', disabled: draft.blocks.length === 0, onclick: acceptDraft }, 'Zaakceptuj'),
        h('button', { class: 'btn', type: 'button', onclick: () => confirmSheet({
          title: 'Odrzucić szkic?', text: 'Propozycja zniknie. Twoje bloki zostaną bez zmian.', confirmLabel: 'Odrzuć', danger: true,
          onConfirm: () => update((s) => { s.draft = null; }),
        }) }, 'Odrzuć')));
  }

  const days = dates.map((d) => {
    const real = blocksOn(st, d).map((b) => ({ b, draft: false }));
    const prop = (draft ? draft.blocks.filter((b) => b.date === d) : []).map((b) => ({ b, draft: true }));
    const items = [...real, ...prop].sort((x, y) => x.b.start.localeCompare(y.b.start));
    const wins = st.settings.availability[weekdayIndex(d)];
    return h('div', { class: `day-card${d === td ? ' today' : ''}` },
      h('button', { class: 'day-head', type: 'button', onclick: () => { setDate(d); location.hash = '#/dzien'; } },
        h('span', {}, `${dayName(d).replace(/^./, (c) => c.toUpperCase())} ${fmtShort(d)}`, d === td ? h('span', { class: 'badge accent', style: { marginLeft: '8px' } }, 'dziś') : null),
        h('span', { class: 'a' }, wins.length ? wins.map((w) => `${w.start}–${w.end}`).join(', ') : 'wolne')),
      items.length
        ? h('div', { class: 'day-items' }, items.map(({ b, draft: isDraft }) => {
          const info = blockInfo(st, b);
          return h('button', {
            type: 'button', class: `item ${isDraft ? 'draft' : b.status}`, style: { '--c': info.color },
            onclick: () => (isDraft ? openDraftBlockSheet(b.id) : openBlockSheet(b.id)),
          },
          h('span', { class: 'ic' }, info.icon),
          h('span', { class: 'grow' }, h('div', { class: 'tt' }, info.name, isDraft ? h('span', { class: 'badge', style: { marginLeft: '6px' } }, 'szkic') : null),
            h('div', { class: 'mm' }, `${timeRange(b)} · ${fmtDur(b.dur)}${b.note ? ` · ${b.note}` : ''}`)));
        }))
        : h('div', { class: 'day-empty' }, 'Brak bloków'));
  });

  return h('div', { class: 'stack' },
    backupBanner(),
    head,
    balanceCard(sum),
    planBtn,
    draftPanel,
    days);
}
