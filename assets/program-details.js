(() => {
  const client = window.umrahSupabase;
  if (!client) return;
  const slug = new URLSearchParams(window.location.search).get('id');
  if (!slug) return;

  const text = (id, value) => {
    const node = document.getElementById(id);
    if (node) node.textContent = value || '';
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

    document.title = `${row.title || 'برنامج العمرة'} | تسهيل العمرة`;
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
    if (image) {
      image.src = window.umrahAssetUrl(row.image_url) || '../assets/kaaba.jpg';
      image.alt = row.image_alt || row.title || 'برنامج العمرة';
    }
    const message = row.whatsapp_message || `أريد الاستفسار عن ${row.title || 'برنامج العمرة'}`;
    const wa = `https://wa.me/201012345678?text=${encodeURIComponent(message)}`;
    ['program-whatsapp', 'program-cta'].forEach((id) => { const link = document.getElementById(id); if (link) link.href = wa; });

    const note = document.getElementById('program-price-large')?.parentElement?.querySelector('p.text-gray-400');
    if (note && row.price_note) note.textContent = row.price_note;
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
        link.href = `?id=${encodeURIComponent(other.slug)}`;
        const copy = make('span');
        copy.append(
          make('span', 'block text-xs text-brandYellow font-extrabold mb-1', other.badge || ''),
          make('span', 'font-extrabold', other.title || ''),
          make('span', 'block text-xs text-gray-500 mt-1', `${other.duration || ''}${other.price ? ` · ${other.price}` : ''}`),
        );
        link.append(copy, make('i', 'fa-solid fa-arrow-left text-brandYellow'));
        fragment.append(link);
      });
      suggestions.replaceChildren(fragment);
    }
  }

  load().catch((error) => console.warn('تعذر تحميل تفاصيل البرنامج من قاعدة البيانات.', error));
})();
