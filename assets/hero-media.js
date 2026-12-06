/* Keep the local hero visible while administrator media loads in the background. */
(() => {
  const client = window.umrahSupabase;
  const stage = document.querySelector('.hero-media-stage');
  const fallback = {
    right: { url: 'assets/medina.webp', alt: 'المدينة المنورة', media_type: 'image' },
    center: { url: 'assets/kaaba-video-lite.mp4', poster: 'assets/kaaba.webp', alt: 'فيديو الكعبة المشرفة', media_type: 'video' },
    left: { url: 'assets/pilgrims.webp', alt: 'معتمرون في الحرم', media_type: 'image' },
  };

  function reveal() {
    if (!stage) return;
    stage.classList.add('is-ready');
    stage.setAttribute('aria-busy', 'false');
  }

  function restore(slot) {
    const current = document.querySelector(`[data-hero-media="${slot}"]`);
    const media = fallback[slot];
    if (!current || !media) return;

    const isVideo = media.media_type === 'video';
    const element = document.createElement(isVideo ? 'video' : 'img');
    element.dataset.heroMedia = slot;
    element.className = current.className;
    if (isVideo) {
      element.poster = window.umrahAssetUrl(media.poster);
      element.src = window.umrahAssetUrl(media.url);
      element.autoplay = true;
      element.muted = true;
      element.loop = true;
      element.playsInline = true;
      element.preload = 'none';
      element.setAttribute('aria-label', media.alt);
      element.addEventListener('error', () => {
        element.poster = window.umrahAssetUrl(media.poster);
      }, { once: true });
      element.play().catch(() => {});
    } else {
      element.src = window.umrahAssetUrl(media.url);
      element.alt = media.alt;
    }
    current.replaceWith(element);
  }

  function render(slot, row) {
    const current = document.querySelector(`[data-hero-media="${slot}"]`);
    if (!current) return;

    const isVideo = row.media_type === 'video';
    const safeUrl = window.umrahAssetUrl(row.media_url);
    if (!safeUrl) return;

    const element = document.createElement(isVideo ? 'video' : 'img');
    element.dataset.heroMedia = slot;
    element.className = current.className;
    if (isVideo) {
      element.poster = window.umrahAssetUrl(fallback[slot].poster || fallback[slot].url);
      element.src = safeUrl;
      element.autoplay = true;
      element.muted = true;
      element.loop = true;
      element.playsInline = true;
      element.preload = 'none';
      element.setAttribute('aria-label', row.alt_text || fallback[slot].alt);
      element.addEventListener('error', () => restore(slot), { once: true });
      current.replaceWith(element);
      element.play().catch(() => {});
      return;
    }

    element.alt = row.alt_text || fallback[slot].alt;
    element.addEventListener('load', () => current.replaceWith(element), { once: true });
    element.src = safeUrl;
    if (element.complete && element.naturalWidth > 0) current.replaceWith(element);
  }

  if (!client || !stage) {
    reveal();
    return;
  }

  // The HTML fallback is usable without waiting for Supabase or remote media.
  reveal();

  client.from('hero_media').select('slot,media_type,media_url,alt_text')
    .then(({ data, error }) => {
      if (error || !Array.isArray(data)) return;

      data.forEach((row) => {
        // Ignore the original database seed so the approved Kaaba video stays the default.
        const staleKaabaImage = row.slot === 'center'
          && row.media_type === 'image'
          && ['assets/kaaba.jpg', 'assets/kaaba.webp'].includes(row.media_url);
        if (staleKaabaImage || !Object.hasOwn(fallback, row.slot)) return;
        render(row.slot, row);
      });
    })
    .catch(() => {});
})();
