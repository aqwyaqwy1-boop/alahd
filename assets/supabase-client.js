/* Public client configuration only. Never place service_role keys or passwords here. */
(() => {
  const SUPABASE_URL = 'https://fbwszuedxnvqshexsaee.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_9Ia9agky8gf_qSh_tq0_XA_V-ujzZu_';

  if (!window.supabase?.createClient) {
    window.umrahSupabase = null;
    return;
  }

  window.umrahSupabase = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    },
  );

  window.umrahAssetUrl = (value) => {
    const source = String(value || '').trim();
    if (!source) return '';
    if (/^https:\/\//i.test(source)) return source;
    if (!/^assets\/[A-Za-z0-9._/-]+$/.test(source) || source.split('/').includes('..')) return '';
    const onNestedPage = /\/programs\/?$/.test(window.location.pathname) || /\/admin\/?$/.test(window.location.pathname);
    const base = new URL(onNestedPage ? '../' : './', window.location.href);
    return new URL(source, base).href;
  };
})();
