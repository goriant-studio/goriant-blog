// @ts-check

import mdx from '@astrojs/mdx';
import expressiveCode from 'astro-expressive-code';
import { rehypeHeadingIds } from '@astrojs/markdown-remark';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import tailwindcss from "@tailwindcss/vite";
import trailingSlashLinks from "./src/integrations/trailing-slash-links.mjs";
import { readdirSync, readFileSync } from 'node:fs';
import { games } from './src/data/games.ts';

// Sitemap: only pages worth ranking. Player profiles, play frames and tag lists are thin
// (they also carry <meta name="robots" content="noindex, follow">), admin is private, /go/ are redirect links.
// Also skipped: "/" (language chooser that JS-redirects to /en/ or /vi/; listing it made the i18n
// sitemap emit hreflang="en" twice), /neon/ (ad landing page, a copy of the Neon Survivor page),
// and /templates/ until a template is actually on sale (empty "coming soon" page, also noindex).
const templatesLive = /(gumroad|itch):\s*["']https?:/.test(readFileSync('./src/data/products.ts', 'utf8'));
const SITEMAP_SKIP = [
	/\/admin/, /^\/go\//, /\/u\/$/, /\/play\/$/, /\/blog\/tags\//,
	/^\/$/, /^\/neon\/$/,
	...(templatesLive ? [] : [/\/templates\/$/]),
	// Game pages with nothing to play yet are noindex (GameDetailPage.astro, web-seo-task.md W1.5).
	...games.filter((g) => !g.playable).map((g) => new RegExp(`^/(en|vi)/games/${g.slug}/$`)),
];

// lastmod for blog posts, from frontmatter updatedDate/date (blog-<lang>/<slug>.md → /<lang>/blog/<slug>/).
// Untranslated copies (`canonicalTo`) are left out: the sitemap lists canonical URLs only.
const postDates = new Map();
const nonCanonical = new Set();
for (const lang of ['en', 'vi']) {
	const dir = `./src/content/blog-${lang}`;
	for (const file of readdirSync(dir).filter((f) => /\.mdx?$/.test(f))) {
		const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(`${dir}/${file}`, 'utf8'))?.[1] ?? '';
		const date = /^updatedDate:\s*["']?([\d-]+)/m.exec(fm)?.[1] ?? /^date:\s*["']?([\d-]+)/m.exec(fm)?.[1];
		const path = `/${lang}/blog/${file.replace(/\.mdx?$/, '')}/`;
		if (date) postDates.set(path, new Date(date).toISOString());
		if (/^(canonicalTo:|unlisted:\s*true)/m.test(fm)) nonCanonical.add(path);
	}
}

// https://astro.build/config
export default defineConfig({
	site: 'https://goriant.com',
	// GitHub Pages serves /foo/index.html and 301s /foo → http://…/foo/ (extra hop, http downgrade).
	// Generate every page URL with a trailing slash so links, canonical and sitemap all agree.
	trailingSlash: 'always',
	build: { format: 'directory' },
	markdown: {
		// B1.3: ids on headings (Astro's own plugin, run first so the TOC text stays clean), then a "#" link
		// at the end of each h2–h4 so a reader can share a link to one section.
		rehypePlugins: [
			rehypeHeadingIds,
			[rehypeAutolinkHeadings, {
				behavior: 'append',
				test: ['h2', 'h3', 'h4'],
				properties: { class: 'heading-anchor', ariaHidden: 'true', tabIndex: -1, dataPagefindIgnore: '' },
				content: { type: 'text', value: '#' },
			}],
		],
	},
	integrations: [
		// B1.4: code blocks with a Copy button, file titles (```js title="main.js") and line marks ({2,4-6}).
		// Must come before mdx().
		expressiveCode({
			themes: ['github-dark'],
			styleOverrides: {
				borderRadius: '14px',
				codeFontSize: '0.9rem',
				frames: { shadowColor: 'transparent' },
			},
		}),
		mdx(),
		sitemap({
			filter: (page) => {
				const path = new URL(page).pathname;
				return !SITEMAP_SKIP.some((re) => re.test(path)) && !nonCanonical.has(path);
			},
			// hreflang pairs: /en/x/ ↔ /vi/x/
			i18n: { defaultLocale: 'en', locales: { en: 'en', vi: 'vi' } },
			serialize(item) {
				const lastmod = postDates.get(new URL(item.url).pathname);
				return lastmod ? { ...item, lastmod } : item;
			},
		}),
		trailingSlashLinks(),
	],
	vite: {
    	plugins: [tailwindcss()],
  	},
	server: {
    	headers: {
      		"Cross-Origin-Opener-Policy": "same-origin",
      		"Cross-Origin-Embedder-Policy": "require-corp",
    	},
  	},
});
