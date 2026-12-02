/* Resolve administrator media before revealing the hero, preventing fallback-to-saved-media flashes. */
(() => {
  const client = window.umrahSupabase;
  const stage = document.querySelector('.hero-media-stage');
  const fallback = {
    right: { url: 'assets/hero-reel.mp4', alt: 'فيديو مميزات رحلة العمرة', media_type: 'video' },
    center: { url: 'assets/kaaba-video.mp4', alt: 'فيديو الكعبة المشرفة', media_type: 'video' },
    left: { url: 'assets/hero-reel-2.mp4', alt: 'فيديو رحلة العمرة', media_type: 'video' },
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
      element.src = window.umrahAssetUrl(media.url);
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

  function render(slot, row) {
    const current = document.querySelector(`[data-hero-media="${slot}"]`);
    if (!current) return Promise.resolve();

    const isVideo = row.media_type === 'video';
    const safeUrl = window.umrahAssetUrl(row.media_url);
    if (!safeUrl) return Promise.resolve();

    const element = document.createElement(isVideo ? 'video' : 'img');
    element.dataset.heroMedia = slot;
    element.className = current.className;
    if (isVideo) {
      element.src = safeUrl;
      element.autoplay = true;
      element.muted = true;
      element.loop = true;
      element.playsInline = true;
      element.preload = 'metadata';
      element.setAttribute('aria-label', row.alt_text || fallback[slot].alt);
    } else {
      element.src = safeUrl;
      element.alt = row.alt_text || fallback[slot].alt;
    }

    return new Promise((resolve) => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        resolve();
      };
      element.addEventListener(isVideo ? 'loadeddata' : 'load', finish, { once: true });
      element.addEventListener('error', () => {
        restore(slot);
        finish();
      }, { once: true });
      current.replaceWith(element);

      if ((isVideo && element.readyState >= 2) || (!isVideo && element.complete && element.naturalWidth > 0)) {
        finish();
      }
    });
  }

  if (!client || !stage) {
    reveal();
    return;
  }

  let settled = false;
  const timeout = window.setTimeout(() => {
    settled = true;
    reveal();
  }, 4000);

  client.from('hero_media').select('slot,media_type,media_url,alt_text')
    .then(async ({ data, error }) => {
      if (settled || error || !Array.isArray(data)) return;

      const tasks = [];
      data.forEach((row) => {
        // Ignore the original database seed so the newly approved Kaaba video stays the default.
        const staleKaabaImage = row.slot === 'center'
          && row.media_type === 'image'
          && row.media_url === 'assets/kaaba.jpg';
        if (staleKaabaImage || !Object.hasOwn(fallback, row.slot)) return;
        tasks.push(render(row.slot, row));
      });
      await Promise.all(tasks);
    })
    .catch(() => {})
    .finally(() => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      reveal();
    });
})();
