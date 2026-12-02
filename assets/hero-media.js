/* Public homepage media renderer. The database contains only administrator-controlled URLs. */
(() => {
  const client = window.umrahSupabase;
  if (!client) return;

  const fallback = {
    right: { url: 'assets/medina.jpg', alt: 'المدينة المنورة', media_type: 'image' },
    center: { url: 'assets/kaaba-video.mp4', poster: 'assets/kaaba.jpg', alt: 'فيديو الكعبة المشرفة', media_type: 'video' },
    left: { url: 'assets/pilgrims.jpg', alt: 'معتمرون في الحرم', media_type: 'image' },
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
    const media = fallback[slot];
    const element = document.createElement(media.media_type === 'video' ? 'video' : 'img');
    element.dataset.heroMedia = slot;
    element.className = current.className;
    if (media.media_type === 'video') {
      element.src = window.umrahAssetUrl(media.url);
      element.poster = window.umrahAssetUrl(media.poster);
      element.autoplay = true;
      element.muted = true;
      element.loop = true;
      element.playsInline = true;
      element.preload = 'metadata';
      element.setAttribute('aria-label', media.alt);
    } else {
      element.src = window.umrahAssetUrl(media.url);
      element.alt = media.alt;
    }
    current.replaceWith(element);
  }

  client.from('hero_media').select('slot,media_type,media_url,alt_text').then(({ data, error }) => {
    if (error || !Array.isArray(data)) return;
    data.forEach((row) => {
      const staleKaabaImage = row.slot === 'center'
        && row.media_type === 'image'
        && row.media_url === 'assets/kaaba.jpg';
      if (!staleKaabaImage && Object.hasOwn(fallback, row.slot)) render(row.slot, row);
    });
  });
})();
