// Packages a paid template / source product (T4.2) for Gumroad or itch.io.
//
//   node scripts/build-template.mjs <id>        e.g. node scripts/build-template.mjs snake3d-starter
//   node scripts/build-template.mjs --list
//
// Copies templates/<source>/ (see `source` in src/data/products.ts) to dist-templates/<id>/ without
// node_modules or dotfiles, adds templates/LICENSE-TEMPLATE.txt as LICENSE.txt, stamps the version into README.md, and zips it to dist-templates/<id>-v<version>.zip.
// Upload the zip, then put the store URL in `urls` of the product: its box then shows under the tutorial
// and on /templates.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { basename, join, resolve } from 'node:path';
import { products } from '../src/data/products.ts';

const root = resolve(import.meta.dirname, '..');
const arg = process.argv[2];

if (!arg || arg === '--list') {
  for (const p of products) console.log(`${p.id.padEnd(22)} ${p.source ? `templates/${p.source}` : '(no source yet)'}`);
  if (!arg) console.error('\nusage: node scripts/build-template.mjs <id>');
  process.exit(arg ? 0 : 1);
}

const product = products.find((p) => p.id === arg);
if (!product) {
  console.error(`unknown product "${arg}". Run with --list.`);
  process.exit(1);
}
if (!product.source) {
  console.error(`"${arg}" has no source folder yet (set \`source\` in src/data/products.ts).`);
  process.exit(1);
}
const src = join(root, 'templates', product.source);
const pkgPath = join(src, 'package.json');
const versionFile = join(src, 'VERSION');
const version = existsSync(pkgPath)
  ? JSON.parse(readFileSync(pkgPath, 'utf8')).version
  : existsSync(versionFile)
    ? readFileSync(versionFile, 'utf8').trim()
    : '1.0.0';

const outDir = join(root, 'dist-templates', product.id);
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
cpSync(src, outDir, {
  recursive: true,
  filter: (from) => {
    const name = basename(from);
    return name !== 'node_modules' && (name === basename(src) || !name.startsWith('.'));
  },
});

// Every product ships with the shared template license (templates/LICENSE-TEMPLATE.txt).
cpSync(join(root, 'templates', 'LICENSE-TEMPLATE.txt'), join(outDir, 'LICENSE.txt'));

const readme = join(outDir, 'README.md');
if (existsSync(readme)) {
  writeFileSync(readme, readFileSync(readme, 'utf8').replaceAll('{{VERSION}}', version));
}

const zip = join(root, 'dist-templates', `${product.id}-v${version}.zip`);
rmSync(zip, { force: true });
if (process.platform === 'win32') {
  execFileSync('powershell', ['-NoProfile', '-Command', `Compress-Archive -Path '${outDir}\\*' -DestinationPath '${zip}' -Force`]);
} else {
  execFileSync('zip', ['-qr', zip, '.'], { cwd: outDir });
}
console.log(`built ${outDir}\nzip   ${zip}`);
