// Sprawdza, czy wszystkie linki z ścieżki Pythona odpowiadają (200) i czy kotwice (#…) istnieją.
// Użycie: node tools/check-links.mjs   (wymaga curl i dostępu do internetu)
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { PYTHON_LESSONS } from '../data/python-path.js';

const run = promisify(execFile);
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

const urls = new Map(); // url -> [numery lekcji]
for (const l of PYTHON_LESSONS) {
  for (const m of l.materials) {
    if (!urls.has(m.url)) urls.set(m.url, []);
    urls.get(m.url).push(l.n);
  }
}

async function check(url, attempt = 1) {
  const [base, hash] = url.split('#');
  try {
    const { stdout } = await run('curl', ['-s', '-L', '-m', '30', '-A', UA, '-w', '\n%{http_code}', base], { maxBuffer: 50 * 1024 * 1024 });
    const i = stdout.lastIndexOf('\n');
    const code = Number(stdout.slice(i + 1));
    const body = stdout.slice(0, i);
    if (code !== 200) return attempt < 3 ? check(url, attempt + 1) : { url, ok: false, why: `HTTP ${code}` };
    if (hash && !body.includes(`id="${hash}"`)) return { url, ok: false, why: `brak kotwicy #${hash}` };
    return { url, ok: true };
  } catch (e) {
    if (attempt < 3) return check(url, attempt + 1);
    return { url, ok: false, why: `błąd połączenia (${e.code ?? 'curl'})` };
  }
}

const list = [...urls.keys()];
const results = [];
let next = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (next < list.length) results.push(await check(list[next++]));
}));

const bad = results.filter((r) => !r.ok);
console.log(`Sprawdzono ${results.length} unikalnych linków (${PYTHON_LESSONS.length} lekcji).`);
for (const b of bad) console.log(`BŁĄD  ${b.why}  ${b.url}  (lekcje: ${urls.get(b.url).join(', ')})`);
if (bad.length === 0) console.log('Wszystkie linki działają.');
process.exit(bad.length ? 1 : 0);
