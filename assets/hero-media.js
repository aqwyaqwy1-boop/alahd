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

  function resolveAsset(value) {
    if (typeof window.umrahAssetUrl === 'function') return window.umrahAssetUrl(value);
    const source = String(value || '').trim();
    if (/^https:\/\//i.test(source)) return source;
    if (!/^assets\/[A-Za-z0-9._/-]+$/.test(source) || source.includes('..')) return '';
    const basePath = /\/programs\/[^/]+\/?$/.test(window.location.pathname)
      ? '../../'
      : /\/programs\/?$|\/admin\/?$/.test(window.location.pathname) ? '../' : './';
    return new URL(source, new URL(basePath, window.location.href)).href;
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
      element.poster = resolveAsset(media.poster);
      element.src = resolveAsset(media.url);
      element.autoplay = true;
      element.muted = true;
      element.loop = true;
      element.playsInline = true;
      element.preload = 'metadata';
      element.setAttribute('aria-label', media.alt);
      element.addEventListener('error', () => {
        element.poster = resolveAsset(media.poster);
      }, { once: true });
      element.play().catch(() => {});
    } else {
      element.src = resolveAsset(media.url);
      element.alt = media.alt;
    }
    current.replaceWith(element);
  }

  function render(slot, row) {
    const current = document.querySelector(`[data-hero-media="${slot}"]`);
    if (!current) return;

    const isVideo = row.media_type === 'video';
    const safeUrl = resolveAsset(row.media_url);
    if (!safeUrl) return;

    const element = document.createElement(isVideo ? 'video' : 'img');
    element.dataset.heroMedia = slot;
    element.className = current.className;
    if (isVideo) {
      element.poster = resolveAsset(fallback[slot].poster || fallback[slot].url);
      element.src = safeUrl;
      element.autoplay = true;
      element.muted = true;
      element.loop = true;
      element.playsInline = true;
      element.preload = 'metadata';
      element.setAttribute('aria-label', row.alt_text || fallback[slot].alt);
      let settled = false;
      const fail = () => {
        if (settled) return;
        settled = true;
        restore(slot);
      };
      element.addEventListener('error', fail, { once: true });
      element.addEventListener('canplay', () => {
        if (settled) return;
        settled = true;
        current.replaceWith(element);
        element.play().catch(() => {});
      }, { once: true });
      window.setTimeout(fail, 5000);
      return;
    }

    element.alt = row.alt_text || fallback[slot].alt;
    element.addEventListener('error', () => restore(slot), { once: true });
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
        // The center phone is intentionally video-only. An old/admin image row
        // must not replace the requested video; the other two slots stay editable.
        const centerImage = row.slot === 'center' && row.media_type !== 'video';
        if (centerImage || !Object.hasOwn(fallback, row.slot)) return;
        render(row.slot, row);
      });
    })
    .catch(() => {});
})();
