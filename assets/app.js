const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let sb = null;
if (window.EIA && EIA.SUPABASE_URL.startsWith('http')) sb = supabase.createClient(EIA.SUPABASE_URL, EIA.SUPABASE_KEY);
async function rpc(fn, args) {
  if (!sb) throw new Error('Platform not configured yet (assets/config.js).');
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data;
}
