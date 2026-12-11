(() => {
  const client = window.umrahSupabase;
  const grid = document.getElementById('package-grid');
  if (!client || !grid) return;
  const staticProgramSlugs = new Set(['basic', 'madinah', 'vip']);

  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function renderProgram(row, index) {
    const article = make('article', 'pricing-card package-card');
    article.dataset.category = row.category || 'other';
    article.dataset.aos = 'fade-up';
    article.dataset.aosDelay = String((index + 1) * 100);

    const imageWrap = make('div', 'h-48 w-full overflow-hidden relative');
    const badge = make('span', 'absolute top-4 right-4 z-10 rounded-full package-badge text-xs font-bold px-3 py-1', row.badge || 'برنامج عمرة');
    const image = make('img', 'w-full h-full object-cover');
    image.src = window.umrahAssetUrl(row.image_url) || 'assets/kaaba.webp';
    image.alt = window.umrahProgramImageAlt(row.slug, row.image_alt || row.title || 'برنامج عمرة');
    image.loading = 'lazy';
    imageWrap.append(badge, image);

    const content = make('div', 'p-6 flex flex-col text-center');
    content.append(
      make('p', 'text-sm text-gray-500 font-bold mb-2', row.duration || ''),
      make('h3', 'text-2xl font-extrabold text-brandDark mb-3', row.title || ''),
      make('p', 'text-gray-600 text-sm leading-relaxed mb-4', row.summary || ''),
    );

    const meta = [row.makkah_hotel && `فندق مكة المكرمة: ${row.makkah_hotel}`, row.madinah_hotel && `فندق المدينة المنورة: ${row.madinah_hotel}`, row.route && `الانتقال والمسار: ${row.route}`].filter(Boolean);
    meta.forEach((line) => content.append(make('div', 'package-meta py-3 text-sm text-gray-600', line)));

    const price = make('div', 'flex flex-col items-center gap-1 my-5');
    price.append(make('span', 'text-xs font-extrabold text-red-700', 'سعر تجريبي — غير معتمد'));
    const cardPrice = String(row.price || 'يُحدد عند الاستفسار').replace(/\s*(ج\.?\s*م\.?|جنيه(?:اً|ا)?|EGP)$/i, '').trim();
    const amount = make('div', 'flex justify-center items-end gap-2');
    amount.append(make('span', 'text-3xl font-extrabold text-brandDark', cardPrice));
    amount.append(make('span', 'text-sm text-gray-500 font-bold mb-1', 'ج.م'));
    price.append(amount);

    const actions = make('div', 'grid grid-cols-2 gap-2');
    const details = make('a', 'package-details-link block w-full py-3 rounded-xl font-bold text-sm', 'تفاصيل البرنامج');
    details.href = staticProgramSlugs.has(row.slug)
      ? `programs/${encodeURIComponent(row.slug)}/`
      : `programs/?id=${encodeURIComponent(row.slug)}`;
    const enquiry = make('a', 'flex items-center justify-center gap-1 rounded-xl border border-gray-200 bg-white py-3 text-sm font-bold text-brandDark hover:border-brandYellow transition', 'استفسار');
    enquiry.href = `https://wa.me/201095403624?text=${encodeURIComponent(row.whatsapp_message || `أريد الاستفسار عن ${row.title || 'برنامج العمرة'}`)}`;
    enquiry.target = '_blank';
    enquiry.rel = 'noopener noreferrer';
    const icon = document.createElement('i');
    icon.className = 'fa-brands fa-whatsapp text-lg text-green-600 ml-1';
    enquiry.prepend(icon);
    actions.append(details, enquiry);
    content.append(price, actions);
    article.append(imageWrap, content);
    return article;
  }

  async function load() {
    const { data, error } = await client
      .from('programs')
      .select('slug,title,badge,duration,price,image_url,image_alt,summary,route,makkah_hotel,madinah_hotel,whatsapp_message,is_published,sort_order,category')
      .eq('is_published', true)
      .order('sort_order', { ascending: true })
      .order('title', { ascending: true });
    if (error || !Array.isArray(data) || data.length === 0) return;

    const fragment = document.createDocumentFragment();
    data.forEach((row, index) => fragment.append(renderProgram(row, index)));
    grid.replaceChildren(fragment);
    document.querySelectorAll('.package-filter').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.textContent.trim() === 'الكل'));
    });
  }

  load().catch((error) => console.warn('تعذر تحميل برامج العمرة؛ ستظهر النسخة المحلية.', error));
})();
