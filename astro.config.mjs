// @ts-check

import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import tailwindcss from "@tailwindcss/vite";

// https://astro.build/config
export default defineConfig({
	site: 'https://goriant.com',
	// GitHub Pages serves /foo/index.html and 301s /foo → http://…/foo/ (extra hop, http downgrade).
	// Generate and link every URL with a trailing slash so links, canonical and sitemap all agree.
	trailingSlash: 'always',
	build: { format: 'directory' },
	integrations: [
		mdx(),
		sitemap({
			// Private / utility pages: admin, affiliate redirects, client-side player profiles.
			filter: (page) => !/\/(admin|go|u)(\/|$)/.test(new URL(page).pathname),
		}),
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
