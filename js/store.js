// Magazyn danych: stan aplikacji w localStorage, subskrypcje, trwałość.
import { defaultState, normalizeState, exportState, importState } from './model.js';

export const STORAGE_KEY = 'plan2:state:v1';
const BACKUP_KEY = 'plan2:before-import';
const CORRUPT_KEY = 'plan2:corrupt';

let state = null;
const subs = new Set();
export let storageProblem = null;

export function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try { state = normalizeState(JSON.parse(raw)); }
      catch {
        try { localStorage.setItem(CORRUPT_KEY, raw); } catch { /* brak miejsca */ }
        state = defaultState();
        storageProblem = 'Zapisane dane były uszkodzone – rozpoczęto od nowa (kopia uszkodzonych danych została zachowana).';
      }
    } else state = defaultState();
  } catch {
    state = defaultState();
    storageProblem = 'Przeglądarka nie pozwala zapisywać danych (tryb prywatny?). Zmiany znikną po zamknięciu karty.';
  }
  return state;
}

export const get = () => state;

function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); return true; }
  catch { storageProblem = 'Nie udało się zapisać danych – brak miejsca lub zablokowany zapis.'; return false; }
}

function notify() { for (const fn of [...subs]) fn(state); }

/** Zmienia stan przez callback, zapisuje i odświeża widoki. */
export function update(fn) {
  fn(state);
  persist();
  notify();
}

export function subscribe(fn) {
  subs.add(fn);
  return () => subs.delete(fn);
}

export function replace(next) {
  state = next;
  persist();
  notify();
}

export function saveBeforeImport() {
  try { localStorage.setItem(BACKUP_KEY, JSON.stringify(state)); } catch { /* ignoruj */ }
}

export function reloadFromStorage() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return;
  try { state = normalizeState(JSON.parse(raw)); notify(); } catch { /* ignoruj */ }
}

export function makeBackupText() {
  return exportState(state);
}

export function parseBackupText(text) {
  return importState(text);
}

export async function requestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist) {
      const already = navigator.storage.persisted ? await navigator.storage.persisted() : false;
      return already || (await navigator.storage.persist());
    }
  } catch { /* ignoruj */ }
  return null;
}

export async function isPersisted() {
  try { return navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null; }
  catch { return null; }
}

window.addEventListener('storage', (e) => { if (e.key === STORAGE_KEY) reloadFromStorage(); });
