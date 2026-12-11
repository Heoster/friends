import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'client', 'dist');
const baseHtml = await fs.readFile(path.join(out, 'index.html'), 'utf8');
const friends = JSON.parse(await fs.readFile(path.join(root, 'client', 'public', 'friends.json'), 'utf8'));
const { images } = JSON.parse(await fs.readFile(path.join(root, 'client', 'public', 'photo-metadata.json'), 'utf8'));
const siteBase = (process.env.SITE_URL || '').trim().replace(/\/+$/, '');
const groupImage = '/media/memories/class-ka-full-frame.webp';

function absolute(urlPath) {
  return siteBase ? new URL(urlPath, `${siteBase}/`).href : urlPath;
}
function esc(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
function setMeta(html, attribute, key, content) {
  const escaped = esc(content);
  const tags = html.match(/<meta\b[^>]*>/gi) || [];
  const found = tags.some(tag => new RegExp(`\\b${attribute}=["']${key.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&')}["']`, 'i').test(tag));
  if (found) {
    return html.replace(/<meta\b[^>]*>/gi, tag => {
      if (!new RegExp(`\\b${attribute}=["']${key.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&')}["']`, 'i').test(tag)) return tag;
      return tag.replace(/\bcontent=(["']).*?\1/i, `content="${escaped}"`);
    });
  }
  return html.replace('</head>', `    <meta ${attribute}="${esc(key)}" content="${escaped}" />\n  </head>`);
}
function setCanonical(html, url) {
  const href = esc(absolute(url));
  if (/<link\b[^>]*rel=["']canonical["']/i.test(html)) {
    return html.replace(/<link\b[^>]*rel=["']canonical["'][^>]*>/i, `<link rel="canonical" href="${href}" />`);
  }
  return html.replace('</head>', `    <link rel="canonical" href="${href}" />\n  </head>`);
}
function renderPage({ url, title, description, image, imageAlt, imageWidth = 1080, imageHeight = 810, type = 'website', schema }) {
  const absoluteImage = absolute(image);
  let html = baseHtml.replace(/<title>[^<]*<\/title>/i, `<title>${esc(title)}</title>`);
  html = setMeta(html, 'name', 'description', description);
  html = setMeta(html, 'property', 'og:type', type);
  html = setMeta(html, 'property', 'og:site_name', 'Saare Yaar');
  html = setMeta(html, 'property', 'og:title', title);
  html = setMeta(html, 'property', 'og:description', description);
  html = setMeta(html, 'property', 'og:url', absolute(url));
  html = setMeta(html, 'property', 'og:image', absoluteImage);
  html = setMeta(html, 'property', 'og:image:alt', imageAlt);
  html = setMeta(html, 'property', 'og:image:width', imageWidth);
  html = setMeta(html, 'property', 'og:image:height', imageHeight);
  html = setMeta(html, 'name', 'twitter:card', 'summary_large_image');
  html = setMeta(html, 'name', 'twitter:title', title);
  html = setMeta(html, 'name', 'twitter:description', description);
  html = setMeta(html, 'name', 'twitter:image', absoluteImage);
  html = setMeta(html, 'name', 'twitter:image:alt', imageAlt);
  html = setCanonical(html, url);
  if (schema) html = html.replace('</head>', `    <script type="application/ld+json">${JSON.stringify(schema).replaceAll('<', '\\u003c')}</script>\n  </head>`);
  return html;
}
async function writeRoute(route, html) {
  const folder = path.join(out, route.replace(/^\/+|\/+$/g, ''));
  await fs.mkdir(folder, { recursive: true });
  await fs.writeFile(path.join(folder, 'index.html'), html);
}

const homeDescription = 'Class 10 ke doston ka Hinglish memory-room: purani school photos, dosti ki kahani, har frame ka caption aur Heoster ka apna page.';
await fs.writeFile(path.join(out, 'index.html'), renderPage({
  url: '/', title: 'Saare Yaar — school waale din yaad hain?', description: homeDescription,
  image: groupImage, imageAlt: 'School friends together in a classroom group photo.',
}));

await writeRoute('heoster', renderPage({
  url: '/heoster/',
  title: 'Heoster · Saare Yaar',
  description: 'Harsh “Heoster” ki creator story aur apni school gang ke liye banaya gaya Saare Yaar memory archive.',
  image: groupImage,
  imageAlt: 'School friends together in a classroom group photo.',
  schema: { '@context': 'https://schema.org', '@type': 'ProfilePage', name: 'Heoster · Saare Yaar', description: 'The creator story behind the Saare Yaar school-memory archive.' },
}));

for (const friend of friends) {
  const url = `/friends/${friend.slug}/`;
  const title = `${friend.name} · Saare Yaar`;
  const description = `${friend.name}: ${friend.role}. Original friend tribute and carefully limited public profile notes in the Saare Yaar archive.`;
  await writeRoute(`friends/${friend.slug}`, renderPage({
    url, title, description, image: groupImage,
    imageAlt: 'School friends together in a classroom group photo.',
    type: 'article',
    schema: { '@context': 'https://schema.org', '@type': 'ProfilePage', name: title, description, url: absolute(url), isPartOf: { '@type': 'WebSite', name: 'Saare Yaar' } },
  }));
}

for (const photo of images) {
  const url = `/photos/${photo.id}/`;
  const title = `${photo.title} · Saare Yaar`;
  const description = photo.caption || `A school-memory photo from the Saare Yaar archive: ${photo.title}.`;
  const image = photo.src;
  await writeRoute(`photos/${photo.id}`, renderPage({
    url, title, description, image,
    imageAlt: photo.alt || photo.title,
    imageWidth: photo.width || 1080, imageHeight: photo.height || 810,
    type: 'article',
    schema: { '@context': 'https://schema.org', '@type': 'ImageObject', name: photo.title, description, contentUrl: absolute(image), url: absolute(url), encodingFormat: 'image/webp' },
  }));
}

const sitemapPaths = ['/', '/heoster/', ...friends.map(friend => `/friends/${friend.slug}/`), ...images.map(photo => `/photos/${photo.id}/`)];
if (siteBase) {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${sitemapPaths.map(url => `<url><loc>${esc(absolute(url))}</loc></url>`).join('')}</urlset>\n`;
  await fs.writeFile(path.join(out, 'sitemap.xml'), xml);
} else {
  await fs.rm(path.join(out, 'sitemap.xml'), { force: true });
}
await fs.writeFile(path.join(out, 'robots.txt'), `User-agent: *\nAllow: /\n${siteBase ? `Sitemap: ${siteBase}/sitemap.xml\n` : ''}`);

console.log(`Generated ${friends.length + images.length + 1} static share-preview pages${siteBase ? ` plus sitemap for ${siteBase}` : ' (root-relative metadata; set SITE_URL for absolute canonical/OG URLs and sitemap)'}.`);
