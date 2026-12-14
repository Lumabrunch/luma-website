// LUMA HQ – toegang via dezelfde login als luma-brunch.es/admin.
// Deze pagina draait in een iframe binnen de admin (zelfde domein) en gebruikt dezelfde
// Supabase-sessie (browseropslag), dus er is geen tweede login.
const config = name => document.querySelector('meta[name="' + name + '"]')?.content;
const supabaseUrl = config('hq-supabase-url');
const publicKey = config('hq-supabase-key');
export const usesAdminSession = Boolean(supabaseUrl);
export const client = usesAdminSession && globalThis.supabase?.createClient(supabaseUrl, publicKey);

async function sessionOrNull() {
  if (!client) return null;
  return (await client.auth.getSession()).data.session;
}

// Plattegrond van het restaurant: tabel hq_plano (alleen admin).
export async function readPlan() {
  if (!client) return null;
  const r = await client.from('hq_plano').select('plano').eq('id', 1).maybeSingle();
  if (r.error) throw r.error;
  return r.data ? r.data.plano : null;
}
export async function savePlan(plan) {
  if (!client) throw new Error('geen verbinding');
  const r = await client.from('hq_plano').upsert({ id: 1, plano: plan });
  if (r.error) throw r.error;
}

// n8n-gegevens: Edge Function luma-hq controleert login + es_admin en leest n8n met een geheime sleutel.
export async function readHQ(resource) {
  if (!usesAdminSession) return fetch(resource === 'dashboard' ? './api/dashboard' : './api/restaurant-layout');
  const session = await sessionOrNull();
  if (!session) {
    showAccessError(401);
    return new Response(null, { status: 401 });
  }
  const endpoint = new URL(supabaseUrl + '/functions/v1/luma-hq');
  endpoint.searchParams.set('resource', resource);
  try {
    return await fetch(endpoint, {
      headers: { apikey: publicKey, Authorization: 'Bearer ' + session.access_token },
      redirect: 'error', cache: 'no-store',
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}

function showAccessError(code) {
  document.querySelector('main').hidden = true;
  const message = document.getElementById('hq-access-message');
  message.textContent = code === 403 ? 'Deze account heeft geen toegang tot LUMA HQ.'
    : 'Log opnieuw in op de admin.';
  message.hidden = false;
}

async function checkAccess() {
  if (!usesAdminSession) return true;
  const session = await sessionOrNull();
  if (!session) { showAccessError(401); return false; }
  const r = await client.rpc('es_admin');
  if (r.error || r.data !== true) { showAccessError(403); return false; }
  return true;
}

// Laat de admin weten welke HQ-pagina open is (zodat het menu meebeweegt).
function tellParent() {
  if (window.parent !== window) window.parent.postMessage({ lumaHq: location.hash || '#controle' }, location.origin);
}
window.addEventListener('hashchange', tellParent);

checkAccess().then(ok => {
  if (!ok) return;
  tellParent();
  return Promise.all([import('./app.js'), import('./restaurant.js'), import('./dashboard.js'), import('./ai-kantoor-hq.js')]);
}).catch(() => showAccessError(503));
client?.auth.onAuthStateChange(event => { if (event === 'SIGNED_OUT') showAccessError(401); });
