import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const programs = JSON.parse(await readFile(path.join(root, 'src/programs.json'), 'utf8'));

const publicRootFiles = [
  'index.html',
  'contact.html',
  'umrah-inquiry.html',
  'robots.txt',
  'sitemap.xml',
  'llms.txt',
  'googlea935cd93b73fa1ac.html',
  '.nojekyll',
];
const publicAssetFiles = [
  'about-founders.webp',
  'alahd-logo-dark.webp',
  'alahd-logo.webp',
  'analytics.js',
  'favicon.svg',
  'favicon-tab.png',
  'hero-media.js',
  'hero-reel.mp4',
  'hero-reel-2.mp4',
  'kaaba-video.mp4',
  'kaaba-video-muted.mp4',
  'kaaba-video-poster.jpg',
  'kaaba.webp',
  'makkah-landmark.webp',
  'medina.webp',
  'pilgrims.webp',
  'program-details.js',
  'program-basic.png',
  'program-vip.png',
  'public-programs.js',
  'social-preview.jpg',
  'supabase-client.js',
  'admin-analytics.js',
  'transport.webp',
];

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

await rm(dist, { recursive: true, force: true });
await mkdir(path.join(dist, 'assets'), { recursive: true });
await mkdir(path.join(dist, 'programs'), { recursive: true });
for (const file of publicRootFiles) {
  await cp(path.join(root, file), path.join(dist, file));
}
await cp(path.join(root, '.well-known'), path.join(dist, '.well-known'), { recursive: true });
for (const file of publicAssetFiles) {
  await cp(path.join(root, 'assets', file), path.join(dist, 'assets', file));
}
await cp(path.join(root, 'programs/index.html'), path.join(dist, 'programs/index.html'));
await cp(path.join(root, 'store'), path.join(dist, 'store'), { recursive: true });
await mkdir(path.join(dist, 'admin'), { recursive: true });
await cp(path.join(root, 'admin/index.html'), path.join(dist, 'admin/index.html'));

const template = await readFile(path.join(root, 'templates/program.html'), 'utf8');
const siteBase = 'https://aqwyaqwy1-boop.github.io/alahd';
for (const program of programs) {
  const pageUrl = `${siteBase}/programs/${program.slug}/`;
  const whatsappUrl = `https://wa.me/201095403624?text=${encodeURIComponent(program.whatsapp)}`;
  const description = `تعرّف على تفاصيل برنامج ${program.title} من العهد للسياحة، بما يشمل مدة الرحلة وخيارات الإقامة والخدمات المتاحة.`;
  const breadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: `${siteBase}/` },
      { '@type': 'ListItem', position: 2, name: 'برامج العمرة', item: `${siteBase}/#packages` },
      { '@type': 'ListItem', position: 3, name: program.title, item: pageUrl },
    ],
  };
  const otherPrograms = programs.filter((other) => other.slug !== program.slug).map((other) => {
    const otherUrl = `../${other.slug}/`;
    return `<a class="suggestion-card bg-white rounded-2xl p-5 flex items-center justify-between gap-4" href="${otherUrl}"><span><span class="block text-xs text-brandYellow font-extrabold mb-1">${escapeHtml(other.badge)}</span><span class="font-extrabold">${escapeHtml(other.title)}</span><span class="block text-xs text-gray-500 mt-1">${escapeHtml(other.duration)} · السعر المعروض تجريبي وغير معتمد</span></span><i class="fa-solid fa-arrow-left text-brandYellow" aria-hidden="true"></i></a>`;
  }).join('\n');
  const services = program.services.map((service) => `<li class="rounded-xl bg-brandBg px-4 py-3 text-sm font-bold"><i class="fa-solid fa-check text-brandYellow ml-2" aria-hidden="true"></i>${escapeHtml(service)}</li>`).join('\n');
  const values = {
    TITLE: program.title,
    DESCRIPTION: description,
    CANONICAL: pageUrl,
    IMAGE_URL: `${siteBase}/assets/${program.image}`,
    IMAGE_ALT: program.image_alt,
    BADGE: program.badge,
    PRICE: program.price,
    PRICE_NOTE: program.price_note || '',
    IMAGE: program.image,
    DURATION: program.duration,
    ROUTE: program.route,
    SUMMARY: program.summary,
    OVERVIEW: program.overview,
    DAYS: program.days,
    AIRLINE: program.airline,
    MAKKAH: program.makkah,
    MADINAH: program.madinah,
    WHATSAPP_URL: whatsappUrl,
    BREADCRUMB_JSON: JSON.stringify(breadcrumb).replace(/</g, '\\u003c'),
    SERVICES: services,
    OTHER_PROGRAMS: otherPrograms,
  };
  const html = template.replace(/\{\{([A-Z_]+)\}\}/g, (_match, key) => {
    if (key === 'SERVICES' || key === 'OTHER_PROGRAMS' || key === 'BREADCRUMB_JSON') return values[key];
    return escapeHtml(values[key]);
  });
  const outputDir = path.join(dist, 'programs', program.slug);
  await mkdir(outputDir, { recursive: true });
  await writeFile(path.join(outputDir, 'index.html'), html);
}

console.log(`Prepared public site in dist/ (${programs.length} static program pages).`);
