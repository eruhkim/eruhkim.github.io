// @ts-check
import { readdirSync, readFileSync } from 'node:fs';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';

const SITE = 'https://eruhkim.github.io';
const POSTS_DIR = new URL('./src/content/posts/', import.meta.url);

/**
 * lastmod for the sitemap: each published post's updatedDate (or pubDate), read straight from
 * the frontmatter. The home page and /about/ get the newest post's date.
 */
function postDates() {
	// Same rule as isPublished() in src/lib/posts.ts: no drafts, no pubDate after today (KST).
	const today = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
	/** @type {Map<string, string>} */
	const dates = new Map();
	for (const file of readdirSync(POSTS_DIR)) {
		const m = file.match(/^(.+)\.mdx?$/);
		if (!m) continue;
		const fm = readFileSync(new URL(file, POSTS_DIR), 'utf8').split(/^---$/m)[1] ?? '';
		if (/^draft:\s*true\s*$/m.test(fm)) continue;
		const pub = fm.match(/^pubDate:\s*(\S+)/m)?.[1];
		if (!pub || new Date(pub).toISOString().slice(0, 10) > today) continue;
		const date = (fm.match(/^updatedDate:\s*(\S+)/m) ?? fm.match(/^pubDate:\s*(\S+)/m))?.[1];
		if (date) dates.set(`${SITE}/posts/${m[1]}/`, new Date(date).toISOString());
	}
	return dates;
}
const dates = postDates();
const newest = [...dates.values()].sort().at(-1);

export default defineConfig({
	site: SITE,
	trailingSlash: 'always',
	integrations: [
		mdx(),
		sitemap({
			// Tag pages are just lists of links; keep the sitemap to the home page, /about/ and posts.
			filter: (page) => !page.startsWith(`${SITE}/tags/`),
			serialize(item) {
				const lastmod = dates.get(item.url) ?? newest;
				return lastmod ? { ...item, lastmod } : item;
			},
		}),
	],
	markdown: {
		shikiConfig: {
			theme: 'github-light',
			wrap: false,
		},
	},
});
