import { access, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const mustExist = [
  'index.html', 'contact.html', 'umrah-inquiry.html', 'robots.txt', 'sitemap.xml',
  '.well-known/ard.json', 'assets/site.css', 'assets/alahd-logo.webp', 'assets/kaaba.webp',
  'assets/program-basic.png', 'assets/program-vip.png',
  'programs/basic/index.html', 'programs/madinah/index.html', 'programs/vip/index.html',
];
for (const file of mustExist) await access(path.join(dist, file));

const forbiddenPaths = ['admin', 'supabase', 'diagnostics', 'node_modules', '.git'];
const allPaths = [];
async function list(dir, prefix = '') {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const relative = path.posix.join(prefix, entry.name);
    allPaths.push(relative);
    if (entry.isDirectory()) await list(path.join(dir, entry.name), relative);
  }
}
await list(dist);
for (const forbidden of forbiddenPaths) {
  if (allPaths.some((file) => file === forbidden || file.startsWith(`${forbidden}/`))) {
    throw new Error(`Forbidden internal content found in dist/: ${forbidden}`);
  }
}

const htmlFiles = allPaths.filter((file) => file.endsWith('.html'));
for (const file of htmlFiles) {
  const html = await readFile(path.join(dist, file), 'utf8');
  if (html.includes('https://cdn.tailwindcss.com')) throw new Error(`Tailwind CDN remains in ${file}`);
}

const sitemap = await readFile(path.join(dist, 'sitemap.xml'), 'utf8');
for (const slug of ['basic', 'madinah', 'vip']) {
  const file = path.join(dist, 'programs', slug, 'index.html');
  const html = await readFile(file, 'utf8');
  const checks = [
    ['indexable', /<meta name="robots" content="index,follow">/i],
    ['canonical', new RegExp(`rel="canonical" href="https://aqwyaqwy1-boop\\.github\\.io/alahd/programs/${slug}/"`)],
    ['H1', /<h1\b[^>]*>[^<]+<\/h1>/i],
    ['breadcrumb schema', /"@type":"BreadcrumbList"/],
    ['image alt', /<img[^>]+alt="[^"]+"/i],
    ['WhatsApp CTA', /href="https:\/\/wa\.me\/201095403624\?text=/],
    ['experimental-price notice', /السعر التجريبي للفرد — غير معتمد/],
  ];
  for (const [label, pattern] of checks) {
    if (!pattern.test(html)) throw new Error(`${slug} page is missing ${label}.`);
  }
  if (/<meta name="robots" content="noindex/i.test(html)) throw new Error(`${slug} page must be indexable.`);
  if (!sitemap.includes(`/programs/${slug}/`)) throw new Error(`${slug} is missing from sitemap.xml.`);
}

const css = await readFile(path.join(dist, 'assets/site.css'), 'utf8');
if (css.length < 10000) throw new Error('Built CSS is unexpectedly small; check Tailwind source scanning.');
console.log(`dist/ validation passed (${htmlFiles.length} HTML files, ${css.length.toLocaleString()} CSS characters).`);
