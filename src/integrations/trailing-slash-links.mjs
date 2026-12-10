// Astro integration: after the build, adds the trailing "/" to internal page links in every HTML file.
// GitHub Pages answers /en/blog with a 301 to /en/blog/ (through http://), so links without the slash cost
// visitors and crawlers a redirect chain. Page routes are all folders with index.html, so the slash is
// always right for them; links to files (anything with an extension) are left alone.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HREF = /\bhref="(\/(?!\/)[^"#?\s]*?)((?:[?#][^"]*)?)"/g;

export const addSlash = (html) =>
  html.replace(HREF, (all, path, rest) => {
    if (path.endsWith('/') || /\.[a-z0-9]{1,5}$/i.test(path)) return all;
    return `href="${path}/${rest}"`;
  });

export default function trailingSlashLinks() {
  return {
    name: 'trailing-slash-links',
    hooks: {
      'astro:build:done': ({ dir, logger }) => {
        const root = fileURLToPath(dir);
        let files = 0;
        const walk = (d) => {
          for (const name of readdirSync(d)) {
            const p = join(d, name);
            if (statSync(p).isDirectory()) {
              if (p !== join(root, 'games')) walk(p); // static game builds are served as-is
            } else if (name.endsWith('.html')) {
              const html = readFileSync(p, 'utf8');
              const out = addSlash(html);
              if (out !== html) {
                writeFileSync(p, out);
                files++;
              }
            }
          }
        };
        walk(root);
        logger.info(`added trailing slashes to internal links in ${files} pages`);
      },
    },
  };
}
