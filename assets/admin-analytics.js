(() => {
  const fmt = new Intl.NumberFormat('ar-EG');
  const pct = (value) => `${Number(value || 0).toFixed(1)}%`;
  const safe = (value) => String(value || '').trim() || 'غير محدد';
  let client;
  let chart;
  let initialized = false;

  const $ = (id) => document.getElementById(id);
  const setText = (id, value) => { const node = $(id); if (node) node.textContent = value; };
  const rangeDates = () => {
    const value = $('analytics-range')?.value || '30';
    const to = new Date();
    const from = new Date(to);
    if (value !== 'all') from.setDate(from.getDate() - Number(value));
    return { value, from: value === 'all' ? null : from.toISOString(), to: to.toISOString() };
  };
  const dateKey = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date(iso));
  const eventParam = (row, key) => row.event_params && typeof row.event_params === 'object' ? row.event_params[key] : '';
  const groupCount = (rows, keyFn) => {
    const map = new Map();
    rows.forEach((row) => { const key = safe(keyFn(row)); map.set(key, (map.get(key) || 0) + 1); });
    return [...map.entries()].sort((a,b) => b[1] - a[1]);
  };
  const uniqueSessions = (rows) => new Set(rows.map((row) => row.session_id).filter(Boolean));

  function renderList(id, entries, label = (key) => key, limit = 6) {
    const node = $(id); if (!node) return;
    node.replaceChildren();
    if (!entries.length) { node.innerHTML = '<li class="analytics-empty">لا توجد بيانات كافية بعد</li>'; return; }
    entries.slice(0, limit).forEach(([key, value]) => {
      const li = document.createElement('li');
      li.innerHTML = `<span>${label(key)}</span><strong>${fmt.format(value)}</strong>`;
      node.appendChild(li);
    });
  }

  function renderChart(rows) {
    const canvas = $('analytics-trend-chart');
    if (!canvas || !window.Chart) return;
    const daily = new Map();
    rows.filter((row) => row.event_name === 'session_start' || row.event_name === 'page_view').forEach((row) => {
      const day = dateKey(row.occurred_at);
      if (!daily.has(day)) daily.set(day, new Set());
      daily.get(day).add(row.session_id);
    });
    const days = [...daily.keys()].sort();
    if (chart) chart.destroy();
    chart = new Chart(canvas, {
      type: 'line',
      data: { labels: days.length ? days : ['لا بيانات'], datasets: [{ label: 'الجلسات', data: days.map((day) => daily.get(day).size), borderColor: '#d58a12', backgroundColor: 'rgba(245,166,35,.16)', fill: true, tension: .35, pointRadius: 3, pointBackgroundColor: '#171717' }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } }, x: { grid: { display: false }, ticks: { maxTicksLimit: 8 } } } }
    });
  }

  function render(rows) {
    const sessions = uniqueSessions(rows);
    const exits = rows.filter((row) => row.event_name === 'page_exit');
    const wa = rows.filter((row) => row.event_name === 'whatsapp_click').length;
    const details = rows.filter((row) => row.event_name === 'package_details_click').length;
    const avgDuration = exits.length ? exits.reduce((sum, row) => sum + Number(row.duration_seconds || 0), 0) / exits.length : 0;
    const maxScrollBySession = new Map();
    rows.forEach((row) => {
      if (!row.scroll_percent) return;
      maxScrollBySession.set(row.session_id, Math.max(maxScrollBySession.get(row.session_id) || 0, Number(row.scroll_percent)));
    });
    const avgScroll = maxScrollBySession.size ? [...maxScrollBySession.values()].reduce((a,b) => a+b, 0) / maxScrollBySession.size : 0;
    setText('metric-sessions', fmt.format(sessions.size));
    setText('metric-pageviews', fmt.format(rows.filter((row) => row.event_name === 'page_view').length));
    setText('metric-whatsapp', fmt.format(wa));
    setText('metric-details', fmt.format(details));
    setText('metric-duration', avgDuration ? `${Math.round(avgDuration)}ث` : '—');
    setText('metric-scroll', avgScroll ? pct(avgScroll) : '—');
    setText('metric-conversion', sessions.size ? pct((wa / sessions.size) * 100) : '—');
    setText('analytics-record-count', `${fmt.format(rows.length)} حدث`);
    setText('funnel-sessions', fmt.format(sessions.size));
    setText('funnel-package', fmt.format(rows.filter((row) => row.event_name === 'package_view').length));
    setText('funnel-details', fmt.format(details));
    setText('funnel-whatsapp', fmt.format(wa));

    renderChart(rows);
    renderList('analytics-sources', groupCount(rows.filter((r) => r.event_name === 'session_start' || r.event_name === 'page_view'), (r) => r.source));
    renderList('analytics-sections', groupCount(rows.filter((r) => r.event_name === 'section_view'), (r) => r.section_name));
    renderList('analytics-devices', groupCount(rows.filter((r) => r.event_name === 'session_start' || r.event_name === 'page_view'), (r) => r.device_type));
    renderList('analytics-packages', groupCount(rows.filter((r) => ['package_view','package_details_click','whatsapp_click'].includes(r.event_name)), (r) => r.package_title || r.package_slug), 8);
    renderList('analytics-faqs', groupCount(rows.filter((r) => r.event_name === 'faq_open'), (r) => eventParam(r, 'question')));
    renderList('analytics-scroll', groupCount(rows.filter((r) => r.event_name === 'scroll_depth'), (r) => `${r.scroll_percent}%`), 4);

    const eventMap = groupCount(rows, (r) => r.event_name);
    renderList('analytics-events', eventMap, (key) => ({ session_start:'بداية جلسة', page_view:'مشاهدة صفحة', section_view:'مشاهدة قسم', scroll_depth:'عمق تمرير', time_on_page:'وقت على الصفحة', package_view:'مشاهدة باقة', package_details_click:'تفاصيل باقة', whatsapp_click:'ضغط واتساب', faq_open:'فتح سؤال', cta_click:'ضغط CTA', page_exit:'خروج' }[key] || key), 12);
  }

  async function load() {
    if (!client) return;
    const button = $('analytics-refresh');
    if (button) button.disabled = true;
    setText('analytics-status', 'جارٍ تحديث البيانات…');
    const { from, to, value } = rangeDates();
    let query = client.from('site_analytics_events')
      .select('event_name,session_id,occurred_at,section_name,source,medium,device_type,operating_system,browser,scroll_percent,duration_seconds,package_slug,package_title,package_price,event_params')
      .order('occurred_at', { ascending: true })
      .limit(5000);
    if (from) query = query.gte('occurred_at', from);
    if (to) query = query.lte('occurred_at', to);
    const { data, error } = await query;
    if (error) { setText('analytics-status', `تعذر تحميل التحليلات: ${error.message}`); if (button) button.disabled = false; return; }
    render(data || []);
    setText('analytics-status', value === 'all' ? 'كل البيانات المتاحة' : `آخر ${value} يومًا`);
    if (button) button.disabled = false;
  }

  window.initAnalyticsDashboard = (supabaseClient) => {
    client = supabaseClient;
    if (initialized) return load();
    initialized = true;
    $('analytics-refresh')?.addEventListener('click', load);
    $('analytics-range')?.addEventListener('change', load);
    load();
  };
})();
