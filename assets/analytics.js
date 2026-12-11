/*
 * Alahd first-party analytics.
 * IP and approximate country are added server-side only on session_start.
 * Never send names, emails, phone numbers, or contact message content.
 * Set window.ALAHD_GA_MEASUREMENT_ID = 'G-XXXXXXXXXX' before this script to enable GA4.
 */
(() => {
  const client = window.umrahSupabase;
  const GA_ID = String(window.ALAHD_GA_MEASUREMENT_ID || '').trim();
  const SESSION_KEY = 'alahd_analytics_session_v5';
  const SESSION_TIMEOUT = 30 * 60 * 1000;
  const startedAt = Date.now();
  let maxScroll = 0;
  let exitSent = false;
  let queue = [];
  let flushTimer;
  let retryTimer;
  let flushing = false;
  let retryDelay = 1000;
  let missingClientWarned = false;

  const safeText = (value, max = 240) => {
    const text = String(value ?? '').trim();
    if (/\b[^\s@]+@[^\s@]+\.[^\s@]+\b/.test(text)) return '';
    return text.slice(0, max);
  };
  const randomId = () => {
    try { return crypto.randomUUID(); } catch (_) { return `${Date.now()}-${Math.random().toString(36).slice(2)}`; }
  };
  const readSession = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      if (saved?.id && Date.now() - Number(saved.lastSeen || 0) < SESSION_TIMEOUT) {
        saved.lastSeen = Date.now(); localStorage.setItem(SESSION_KEY, JSON.stringify(saved));
        return { id: safeText(saved.id, 128), isNew: false };
      }
    } catch (_) { /* private browsing or blocked storage */ }
    const fresh = { id: randomId(), lastSeen: Date.now() };
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(fresh)); } catch (_) { /* no-op */ }
    return { id: fresh.id, isNew: true };
  };
  const session = readSession();
  const params = new URLSearchParams(location.search);
  const referrer = (() => { try { return new URL(document.referrer).hostname.slice(0, 180); } catch (_) { return ''; } })();
  const refHost = referrer;
  const source = safeText(params.get('utm_source') || (refHost ? refHost : 'direct'), 160);
  const medium = safeText(params.get('utm_medium') || (refHost ? 'referral' : 'direct'), 160);
  const campaign = safeText(params.get('utm_campaign') || '', 160);
  const language = safeText(navigator.language || '', 40);
  const ua = navigator.userAgent || '';
  const deviceType = /iPad/i.test(ua) ? 'iPad' : /iPhone|iPod/i.test(ua) ? 'iPhone' : /Android/i.test(ua) ? (/Mobile/i.test(ua) ? 'Android phone' : 'Android tablet') : /Mobi/i.test(ua) ? 'mobile' : 'desktop';
  const operatingSystem = /Windows/i.test(ua) ? 'Windows' : /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/i.test(ua) ? 'iOS' : /Mac OS/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : 'Other';
  const browser = /Edg\//i.test(ua) ? 'Edge' : /Chrome\//i.test(ua) ? 'Chrome' : /Firefox\//i.test(ua) ? 'Firefox' : /Safari\//i.test(ua) ? 'Safari' : /Opera|OPR\//i.test(ua) ? 'Opera' : 'Other';
  const pagePath = () => {
    const id = params.get('id');
    return `${location.pathname}${id && /^[a-zA-Z0-9_-]{1,120}$/.test(id) ? `?id=${encodeURIComponent(id)}` : ''}`;
  };

  function initGa() {
    if (!/^G-[A-Z0-9]+$/i.test(GA_ID)) return;
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', GA_ID, { send_page_view: false, anonymize_ip: true });
    const script = document.createElement('script');
    script.async = true; script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
    document.head.appendChild(script);
  }
  initGa();

  function currentSection(element) {
    const section = element?.closest?.('section, main, footer');
    return safeText(section?.id || (section?.tagName === 'MAIN' ? 'home' : ''), 120);
  }
  function packageContext(element) {
    const card = element?.closest?.('.package-card');
    if (!card) return {};
    return {
      package_slug: safeText(card.dataset.slug || card.dataset.category || '', 120),
      package_title: safeText(card.querySelector('h3')?.textContent || '', 240),
      package_price: safeText(card.querySelector('.text-3xl')?.textContent || '', 120),
    };
  }
  function gaEvent(name, data) {
    if (typeof window.gtag !== 'function') return;
    const gaData = { ...data };
    delete gaData.event_params;
    window.gtag('event', name, gaData);
  }
  function track(name, data = {}) {
    const allowed = ['session_start','page_view','section_view','scroll_depth','time_on_page','package_view','package_details_click','whatsapp_click','faq_open','cta_click','page_exit'];
    if (!allowed.includes(name)) return;
    const paramsData = data.event_params && typeof data.event_params === 'object' ? data.event_params : {};
    const row = {
      event_name: name,
      session_id: session.id,
      occurred_at: new Date().toISOString(),
      page_path: safeText(pagePath(), 500),
      page_title: safeText(document.title, 300),
      section_name: safeText(data.section_name || currentSection(data.element), 120),
      source, medium, campaign, referrer,
      device_type: deviceType, operating_system: operatingSystem, browser,
      screen_width: Math.min(Math.max(Number(screen.width) || 0, 1), 10000) || null,
      screen_height: Math.min(Math.max(Number(screen.height) || 0, 1), 10000) || null,
      language,
      scroll_percent: [25,50,75,100].includes(Number(data.scroll_percent)) ? Number(data.scroll_percent) : null,
      duration_seconds: Number.isFinite(Number(data.duration_seconds)) ? Math.max(0, Math.min(86400, Math.round(Number(data.duration_seconds)))) : null,
      package_slug: safeText(data.package_slug || '', 120),
      package_title: safeText(data.package_title || '', 240),
      package_price: safeText(data.package_price || '', 120),
      event_params: paramsData,
    };
    queue.push(row);
    gaEvent(name, { section_name: row.section_name, package_slug: row.package_slug, package_title: row.package_title, source, medium, scroll_percent: row.scroll_percent, duration_seconds: row.duration_seconds });
    if (queue.length >= 10) flush();
    else if (!flushing) scheduleFlush(120);
  }
  function scheduleFlush(delay = 120) {
    if (retryTimer) window.clearTimeout(retryTimer);
    retryTimer = window.setTimeout(() => {
      retryTimer = null;
      flush();
    }, delay);
  }

  function flush() {
    if (!queue.length) return;
    if (!client) {
      if (!missingClientWarned) {
        missingClientWarned = true;
        console.warn('Alahd analytics is disabled because the Supabase client did not initialize.');
      }
      return;
    }
    if (flushing) return;

    const batch = queue.splice(0, 10);
    flushing = true;
    void fetch(`${client.supabaseUrl.replace(/\/$/, '')}/functions/v1/track-analytics`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: client.supabaseKey },
      body: JSON.stringify({ events: batch }),
      keepalive: true,
    }).then(async (response) => {
      if (response.ok) {
        retryDelay = 1000;
        return;
      }

      const body = await response.json().catch(() => ({}));
      const retryable = response.status === 429 || response.status >= 500;
      if (retryable) {
        queue.unshift(...batch);
        console.warn('Alahd analytics request will retry:', response.status, body.error || 'server_error');
        retryDelay = Math.min(retryDelay * 2, 30000);
      } else {
        // Permanent client/config errors must be visible and must not poison the queue forever.
        console.error('Alahd analytics event rejected:', response.status, body.error || 'request_rejected');
      }
    }).catch((error) => {
      queue.unshift(...batch);
      console.warn('Alahd analytics network request failed; retry scheduled:', error?.message || 'network_error');
      retryDelay = Math.min(retryDelay * 2, 30000);
    }).finally(() => {
      flushing = false;
      if (queue.length) scheduleFlush(retryDelay);
    });
  }
  window.alahdTrack = track;
  // Pending events already schedule a flush; do not wake the main thread
  // every few seconds when the queue is empty.
  flushTimer = null;

  if (session.isNew) track('session_start', { event_params: { landing_page: safeText(location.pathname, 300) } });
  track('page_view');

  const sectionSeen = new Set();
  const sectionObserver = new IntersectionObserver((entries) => entries.forEach((entry) => {
    if (!entry.isIntersecting || entry.intersectionRatio < .35) return;
    const id = entry.target.id || (entry.target.tagName === 'MAIN' ? 'home' : '');
    if (!id || sectionSeen.has(id)) return;
    sectionSeen.add(id); track('section_view', { section_name: id, event_params: { heading: safeText(entry.target.querySelector('h1,h2')?.textContent || '', 180) } });
  }), { threshold: [.35] });
  document.querySelectorAll('main[id], section[id], footer[id]').forEach((element) => sectionObserver.observe(element));

  const packageSeen = new Set();
  const packageObserver = new IntersectionObserver((entries) => entries.forEach((entry) => {
    if (!entry.isIntersecting || entry.intersectionRatio < .5) return;
    const card = entry.target;
    const key = card.dataset.category || card.querySelector('h3')?.textContent || randomId();
    if (packageSeen.has(key)) return;
    packageSeen.add(key); track('package_view', { element: card, ...packageContext(card) });
  }), { threshold: [.5] });
  document.querySelectorAll('.package-card').forEach((card) => packageObserver.observe(card));

  function updateScroll() {
    const doc = document.documentElement;
    const max = Math.max(1, doc.scrollHeight - window.innerHeight);
    const percent = Math.min(100, Math.round((window.scrollY / max) * 100));
    maxScroll = Math.max(maxScroll, percent);
    [25,50,75,100].forEach((threshold) => {
      const key = `scroll-${threshold}`;
      if (percent >= threshold && !sessionStorage.getItem(key)) { sessionStorage.setItem(key, '1'); track('scroll_depth', { scroll_percent: threshold }); }
    });
  }
  window.addEventListener('scroll', updateScroll, { passive: true });
  [30,60,120,300].forEach((seconds) => window.setTimeout(() => track('time_on_page', { duration_seconds: seconds }), seconds * 1000));

  document.addEventListener('click', (event) => {
    const link = event.target.closest?.('a,button');
    if (!link) return;
    if (link.closest('.faq-item')) {
      const item = link.closest('.faq-item');
      if (!item.classList.contains('active')) track('faq_open', { section_name: 'faq', event_params: { question: safeText(item.querySelector('h3')?.textContent || '', 240) } });
    }
    const href = link.getAttribute('href') || '';
    if (/wa\.me\//i.test(href)) track('whatsapp_click', { element: link, ...packageContext(link), event_params: { label: safeText(link.textContent, 180) } });
    else if (/programs\/\?id=/i.test(href) || link.classList.contains('package-details-link')) track('package_details_click', { element: link, ...packageContext(link), event_params: { href: safeText(href, 300) } });
    else if (link.classList.contains('bg-brandYellow') || link.dataset.cta === 'true') track('cta_click', { element: link, event_params: { label: safeText(link.textContent, 180), href: safeText(href, 300) } });
  }, false);

  function sendExit() {
    if (exitSent) return; exitSent = true;
    track('page_exit', { duration_seconds: Math.round((Date.now() - startedAt) / 1000), scroll_percent: [25,50,75,100].includes(maxScroll) ? maxScroll : (maxScroll >= 75 ? 75 : maxScroll >= 50 ? 50 : maxScroll >= 25 ? 25 : null), event_params: { last_section: safeText([...sectionSeen].pop() || '', 120) } });
    flush();
    if (flushTimer) window.clearTimeout(flushTimer);
    if (retryTimer) window.clearTimeout(retryTimer);
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sendExit(); });
  window.addEventListener('pagehide', sendExit);
})();
