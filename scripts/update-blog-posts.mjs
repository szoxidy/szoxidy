import fs from 'node:fs/promises';
import path from 'node:path';

const BLOG_ORIGIN = 'https://blog.szoxidy.com';
const MAX_POSTS = 5;
const EXCLUDED_TITLES = new Set(['第一篇文章']);
const START_MARKER = '<!-- BLOG-POST-LIST:START -->';
const END_MARKER = '<!-- BLOG-POST-LIST:END -->';

function decodeHtml(text) {
  return text
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&apos;', "'");
}

function escapeLinkLabel(text) {
  return text.replaceAll('[', '\\[').replaceAll(']', '\\]');
}

function parseLatestPosts(html) {
  const posts = [];
  const cardPattern =
    /recent-post-info[\s\S]*?<a class="article-title" href="([^"]+)" title="([^"]+)"[\s\S]*?<span class="post-meta-date">[\s\S]*?<time[^>]*>(\d{4}-\d{2}-\d{2})<\/time>/g;
  for (const match of html.matchAll(cardPattern)) {
    const [, href, rawTitle, date] = match;
    const title = decodeHtml(rawTitle).trim();
    if (EXCLUDED_TITLES.has(title)) continue;
    const url = new URL(href, BLOG_ORIGIN).toString();
    posts.push({ title, url, date });
    if (posts.length >= MAX_POSTS) break;
  }
  return posts;
}

const response = await fetch(`${BLOG_ORIGIN}/`, {
  headers: { 'User-Agent': 'szoxidy-profile-readme-sync/1.0' },
});
if (!response.ok) {
  throw new Error(`Failed to fetch blog homepage: HTTP ${response.status}`);
}

const html = await response.text();
const posts = parseLatestPosts(html);
if (!posts.length) {
  throw new Error('No blog posts matched from blog homepage HTML');
}

const readmePath = path.resolve('README.md');
const current = await fs.readFile(readmePath, 'utf8');
const start = current.indexOf(START_MARKER);
const end = current.indexOf(END_MARKER);
if (start === -1 || end === -1 || end < start) {
  throw new Error('Missing BLOG-POST-LIST markers in README.md');
}

const listBlock = posts
  .map(post => `- <samp>${post.date}</samp> — [${escapeLinkLabel(post.title)}](${post.url})`)
  .join('\n');

const next = `${current.slice(0, start + START_MARKER.length)}\n${listBlock}\n${current.slice(end)}`;
if (next === current) {
  console.log(`README.md already up to date (${posts.length} posts).`);
} else {
  await fs.writeFile(readmePath, next, 'utf8');
  console.log(`Updated README.md with ${posts.length} latest blog posts.`);
}
