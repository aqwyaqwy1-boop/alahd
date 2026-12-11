/* The public hero uses the original three local videos in index.html.
   Database media is intentionally admin-only so stale rows cannot replace them. */
(() => {
  const stage = document.querySelector('.hero-media-stage');
  if (!stage) return;
  stage.classList.add('is-ready');
  stage.setAttribute('aria-busy', 'false');
})();
