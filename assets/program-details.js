(() => {
  const client = window.umrahSupabase;
  if (!client) return;
  const pathSlug = window.location.pathname.match(/\/programs\/([^/]+)\/?$/)?.[1];
  const slug = new URLSearchParams(window.location.search).get('id') || pathSlug;
  if (!slug) return;

  const text = (id, value) => {
    const node = document.getElementById(id);
    if (node) node.textContent = value || '';
  };
  const setMeta = (selector, value) => {
    const node = document.querySelector(selector);
    if (node) node.setAttribute('content', value);
  };
  const make = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  };

  async function load() {
    const { data: row, error } = await client.from('programs').select('*').eq('slug', slug).eq('is_published', true).maybeSingle();
    if (error || !row) return; // The existing static record remains a fallback.

    const title = `${row.title || 'برنامج العمرة'} | تفاصيل برنامج العمرة | العهد للسياحة`;
    const description = `تعرّف على تفاصيل برنامج ${row.title || 'العمرة'} من العهد للسياحة، بما يشمل مدة الرحلة وخيارات الإقامة والخدمات المتاحة.`;
    const pageUrl = new URL(window.location.href);
    pageUrl.hash = '';
    document.title = title;
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.href = pageUrl.href;
    setMeta('meta[name="description"]', description);
    setMeta('meta[property="og:title"]', title);
    setMeta('meta[property="og:description"]', description);
    setMeta('meta[property="og:url"]', pageUrl.href);
    setMeta('meta[name="twitter:title"]', title);
    setMeta('meta[name="twitter:description"]', description);
    text('breadcrumb-title', row.title);
    text('program-badge', row.badge);
    text('program-title', row.title);
    text('program-price', row.price);
    text('program-price-large', row.price);
    text('program-duration', `رحلة عمرة ${row.duration || ''}`);
    text('program-days', row.days);
    text('program-route', row.route);
    text('program-summary', row.summary);
    text('program-overview', row.overview);
    text('program-airline', row.airline);
    text('program-makkah', row.makkah_hotel);
    text('program-madinah', row.madinah_hotel);

    const image = document.getElementById('program-image');
    let shareImageUrl = new URL('../assets/social-preview.jpg', document.baseURI).href;
    const imageAlt = window.umrahProgramImageAlt(slug, row.image_alt || row.title || 'برنامج العمرة');
    if (image) {
      image.src = window.umrahAssetUrl(row.image_url) || '../assets/kaaba.webp';
      image.alt = imageAlt;
      shareImageUrl = image.src;
    }
    setMeta('meta[property="og:image"]', shareImageUrl);
    setMeta('meta[property="og:image:alt"]', imageAlt);
    setMeta('meta[name="twitter:image"]', shareImageUrl);
    const message = row.whatsapp_message || `أريد الاستفسار عن ${row.title || 'برنامج العمرة'}`;
    const wa = `https://wa.me/201095403624?text=${encodeURIComponent(message)}`;
    ['program-whatsapp', 'program-cta'].forEach((id) => { const link = document.getElementById(id); if (link) link.href = wa; });

    const note = document.getElementById('program-price-note');
    if (note) {
      const extraNote = row.price_note ? ` ${row.price_note}` : '';
      note.textContent = `بيانات البرنامج والسعر تجريبية وغير معتمدة، ولا تمثل عرضًا تجاريًا أو سعرًا صالحًا للحجز أو الدفع.${extraNote}`;
    }
    const serviceList = document.getElementById('program-services');
    if (serviceList) {
      const fragment = document.createDocumentFragment();
      (Array.isArray(row.services) ? row.services : []).forEach((item) => {
        const li = make('li', 'rounded-xl bg-brandBg px-4 py-3 text-sm font-bold');
        const icon = make('i', 'fa-solid fa-check text-brandYellow ml-2');
        li.append(icon, document.createTextNode(String(item)));
        fragment.append(li);
      });
      serviceList.replaceChildren(fragment);
    }

    const { data: others } = await client.from('programs')
      .select('slug,title,badge,duration,price')
      .eq('is_published', true)
      .neq('slug', slug)
      .order('sort_order', { ascending: true })
      .limit(4);
    const suggestions = document.getElementById('program-suggestions');
    if (suggestions && Array.isArray(others)) {
      const fragment = document.createDocumentFragment();
      others.forEach((other) => {
        const link = make('a', 'suggestion-card bg-white rounded-2xl p-5 flex items-center justify-between gap-4');
        link.href = ['basic', 'madinah', 'vip'].includes(other.slug)
          ? `${pathSlug ? '../' : ''}${encodeURIComponent(other.slug)}/`
          : `?id=${encodeURIComponent(other.slug)}`;
        const copy = make('span');
        copy.append(
          make('span', 'block text-xs text-brandYellow font-extrabold mb-1', other.badge || ''),
          make('span', 'font-extrabold', other.title || ''),
          make('span', 'block text-xs text-gray-500 mt-1', `${other.duration || ''}${other.price ? ` · سعر تجريبي: ${other.price}` : ''}`),
        );
        link.append(copy, make('i', 'fa-solid fa-arrow-left text-brandYellow'));
        fragment.append(link);
      });
      suggestions.replaceChildren(fragment);
    }
  }

  load().catch((error) => console.warn('تعذر تحميل تفاصيل البرنامج من قاعدة البيانات.', error));
})();
