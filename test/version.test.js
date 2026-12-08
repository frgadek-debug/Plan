import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { swIsCurrent, compute } from '../tools/bump-version.mjs';

test('wersja cache w sw.js odpowiada plikom aplikacji (uruchom: node tools/bump-version.mjs)', () => {
  assert.ok(swIsCurrent(), 'sw.js ma nieaktualną wersję lub listę plików');
  const { short } = compute();
  assert.match(readFileSync(new URL('../js/version.js', import.meta.url), 'utf8'), new RegExp(short));
});

test('manifest spełnia wymagania instalowalności', () => {
  const m = JSON.parse(readFileSync(new URL('../manifest.webmanifest', import.meta.url), 'utf8'));
  assert.equal(m.name, 'Plan');
  assert.equal(m.display, 'standalone');
  assert.equal(m.start_url, './');
  assert.equal(m.scope, './');
  for (const size of ['192x192', '512x512']) assert.ok(m.icons.some((i) => i.sizes === size && i.type === 'image/png'));
  assert.ok(m.icons.some((i) => i.purpose === 'maskable' && i.sizes === '512x512'));
  assert.ok(m.theme_color && m.background_color);
});

test('ścieżki w plikach statycznych są względne (działa pod /Plan/)', () => {
  for (const f of ['index.html', 'manifest.webmanifest', 'sw.js', 'css/app.css']) {
    const txt = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    assert.ok(!/(?:src|href|url\()\s*=?\s*["']?\/(?!\/)/.test(txt.replace(/https?:\/\/\S+/g, '')), `${f}: ścieżka bezwzględna`);
  }
});
