// Builds a web-portal package of a static game in public/games (T2.2).
//   node scripts/build-portal.mjs <game> <crazygames|poki|gamedistribution|itch> [--gd-id=<GameDistribution id>]
//   e.g. node scripts/build-portal.mjs Snake3D poki   → dist-portal/Snake3D-poki/ + dist-portal/Snake3D-poki.zip
// The package is self-contained: the ad provider is fixed, goriant.com sign-in / cloud saves are removed,
// and goriant-portal.js is copied next to index.html. "itch" keeps no ads (provider none).
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';

const PROVIDERS = ['crazygames', 'poki', 'gamedistribution', 'itch'];
const [game, portal] = process.argv.slice(2);
const gdId = process.argv.find((a) => a.startsWith('--gd-id='))?.slice(8) ?? process.env.GD_GAME_ID ?? '';

if (!game || !PROVIDERS.includes(portal)) {
  console.error(`usage: node scripts/build-portal.mjs <game> <${PROVIDERS.join('|')}> [--gd-id=...]`);
  process.exit(1);
}
const root = resolve(import.meta.dirname, '..');
const src = join(root, 'public/games', game);
if (!existsSync(join(src, 'index.html'))) {
  console.error(`no public/games/${game}/index.html`);
  process.exit(1);
}
if (portal === 'gamedistribution' && !gdId) console.warn('warning: no --gd-id / GD_GAME_ID; ads will not load');

const outDir = join(root, 'dist-portal', `${game}-${portal}`);
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
cpSync(src, outDir, { recursive: true });
cpSync(join(root, 'public/js/goriant-portal.js'), join(outDir, 'goriant-portal.js'));

const cfg = portal === 'itch' ? { provider: 'none' } : { provider: portal, ...(gdId ? { gameId: gdId } : {}) };
const indexPath = join(outDir, 'index.html');
let html = readFileSync(indexPath, 'utf8');
const before = html;
html = html
  .replace('<script src="/js/goriant-ads-config.js"></script>', `<script>window.GORIANT_PORTAL = ${JSON.stringify(cfg)};</script>`)
  .replace('<script src="/js/goriant-portal.js"></script>', '<script src="./goriant-portal.js"></script>')
  .replace(/\s*<script src="\/js\/goriant-cloud\.js"><\/script>/, '');
if (html === before || html.includes('/js/goriant-')) {
  console.error('index.html does not have the expected goriant script tags; see public/games/Snake3D/index.html');
  process.exit(1);
}
writeFileSync(indexPath, html);

const zip = `${outDir}.zip`;
rmSync(zip, { force: true });
if (process.platform === 'win32') {
  execFileSync('powershell', ['-NoProfile', '-Command', `Compress-Archive -Path '${outDir}\\*' -DestinationPath '${zip}' -Force`]);
} else {
  execFileSync('zip', ['-qr', zip, '.'], { cwd: outDir });
}
console.log(`built ${outDir}\nzip   ${zip}`);
