/* Public homepage media renderer. The database contains only administrator-controlled URLs. */
(() => {
  const client = window.umrahSupabase;
  if (!client) return;

  const fallback = {
    right: { url: 'assets/medina.jpg', alt: 'المدينة المنورة' },
    center: { url: 'assets/kaaba.jpg', alt: 'الكعبة المشرفة' },
    left: { url: 'assets/pilgrims.jpg', alt: 'معتمرون في الحرم' },
  };

  function render(slot, row) {
    const current = document.querySelector(`[data-hero-media="${slot}"]`);
    if (!current) return;
    const isVideo = row.media_type === 'video';
    const safeUrl = window.umrahAssetUrl(row.media_url);
    if (!safeUrl) return;
    const element = document.createElement(isVideo ? 'video' : 'img');
    element.dataset.heroMedia = slot;
    element.className = current.className;
    element.alt = row.alt_text || fallback[slot].alt;
    if (isVideo) {
      element.src = safeUrl;
      element.autoplay = true;
      element.muted = true;
      element.loop = true;
      element.playsInline = true;
      element.preload = 'metadata';
      element.addEventListener('error', () => restore(slot), { once: true });
    } else {
      element.src = safeUrl;
      element.addEventListener('error', () => restore(slot), { once: true });
    }
    current.replaceWith(element);
  }

  function restore(slot) {
    const current = document.querySelector(`[data-hero-media="${slot}"]`);
    if (!current) return;
    const image = document.createElement('img');
    image.dataset.heroMedia = slot;
    image.className = current.className;
    image.src = window.umrahAssetUrl(fallback[slot].url);
    image.alt = fallback[slot].alt;
    current.replaceWith(image);
  }

  client.from('hero_media').select('slot,media_type,media_url,alt_text').then(({ data, error }) => {
    if (error || !Array.isArray(data)) return;
    data.forEach((row) => {
      if (Object.hasOwn(fallback, row.slot)) render(row.slot, row);
    });
  });
})();
