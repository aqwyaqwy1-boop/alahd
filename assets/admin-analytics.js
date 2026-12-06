(() => {
  const fmt = new Intl.NumberFormat('ar-EG');
  const pct = (value) => `${Number(value || 0).toFixed(1)}%`;
  const safe = (value) => String(value || '').trim() || 'غير محدد';
  const html = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
  const sourceName = (value) => { const v=String(value||'').toLowerCase(); if(v==='direct')return 'مباشر'; if(/google|bing|yahoo|duckduckgo/.test(v))return /google/.test(v)?'Google':/bing/.test(v)?'Bing':/yahoo/.test(v)?'Yahoo':'بحث'; if(/facebook|fb\.com/.test(v))return 'Facebook'; if(/instagram/.test(v))return 'Instagram'; if(/tiktok/.test(v))return 'TikTok'; if(/youtube/.test(v))return 'YouTube'; return safe(value); };
  const mediumName = (source, medium) => { const m=String(medium||'').toLowerCase(); if(['cpc','ppc','paid','paid_social','ads','ad'].includes(m))return 'إعلان ممول'; if(['organic','seo'].includes(m)||(/google|bing|yahoo|duckduckgo/i.test(String(source||''))&&m==='referral'))return 'بحث طبيعي'; if(['social','social-media','social_media'].includes(m)||/facebook|instagram|tiktok/i.test(String(source||'')))return 'منشور اجتماعي'; if(m==='direct')return 'دون إحالة خارجية'; return m==='referral'?'إحالة خارجية':safe(medium); };
  const eventNames = { session_start:'بداية الزيارة', page_view:'مشاهدة صفحة', section_view:'مشاهدة قسم', scroll_depth:'عمق تمرير', time_on_page:'وقت على الصفحة', package_view:'مشاهدة باقة', package_details_click:'فتح تفاصيل باقة', whatsapp_click:'محاولة تواصل واتساب', faq_open:'فتح سؤال شائع', cta_click:'ضغط زر تواصل', page_exit:'نهاية الصفحة' };
  const TEST_MARKERS = new Set(['qa-check','test','qa-test','test-traffic']);
  const PAGE_SIZE = 1000;
  const EVENT_COLUMNS = 'event_name,session_id,occurred_at,page_path,page_title,section_name,source,medium,campaign,referrer,device_type,operating_system,browser,language,screen_width,screen_height,scroll_percent,duration_seconds,package_slug,package_title,package_price,event_params,ip_address,country';
  let client;
  let chart;
  let initialized = false;
  let loadGeneration = 0;
  let sessionIndex = new Map();
  const $ = (id) => document.getElementById(id);
  const setText = (id, value) => { const node = $(id); if (node) node.textContent = value; };
  const eventParam = (row, key) => row.event_params && typeof row.event_params === 'object' ? row.event_params[key] : '';
  const dateKey = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date(iso));
  const dateTime = (iso) => iso ? new Intl.DateTimeFormat('ar-EG', { dateStyle:'medium', timeStyle:'short', hour12:false, timeZone:'Africa/Cairo' }).format(new Date(iso)) : 'غير محدد';
  const timeOnly = (iso) => iso ? new Intl.DateTimeFormat('ar-EG', { timeStyle:'medium', hour12:false, timeZone:'Africa/Cairo' }).format(new Date(iso)) : '—';
  const groupCount = (rows, keyFn) => { const map = new Map(); rows.forEach((row) => { const key = safe(keyFn(row)); map.set(key, (map.get(key) || 0) + 1); }); return [...map.entries()].sort((a,b) => b[1] - a[1]); };
  const uniqueSessions = (rows) => new Set(rows.map((row) => row.session_id).filter(Boolean));
  const isTestMarker = (value) => TEST_MARKERS.has(String(value || '').trim().toLowerCase());
  const isTestRow = (row) => [row.source,row.medium,row.campaign].some(isTestMarker);

  function buildSessions(rows) {
    const map = new Map();
    rows.forEach((row) => {
      if (!row.session_id) return;
      if (!map.has(row.session_id)) map.set(row.session_id, { id:row.session_id, events:[], pages:new Set(), sections:new Set(), packages:new Set(), first:row.occurred_at, last:row.occurred_at, source:row.source, medium:row.medium, device:row.device_type, os:row.operating_system, browser:row.browser, language:row.language, referrer:row.referrer, ip:row.ip_address, country:row.country, maxScroll:0, hasScroll:false, duration:0, hasSessionStart:false, exitPage:'—', outcome:'تصفح فقط' });
      const s = map.get(row.session_id); s.events.push(row); s.first = new Date(row.occurred_at) < new Date(s.first) ? row.occurred_at : s.first; s.last = new Date(row.occurred_at) > new Date(s.last) ? row.occurred_at : s.last;
      if (row.event_name === 'session_start') s.hasSessionStart = true;
      if (row.ip_address) s.ip = row.ip_address; if (row.country) s.country = row.country;
      if (row.page_path) s.pages.add(row.page_path.split('?')[0]); if (row.section_name) s.sections.add(row.section_name); if (row.package_title || row.package_slug) s.packages.add(row.package_title || row.package_slug);
      if (row.event_name === 'scroll_depth' && row.scroll_percent !== null && row.scroll_percent !== undefined && Number.isFinite(Number(row.scroll_percent))) { s.hasScroll = true; s.maxScroll = Math.max(s.maxScroll, Number(row.scroll_percent)); }
      if (row.event_name === 'page_exit') { s.duration = Number(row.duration_seconds || 0); s.exitPage = row.page_path || 'غير محدد'; }
      if (row.event_name === 'whatsapp_click') { s.outcome = 'ضغط رابط واتساب'; s.whatsapp = (s.whatsapp || 0) + 1; }
      if (row.event_name === 'package_details_click') { s.outcome = s.outcome === 'ضغط رابط واتساب' ? s.outcome : 'اهتمام بباقة'; }
    });
    sessionIndex = map; return [...map.values()].sort((a,b) => new Date(b.last) - new Date(a.last));
  }

  function renderList(id, entries, label = (key) => key, limit = 6) { const labelFn = typeof label === 'function' ? label : (key) => key; const node = $(id); if (!node) return; node.replaceChildren(); if (!entries.length) { node.innerHTML = '<li class="analytics-empty">لا توجد بيانات كافية بعد</li>'; return; } entries.slice(0,limit).forEach(([key,value]) => { const li=document.createElement('li'); li.innerHTML=`<span>${html(labelFn(key))}</span><strong>${fmt.format(value)}</strong>`; node.appendChild(li); }); }

  function renderChart(rows) {
    const canvas = $('analytics-trend-chart'); if (!canvas || !window.Chart) return;
    const daily = new Map(); rows.filter((r) => r.session_id && (r.event_name === 'session_start' || r.event_name === 'page_view')).forEach((r) => { const day=dateKey(r.occurred_at); if(!daily.has(day)) daily.set(day,new Set()); daily.get(day).add(r.session_id); });
    const days=[...daily.keys()].sort(); if(chart) chart.destroy();
    chart=new Chart(canvas,{type:'line',data:{labels:days.length?days:['لا بيانات'],datasets:[{label:'جلسات فريدة مرصودة',data:days.map((d)=>daily.get(d).size),borderColor:'#f0b84b',backgroundColor:'rgba(240,184,75,.15)',fill:true,tension:.38,pointRadius:3,pointBackgroundColor:'#f0b84b'}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{y:{beginAtZero:true,ticks:{precision:0,color:'#aab4c3'},grid:{color:'rgba(255,255,255,.08)'}},x:{grid:{display:false},ticks:{maxTicksLimit:8,color:'#aab4c3'}}}}});
  }

  function renderSessionDetail(sessionId) {
    const panel=$('analytics-session-detail'); if(!panel) return; const s=sessionIndex.get(sessionId); if(!s) return;
    panel.classList.add('has-session');
    setText('detail-session-id', `ملف زيارة ${s.id.slice(0,8).toUpperCase()}`); setText('detail-session-full', s.id); setText('detail-start', dateTime(s.first)); setText('detail-end', dateTime(s.last)); setText('detail-source', `${sourceName(s.source)} · ${mediumName(s.source,s.medium)}`); setText('detail-ip', s.ip || 'غير متاح'); setText('detail-country', s.country || 'غير متاح'); setText('detail-device', `${safe(s.device)} · ${safe(s.os)}`); setText('detail-browser', safe(s.browser)); setText('detail-pages', `${fmt.format(s.pages.size)} صفحة · ${s.hasScroll ? `${fmt.format(s.maxScroll)}% أقصى تمرير مرصود` : 'لا يوجد قياس تمرير'}`); setText('detail-outcome', s.outcome); setText('detail-referrer', s.referrer || 'دخول مباشر');
    const timeline=$('analytics-timeline'); timeline.replaceChildren();
    s.events.sort((a,b)=>new Date(a.occurred_at)-new Date(b.occurred_at)).forEach((row)=>{ const li=document.createElement('li'); const context=row.package_title||row.section_name||row.page_path||''; li.innerHTML=`<time>${html(timeOnly(row.occurred_at))}</time><div><strong>${html(eventNames[row.event_name]||row.event_name)}</strong><span>${html(safe(context))}</span></div>`; timeline.appendChild(li); });
  }

  function renderSessions(sessions) {
    const body=$('analytics-sessions'); if(!body) return; body.replaceChildren(); const term=($('session-search')?.value||'').toLowerCase().trim(); const filter=$('session-filter')?.value||'all';
    const filtered=sessions.filter((s)=>{ const hay=[s.id,s.source,s.device,s.os,s.browser,s.ip,s.country,s.outcome,[...s.packages].join(' ')].join(' ').toLowerCase(); const matchesTerm=!term||hay.includes(term); const matchesFilter=filter==='all'||(filter==='whatsapp'&&s.whatsapp)||(filter==='package'&&s.packages.size)||(filter==='exit'&&s.exitPage!=='—'); return matchesTerm&&matchesFilter; });
    const shown=Math.min(filtered.length,80); setText('session-count-label', filtered.length>80 ? `يعرض أول ${fmt.format(shown)} من ${fmt.format(filtered.length)} ملف زيارة مطابق` : `${fmt.format(filtered.length)} ملف زيارة مطابق`);
    if(!filtered.length){body.innerHTML='<tr><td colspan="7" class="table-empty">لا توجد زيارات مطابقة للفلاتر الحالية</td></tr>'; return;}
    filtered.slice(0,80).forEach((s,i)=>{ const tr=document.createElement('tr'); tr.tabIndex=0; tr.dataset.sessionId=s.id; tr.innerHTML=`<td><strong>#${String(i+1).padStart(2,'0')}</strong><small>${html(s.id.slice(0,10))}</small></td><td><strong>${html(timeOnly(s.last))}</strong><small>${html(dateKey(s.last))} · آخر نشاط · بدأت ${html(timeOnly(s.first))}</small></td><td>${html(sourceName(s.source))}<small>${html(mediumName(s.source,s.medium))}</small></td><td dir="ltr">${html(s.ip||'غير متاح')}<small dir="rtl">${html(s.country||'البلد غير متاح أو غير موجود في البيانات')}</small></td><td>${html(safe(s.device))}<small>${html(safe(s.os))} · ${html(safe(s.browser))}</small></td><td>${s.packages.size?html([...s.packages].slice(0,1).join('')):'—'}<small>${fmt.format(s.events.length)} أحداث · ${fmt.format(s.sections.size)} أقسام · ${fmt.format(s.pages.size)} صفحات</small></td><td><span class="status-pill ${s.outcome==='ضغط رابط واتساب'?'hot':''}">${html(s.outcome)}</span><small><button class="inspect-session" type="button">فحص الملف <i class="fa-solid fa-arrow-left"></i></button></small></td>`; body.appendChild(tr); });
    body.querySelectorAll('tr[data-session-id]').forEach((row)=>{ row.addEventListener('click',()=>renderSessionDetail(row.dataset.sessionId)); row.querySelector('button')?.addEventListener('click',(e)=>{e.stopPropagation();renderSessionDetail(row.dataset.sessionId);}); });
  }

  function render(rows) {
    const testSessionIds = new Set(rows.filter(isTestRow).map((row) => row.session_id).filter(Boolean));
    const includeTests = Boolean($('include-test-traffic')?.checked);
    const selectedRows = includeTests ? rows : rows.filter((row) => row.session_id ? !testSessionIds.has(row.session_id) : !isTestRow(row));
    const excludedUnlinkedTests = includeTests ? 0 : rows.filter((row) => !row.session_id && isTestRow(row)).length;
    const sessions = buildSessions(selectedRows);
    // A session is observable as soon as any event arrives. Older client sessions
    // may lack session_start, so never hide them from the primary visit count.
    const observedIds = uniqueSessions(selectedRows);
    const firstEventBySession = new Map();
    selectedRows.forEach((row) => {
      if (row.session_id && !firstEventBySession.has(row.session_id)) firstEventBySession.set(row.session_id, row);
    });
    const observedSessionRows = [...firstEventBySession.values()];
    const eventCount = (name) => selectedRows.filter((row) => row.event_name === name).length;
    const stageSessions = (name) => new Set(selectedRows.filter((row) => row.event_name === name && observedIds.has(row.session_id)).map((row) => row.session_id));
    const stageText = (ids) => `${fmt.format(ids.size)} · ${observedIds.size ? pct(ids.size / observedIds.size * 100) : '—'}`;
    const exits = selectedRows.filter((row) => row.event_name === 'page_exit' && row.duration_seconds !== null && row.duration_seconds !== undefined && Number.isFinite(Number(row.duration_seconds)));
    const avgPageTime = exits.length ? exits.reduce((sum,row) => sum + Number(row.duration_seconds || 0),0) / exits.length : null;
    const sessionList = [...sessionIndex.values()];
    const scrollSessions = sessionList.filter((session) => session.hasScroll);
    const avgScroll = scrollSessions.length ? scrollSessions.reduce((sum,session) => sum + session.maxScroll,0) / scrollSessions.length : null;
    const whatsappSessions = stageSessions('whatsapp_click');

    setText('metric-sessions', fmt.format(observedIds.size));
    setText('metric-pageviews', fmt.format(eventCount('page_view')));
    setText('metric-whatsapp', fmt.format(eventCount('whatsapp_click')));
    setText('metric-details', fmt.format(eventCount('package_details_click')));
    setText('metric-duration', avgPageTime !== null ? `${Math.round(avgPageTime)}ث` : '—');
    setText('metric-scroll', avgScroll !== null ? pct(avgScroll) : '—');
    setText('metric-conversion', observedIds.size ? pct(whatsappSessions.size / observedIds.size * 100) : '—');
    setText('analytics-record-count', `${fmt.format(selectedRows.length)} حدث محمّل بالكامل`);
    setText('funnel-sessions', stageText(observedIds));
    setText('funnel-package', stageText(stageSessions('package_view')));
    setText('funnel-details', stageText(stageSessions('package_details_click')));
    setText('funnel-whatsapp', stageText(whatsappSessions));
    setText('analytics-quality-summary', includeTests
      ? `يتضمن العرض ${fmt.format(testSessionIds.size)} جلسة موسومة للاختبار${excludedUnlinkedTests ? ` و${fmt.format(excludedUnlinkedTests)} حدثًا موسومًا بلا معرّف جلسة` : ''}.`
      : `استُبعدت ${fmt.format(testSessionIds.size)} جلسة موسومة للاختبار${excludedUnlinkedTests ? ` و${fmt.format(excludedUnlinkedTests)} حدثًا موسومًا بلا معرّف جلسة` : ''} من المؤشرات؛ يمكن إظهارها من الخيار أعلاه.`);

    const countryBySession = new Map();
    sessionList.forEach((session) => {
      const country = String(session.country || '').trim();
      if (country) countryBySession.set(session.id, country);
    });
    const countryCounts = new Map();
    countryBySession.forEach((country) => countryCounts.set(country, (countryCounts.get(country) || 0) + 1));
    const detected = countryBySession.size;
    const missing = Math.max(0, observedIds.size - detected);
    setText('metric-countries', fmt.format(countryCounts.size));
    setText('country-known', fmt.format(detected));
    setText('country-missing', fmt.format(missing));
    setText('country-coverage', observedIds.size ? pct(detected / observedIds.size * 100) : '—');
    renderList('analytics-countries', [...countryCounts.entries()].sort((a,b) => b[1] - a[1]), (country) => country, 12);

    renderChart(selectedRows);
    renderSessions(sessions);
    renderList('analytics-sources',groupCount(observedSessionRows,(row)=>sourceName(row.source)));
    renderList('analytics-sections',groupCount(selectedRows.filter((row)=>row.event_name==='section_view'),(row)=>row.section_name));
    renderList('analytics-devices',groupCount(observedSessionRows,(row)=>row.device_type));
    renderList('analytics-packages',groupCount(selectedRows.filter((row)=>['package_view','package_details_click','whatsapp_click'].includes(row.event_name)),(row)=>row.package_title||row.package_slug),8);
    renderList('analytics-faqs',groupCount(selectedRows.filter((row)=>row.event_name==='faq_open'),(row)=>eventParam(row,'question')));
    renderList('analytics-events',groupCount(selectedRows,(row)=>row.event_name),(key)=>eventNames[key]||key,12);
    renderList('analytics-scroll',groupCount(selectedRows.filter((row)=>row.event_name==='scroll_depth' && row.scroll_percent !== null && row.scroll_percent !== undefined && Number.isFinite(Number(row.scroll_percent))),(row)=>`${row.scroll_percent}%`),(key)=>key,4);
  }

  async function fetchAllEvents(value, from, to, generation) {
    const rows=[]; let offset=0; let totalCount=null;
    while (true) {
      let query = offset === 0
        ? client.from('site_analytics_events').select(EVENT_COLUMNS,{count:'exact'})
        : client.from('site_analytics_events').select(EVENT_COLUMNS);
      query=query.order('occurred_at',{ascending:true}).order('session_id',{ascending:true}).range(offset,offset+PAGE_SIZE-1);
      if(value!=='all') query=query.gte('occurred_at',from.toISOString());
      query=query.lte('occurred_at',to.toISOString());
      const {data,error,count}=await query;
      if(generation!==loadGeneration)return null;
      if(error)throw error;
      const page=data||[];
      if(offset===0) {
        totalCount=count;
        if(!Number.isInteger(totalCount))throw new Error('تعذر التحقق من عدد أحداث الفترة، لذلك لم تُعرض مؤشرات قد تكون ناقصة.');
      }
      if(!page.length && rows.length<totalCount)throw new Error('انقطع تحميل صفحات الأحداث قبل اكتمالها؛ استخدم زر التحديث لإعادة المحاولة.');
      rows.push(...page);
      if(rows.length>totalCount)throw new Error('تغير عدد الأحداث أثناء التحميل؛ أعد التحديث للحصول على قراءة متسقة.');
      if(rows.length>=totalCount)break;
      if(!page.length)throw new Error('تعذر الوصول إلى بقية أحداث الفترة.');
      offset=rows.length;
      setText('analytics-status',`جارٍ تحميل البيانات… ${fmt.format(rows.length)} من ${fmt.format(totalCount)} حدث`);
    }
    return rows;
  }

  function clearDashboard() {
    ['metric-sessions','metric-pageviews','metric-whatsapp','metric-details','metric-duration','metric-scroll','metric-conversion','metric-countries','country-known','country-missing','country-coverage','funnel-sessions','funnel-package','funnel-details','funnel-whatsapp'].forEach((id)=>setText(id,'—'));
    setText('analytics-record-count','جارٍ تحميل البيانات…'); setText('analytics-quality-summary',''); setText('session-count-label','جارٍ تحميل ملفات الزيارات…');
    ['analytics-countries','analytics-sources','analytics-sections','analytics-devices','analytics-packages','analytics-faqs','analytics-events','analytics-scroll'].forEach((id)=>{ const node=$(id); if(node){node.replaceChildren();const li=document.createElement('li');li.className='analytics-empty';li.textContent='جارٍ التحميل…';node.appendChild(li);} });
    const body=$('analytics-sessions'); if(body)body.innerHTML='<tr><td colspan="7" class="table-empty">جارٍ تحميل ملفات الزيارات…</td></tr>';
    $('analytics-session-detail')?.classList.remove('has-session'); sessionIndex=new Map();
    if(chart){chart.destroy();chart=null;}
  }

  let loading = false;
  async function load() {
    if(!client || loading)return;
    loading = true;
    const generation=++loadGeneration;
    const button=$('analytics-refresh'); if(button)button.disabled=true; clearDashboard(); setText('analytics-status','جارٍ تحميل البيانات…');
    const value=$('analytics-range')?.value||'30',to=new Date(),from=new Date(to.getTime()-Number(value)*24*60*60*1000);
    try {
      const rows=await fetchAllEvents(value,from,to,generation);
      if(generation!==loadGeneration||!rows)return;
      render(rows);
      const period=value==='all'?'كل الفترة':`آخر ${value} يومًا`;
      setText('analytics-status',`${period} · ${fmt.format(rows.length)} حدث كامل · الأوقات المعروضة بتوقيت القاهرة`);
    } catch(error) {
      if(generation===loadGeneration)setText('analytics-status',`تعذر تحميل قراءة مكتملة: ${error?.message||'خطأ غير معروف'}`);
    } finally {
      if(generation===loadGeneration) {
        loading = false;
        if(button)button.disabled=false;
      }
    }
  }

  window.initAnalyticsDashboard=(supabaseClient)=>{
    client=supabaseClient;
    if(initialized)return;
    initialized=true;
    $('analytics-refresh')?.addEventListener('click',load);
    $('analytics-range')?.addEventListener('change',load);
    $('session-search')?.addEventListener('input',()=>renderSessions([...sessionIndex.values()]));
    $('session-filter')?.addEventListener('change',()=>renderSessions([...sessionIndex.values()]));
    $('include-test-traffic')?.addEventListener('change',load);
    load();
    // Keep the admin view current without requiring a manual refresh.
    window.setInterval(() => {
      if (!document.hidden) load();
    }, 30000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) load();
    });
  };
})();
