type RouteSeo = { title: string; description: string; image: string; url: string; type?: string; imageAlt?: string; imageWidth?: number; imageHeight?: number };

/** Update browser-visible metadata during client-side navigation; crawlers also get build-generated HTML. */
export function applyRouteSeo({ title, description, image, url, type = 'website', imageAlt = title, imageWidth = 1080, imageHeight = 810 }: RouteSeo) {
  const origin = window.location.origin;
  const absolute = (value: string) => new URL(value, origin).href;
  const entries: Array<[string, string, string]> = [
    ['name', 'description', description],
    ['property', 'og:type', type],
    ['property', 'og:site_name', 'Saare Yaar'],
    ['property', 'og:title', title],
    ['property', 'og:description', description],
    ['property', 'og:url', absolute(url)],
    ['property', 'og:image', absolute(image)],
    ['property', 'og:image:alt', imageAlt],
    ['property', 'og:image:width', String(imageWidth)],
    ['property', 'og:image:height', String(imageHeight)],
    ['name', 'twitter:card', 'summary_large_image'],

    ['name', 'twitter:title', title],
    ['name', 'twitter:description', description],
    ['name', 'twitter:image', absolute(image)],
    ['name', 'twitter:image:alt', imageAlt],
  ];
  const oldTitle = document.title;
  const oldTags = entries.map(([attribute, key]) => {
    const tag = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${CSS.escape(key)}"]`);
    return { tag, attribute, key, content: tag?.content ?? null };
  });
  const canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  const oldCanonical = canonical?.getAttribute('href') ?? null;
  document.title = title;
  for (const [attribute, key, content] of entries) {
    let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${CSS.escape(key)}"]`);
    if (!tag) { tag = document.createElement('meta'); tag.setAttribute(attribute, key); document.head.appendChild(tag); }
    tag.content = content;
  }
  const canonicalLink = canonical || document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'canonical' }));
  canonicalLink.href = absolute(url);
  return () => {
    document.title = oldTitle;
    for (const item of oldTags) {
      if (!item.tag) document.head.querySelector(`meta[${item.attribute}="${CSS.escape(item.key)}"]`)?.remove();
      else if (item.content !== null) item.tag.content = item.content;
    }
    if (canonical) { if (oldCanonical !== null) canonical.href = oldCanonical; }
    else canonicalLink.remove();
  };
}
