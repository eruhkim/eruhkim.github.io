import { getCollection, type CollectionEntry } from 'astro:content';

export type Post = CollectionEntry<'posts'>;

/** Today's date in Korea (YYYY-MM-DD). pubDate is a plain date, so posts are compared by date in KST. */
export function todayKST(now = new Date()): string {
	return new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** A post is public when it isn't a draft and its pubDate (KST) has arrived. */
export function isPublished(data: Post['data'], today = todayKST()): boolean {
	return !data.draft && data.pubDate.toISOString().slice(0, 10) <= today;
}

/**
 * Published posts, newest first. Drafts and future-dated posts show up only in `astro dev`.
 * Future-dated posts appear on the first build on or after their pubDate; the deploy workflow
 * rebuilds every morning (07:00 KST) for that.
 */
export async function getPosts(): Promise<Post[]> {
	const today = todayKST();
	const posts = await getCollection('posts', ({ data }) => import.meta.env.DEV || isPublished(data, today));
	return posts.sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
}

export function postUrl(post: Post) {
	return `/posts/${post.id}/`;
}

export function tagUrl(tag: string) {
	return `/tags/${encodeURIComponent(tag)}/`;
}
