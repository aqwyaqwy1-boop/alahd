(() => {
  const fmt = new Intl.NumberFormat('ar-EG');
  const pct = (value) => `${Number(value || 0).toFixed(1)}%`;
  const safe = (value) => String(value || '').trim() || 'غير محدد';
  const html = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
  const sourceName = (value) => { const v=String(value||'').toLowerCase(); if(v==='direct')return 'مباشر'; if(/google|bing|yahoo|duckduckgo/.test(v))return /google/.test(v)?'Google':/bing/.test(v)?'Bing':/yahoo/.test(v)?'Yahoo':'بحث'; if(/facebook|fb\.com/.test(v))return 'Facebook'; if(/instagram/.test(v))return 'Instagram'; if(/tiktok/.test(v))return 'TikTok'; if(/youtube/.test(v))return 'YouTube'; return safe(value); };
  const mediumName = (source, medium) => { const m=String(medium||'').toLowerCase(); if(['cpc','ppc','paid','paid_social','ads','ad'].includes(m))return 'إعلان ممول'; if(['organic','seo'].includes(m)||(/google|bing|yahoo|duckduckgo/i.test(String(source||''))&&m==='referral'))return 'بحث طبيعي'; if(['social','social-media','social_media'].includes(m)||/facebook|instagram|tiktok/i.test(String(source||'')))return 'منشور اجتماعي'; if(m==='direct')return 'دون إحالة خارجية'; return m==='referral'?'إحالة خارجية':safe(medium); };
  const eventNames = { session_start:'بداية الزيارة', page_view:'مشاهدة صفحة', section_view:'مشاهدة قسم', scroll_depth:'عمق تمرير', time_on_page:'وقت على الصفحة', package_view:'مشاهدة باقة', package_details_click:'فتح تفاصيل باقة', whatsapp_click:'محاولة تواصل واتساب', faq_open:'فتح سؤال شائع', cta_click:'ضغط زر تواصل', page_exit:'نهاية الزيارة' };
  let client;
  let chart;
  let initialized = false;
  let lastRows = [];
  let sessionIndex = new Map();
  const $ = (id) => document.getElementById(id);
  const setText = (id, value) => { const node = $(id); if (node) node.textContent = value; };
  const eventParam = (row, key) => row.event_params && typeof row.event_params === 'object' ? row.event_params[key] : '';
  const dateKey = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date(iso));
  const dateTime = (iso) => iso ? new Intl.DateTimeFormat('ar-EG', { dateStyle:'medium', timeStyle:'short', hour12:false }).format(new Date(iso)) : 'غير محدد';
  const timeOnly = (iso) => iso ? new Intl.DateTimeFormat('ar-EG', { timeStyle:'medium', hour12:false }).format(new Date(iso)) : '—';
  const groupCount = (rows, keyFn) => { const map = new Map(); rows.forEach((row) => { const key = safe(keyFn(row)); map.set(key, (map.get(key) || 0) + 1); }); return [...map.entries()].sort((a,b) => b[1] - a[1]); };
  const uniqueSessions = (rows) => new Set(rows.map((row) => row.session_id).filter(Boolean));

  function buildSessions(rows) {
    const map = new Map();
    rows.forEach((row) => {
      if (!row.session_id) return;
      if (!map.has(row.session_id)) map.set(row.session_id, { id:row.session_id, events:[], pages:new Set(), sections:new Set(), packages:new Set(), first:row.occurred_at, last:row.occurred_at, source:row.source, medium:row.medium, device:row.device_type, os:row.operating_system, browser:row.browser, language:row.language, referrer:row.referrer, ip:row.ip_address, country:row.country, maxScroll:0, duration:0, exitPage:'—', outcome:'تصفح فقط' });
      const s = map.get(row.session_id); s.events.push(row); s.first = new Date(row.occurred_at) < new Date(s.first) ? row.occurred_at : s.first; s.last = new Date(row.occurred_at) > new Date(s.last) ? row.occurred_at : s.last;
      if (row.ip_address) s.ip = row.ip_address; if (row.country) s.country = row.country;
      if (row.page_path) s.pages.add(row.page_path.split('?')[0]); if (row.section_name) s.sections.add(row.section_name); if (row.package_title || row.package_slug) s.packages.add(row.package_title || row.package_slug); s.maxScroll = Math.max(s.maxScroll, Number(row.scroll_percent || 0));
      if (row.event_name === 'page_exit') { s.duration = Number(row.duration_seconds || 0); s.exitPage = row.page_path || 'غير محدد'; }
      if (row.event_name === 'whatsapp_click') { s.outcome = 'تواصل واتساب'; s.whatsapp = (s.whatsapp || 0) + 1; }
      if (row.event_name === 'package_details_click') { s.outcome = s.outcome === 'تواصل واتساب' ? s.outcome : 'اهتمام بباقة'; }
    });
    sessionIndex = map; return [...map.values()].sort((a,b) => new Date(b.last) - new Date(a.last));
  }

  function renderList(id, entries, label = (key) => key, limit = 6) { const node = $(id); if (!node) return; node.replaceChildren(); if (!entries.length) { node.innerHTML = '<li class="analytics-empty">لا توجد بيانات كافية بعد</li>'; return; } entries.slice(0,limit).forEach(([key,value]) => { const li=document.createElement('li'); li.innerHTML=`<span>${html(label(key))}</span><strong>${fmt.format(value)}</strong>`; node.appendChild(li); }); }

  function renderChart(rows) {
    const canvas = $('analytics-trend-chart'); if (!canvas || !window.Chart) return;
    const daily = new Map(); rows.filter((r) => r.event_name === 'session_start' || r.event_name === 'page_view').forEach((r) => { const day=dateKey(r.occurred_at); if(!daily.has(day)) daily.set(day,new Set()); daily.get(day).add(r.session_id); });
    const days=[...daily.keys()].sort(); if(chart) chart.destroy();
    chart=new Chart(canvas,{type:'line',data:{labels:days.length?days:['لا بيانات'],datasets:[{label:'الزيارات',data:days.map((d)=>daily.get(d).size),borderColor:'#f0b84b',backgroundColor:'rgba(240,184,75,.15)',fill:true,tension:.38,pointRadius:3,pointBackgroundColor:'#f0b84b'}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{y:{beginAtZero:true,ticks:{precision:0,color:'#aab4c3'},grid:{color:'rgba(255,255,255,.08)'}},x:{grid:{display:false},ticks:{maxTicksLimit:8,color:'#aab4c3'}}}}});
  }

  function renderSessionDetail(sessionId) {
    const panel=$('analytics-session-detail'); if(!panel) return; const s=sessionIndex.get(sessionId); if(!s) return;
    panel.classList.add('has-session');
    setText('detail-session-id', `ملف زيارة ${s.id.slice(0,8).toUpperCase()}`); setText('detail-session-full', s.id); setText('detail-start', dateTime(s.first)); setText('detail-end', dateTime(s.last)); setText('detail-source', `${sourceName(s.source)} · ${mediumName(s.source,s.medium)}`); setText('detail-ip', s.ip || 'غير متاح'); setText('detail-country', s.country || 'غير متاح'); setText('detail-device', `${safe(s.device)} · ${safe(s.os)}`); setText('detail-browser', safe(s.browser)); setText('detail-pages', `${fmt.format(s.pages.size)} صفحة · ${s.maxScroll ? `${s.maxScroll}% تمرير` : '—'}`); setText('detail-outcome', s.outcome); setText('detail-referrer', s.referrer || 'دخول مباشر');
    const timeline=$('analytics-timeline'); timeline.replaceChildren();
    s.events.sort((a,b)=>new Date(a.occurred_at)-new Date(b.occurred_at)).forEach((row)=>{ const li=document.createElement('li'); const context=row.package_title||row.section_name||row.page_path||''; li.innerHTML=`<time>${html(timeOnly(row.occurred_at))}</time><div><strong>${html(eventNames[row.event_name]||row.event_name)}</strong><span>${html(safe(context))}</span></div>`; timeline.appendChild(li); });
  }

  function renderSessions(sessions) {
    const body=$('analytics-sessions'); if(!body) return; body.replaceChildren(); const term=($('session-search')?.value||'').toLowerCase().trim(); const filter=$('session-filter')?.value||'all';
    const filtered=sessions.filter((s)=>{ const hay=[s.id,s.source,s.device,s.os,s.browser,s.ip,s.country,s.outcome,[...s.packages].join(' ')].join(' ').toLowerCase(); const matchesTerm=!term||hay.includes(term); const matchesFilter=filter==='all'||(filter==='whatsapp'&&s.whatsapp)||(filter==='package'&&s.packages.size)||(filter==='exit'&&s.exitPage!=='—'); return matchesTerm&&matchesFilter; });
    setText('session-count-label', `${fmt.format(filtered.length)} ملف زيارة`);
    if(!filtered.length){body.innerHTML='<tr><td colspan="7" class="table-empty">لا توجد زيارات مطابقة للفلاتر الحالية</td></tr>'; return;}
    filtered.slice(0,80).forEach((s,i)=>{ const tr=document.createElement('tr'); tr.tabIndex=0; tr.dataset.sessionId=s.id; tr.innerHTML=`<td><strong>#${String(i+1).padStart(2,'0')}</strong><small>${html(s.id.slice(0,10))}</small></td><td><strong>${html(timeOnly(s.first))}</strong><small>${html(dateKey(s.first))}</small></td><td>${html(sourceName(s.source))}<small>${html(mediumName(s.source,s.medium))}</small></td><td dir="ltr">${html(s.ip||'غير متاح')}<small dir="rtl">${html(s.country||'البلد غير متاح')}</small></td><td>${html(safe(s.device))}<small>${html(safe(s.os))} · ${html(safe(s.browser))}</small></td><td>${s.packages.size?html([...s.packages].slice(0,1).join('')):'—'}<small>${fmt.format(s.sections.size)} أقسام · ${fmt.format(s.pages.size)} صفحات</small></td><td><span class="status-pill ${s.outcome==='تواصل واتساب'?'hot':''}">${html(s.outcome)}</span><small><button class="inspect-session" type="button">فحص الملف <i class="fa-solid fa-arrow-left"></i></button></small></td>`; body.appendChild(tr); });
    body.querySelectorAll('tr[data-session-id]').forEach((row)=>{ row.addEventListener('click',()=>renderSessionDetail(row.dataset.sessionId)); row.querySelector('button')?.addEventListener('click',(e)=>{e.stopPropagation();renderSessionDetail(row.dataset.sessionId);}); });
  }

  function render(rows) {
    lastRows=rows; const sessions=buildSessions(rows), exits=rows.filter((r)=>r.event_name==='page_exit'), wa=rows.filter((r)=>r.event_name==='whatsapp_click').length, details=rows.filter((r)=>r.event_name==='package_details_click').length;
    const avgDuration=exits.length?exits.reduce((sum,r)=>sum+Number(r.duration_seconds||0),0)/exits.length:0; const maxScroll=[...sessionIndex.values()]; const avgScroll=maxScroll.length?maxScroll.reduce((a,s)=>a+s.maxScroll,0)/maxScroll.length:0;
    setText('metric-sessions',fmt.format(sessions.length)); setText('metric-pageviews',fmt.format(rows.filter((r)=>r.event_name==='page_view').length)); setText('metric-whatsapp',fmt.format(wa)); setText('metric-details',fmt.format(details)); setText('metric-duration',avgDuration?`${Math.round(avgDuration)}ث`:'—'); setText('metric-scroll',avgScroll?pct(avgScroll):'—'); setText('metric-conversion',sessions.length?pct(wa/sessions.length*100):'—'); setText('analytics-record-count',`${fmt.format(rows.length)} حدث`); setText('funnel-sessions',fmt.format(sessions.length)); setText('funnel-package',fmt.format(rows.filter((r)=>r.event_name==='package_view').length)); setText('funnel-details',fmt.format(details)); setText('funnel-whatsapp',fmt.format(wa));
    renderChart(rows); renderSessions(sessions); renderList('analytics-sources',groupCount(rows.filter((r)=>r.event_name==='session_start'),(r)=>sourceName(r.source))); renderList('analytics-sections',groupCount(rows.filter((r)=>r.event_name==='section_view'),(r)=>r.section_name)); renderList('analytics-devices',groupCount(rows.filter((r)=>r.event_name==='session_start'),(r)=>r.device_type)); renderList('analytics-packages',groupCount(rows.filter((r)=>['package_view','package_details_click','whatsapp_click'].includes(r.event_name)),(r)=>r.package_title||r.package_slug),8); renderList('analytics-faqs',groupCount(rows.filter((r)=>r.event_name==='faq_open'),(r)=>eventParam(r,'question'))); renderList('analytics-events',groupCount(rows,(r)=>r.event_name),(key)=>eventNames[key]||key,12); renderList('analytics-scroll',groupCount(rows.filter((r)=>r.event_name==='scroll_depth'),(r)=>`${r.scroll_percent}%`),4);
  }

  async function load() {
    if(!client)return; const button=$('analytics-refresh'); if(button)button.disabled=true; setText('analytics-status','جارٍ بناء ملفات الزيارات…'); const value=$('analytics-range')?.value||'30',to=new Date(),from=new Date(to); if(value!=='all')from.setDate(from.getDate()-Number(value));
    let query=client.from('site_analytics_events').select('event_name,session_id,occurred_at,page_path,page_title,section_name,source,medium,campaign,referrer,device_type,operating_system,browser,language,screen_width,screen_height,scroll_percent,duration_seconds,package_slug,package_title,package_price,event_params,ip_address,country').order('occurred_at',{ascending:true}).limit(5000); if(value!=='all')query=query.gte('occurred_at',from.toISOString()); query=query.lte('occurred_at',to.toISOString()); const {data,error}=await query;
    if(error){setText('analytics-status',`تعذر تحميل الملفات: ${error.message}`);if(button)button.disabled=false;return;} render(data||[]); setText('analytics-status',value==='all'?'كل الملفات المتاحة':`آخر ${value} يومًا · كل زيارة في ملف مستقل`); if(button)button.disabled=false;
  }
  window.initAnalyticsDashboard=(supabaseClient)=>{client=supabaseClient;if(initialized)return load();initialized=true;$('analytics-refresh')?.addEventListener('click',load);$('analytics-range')?.addEventListener('change',load);$('session-search')?.addEventListener('input',()=>renderSessions([...sessionIndex.values()]));$('session-filter')?.addEventListener('change',()=>renderSessions([...sessionIndex.values()]));load();};
})();
