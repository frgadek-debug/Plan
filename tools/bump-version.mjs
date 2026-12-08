// Podbija wersję cache: liczy skrót z plików aplikacji i zapisuje go w sw.js oraz js/version.js.
// Użycie: node tools/bump-version.mjs [--check]
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const DIRS = ['css', 'js', 'data', 'icons'];
const ROOT_FILES = ['index.html', 'manifest.webmanifest'];
const NOT_HASHED = new Set(['js/version.js']); // zawiera sam skrót

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

export function precacheFiles() {
  const files = [...ROOT_FILES, ...DIRS.flatMap((d) => walk(join(ROOT, d)).map((p) => relative(ROOT, p).split(sep).join('/')))];
  return files.sort();
}

export function compute() {
  const files = precacheFiles();
  const hash = createHash('sha1');
  for (const f of files) {
    if (NOT_HASHED.has(f)) continue;
    hash.update(f).update('\0').update(readFileSync(join(ROOT, f))).update('\0');
  }
  const short = hash.digest('hex').slice(0, 8);
  const list = ['./', ...files].map((f) => `'${f}'`);
  const generated = `/* BEGIN GENERATED */\nconst VERSION = 'plan2-${short}';\nconst PRECACHE = [\n  ${list.join(',\n  ')},\n];\n/* END GENERATED */`;
  return { short, generated, files };
}

export function swIsCurrent() {
  const { generated } = compute();
  const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
  const m = /\/\* BEGIN GENERATED \*\/[\s\S]*?\/\* END GENERATED \*\//.exec(sw);
  return !!m && m[0] === generated;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { short, generated } = compute();
  if (process.argv.includes('--check')) {
    if (!swIsCurrent()) { console.error('sw.js ma nieaktualną wersję – uruchom: node tools/bump-version.mjs'); process.exit(1); }
    console.log(`Wersja cache aktualna: plan2-${short}`);
  } else {
    const swPath = join(ROOT, 'sw.js');
    const sw = readFileSync(swPath, 'utf8').replace(/\/\* BEGIN GENERATED \*\/[\s\S]*?\/\* END GENERATED \*\//, generated);
    writeFileSync(swPath, sw);
    writeFileSync(join(ROOT, 'js', 'version.js'), `// Plik generowany przez tools/bump-version.mjs – nie edytuj ręcznie.\nexport const APP_VERSION = '${short}';\n`);
    console.log(`Zapisano wersję plan2-${short}`);
  }
}
