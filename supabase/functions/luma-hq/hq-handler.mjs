import { httpsBase } from './n8n-reader.mjs';

export function createHqHandler({ origin,supabaseUrl,publishableKey,readDashboard,layout,fetcher=fetch }) {
  const base = httpsBase(supabaseUrl);
  const allowed = new Set(String(origin).split(',').map(o => new URL(httpsBase(o.trim())).origin));
  if (!/^sb_publishable_[\w-]+$/.test(publishableKey || '')) {
    throw new Error('Een Supabase publishable key is vereist.');
  }
  return async function handle(request) {
    const headers = new Headers({'Cache-Control':'private, no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'});
    const suppliedOrigin = request.headers.get('Origin');
    const send = (status,body) => Response.json(body,{status,headers});
    if (suppliedOrigin && !allowed.has(suppliedOrigin)) return send(403,{error:'origin-not-allowed'});
    if (suppliedOrigin) headers.set('Access-Control-Allow-Origin',suppliedOrigin);
    if (request.method==='OPTIONS') {
      headers.set('Access-Control-Allow-Methods','GET, OPTIONS');
      headers.set('Access-Control-Allow-Headers','authorization, apikey');
      return new Response(null,{status:204,headers});
    }
    if (request.method!=='GET') {
      headers.set('Allow','GET, OPTIONS');
      return send(405,{error:'method-not-allowed'});
    }
    const resource = new URL(request.url).searchParams.get('resource') || 'dashboard';
    if (!['access','dashboard','layout'].includes(resource)) return send(404,{error:'resource-not-found'});
    const token = request.headers.get('Authorization');
    if (!token || !/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return send(401,{error:'login-required'});
    const auth = {apikey:publishableKey,Authorization:token};
    try {
      const user = await fetcher(base+'/auth/v1/user',{headers:auth,redirect:'error',signal:AbortSignal.timeout(5000)});
      if (user.status===401 || user.status===403) return send(401,{error:'login-required'});
      if (!user.ok) return send(503,{error:'auth-unavailable'});
      const profile = await user.json();
      if (typeof profile?.id!=='string' || profile.is_anonymous===true) return send(401,{error:'login-required'});
      const check = await fetcher(base+'/rest/v1/rpc/es_admin',{
        method:'POST',headers:{...auth,'Content-Type':'application/json'},body:'{}',
        redirect:'error',signal:AbortSignal.timeout(5000),
      });
      if (check.status===401) return send(401,{error:'login-required'});
      if (check.status===403) return send(403,{error:'admin-required'});
      if (!check.ok) return send(503,{error:'auth-unavailable'});
      if (await check.json()!==true) return send(403,{error:'admin-required'});
    } catch {
      return send(503,{error:'auth-unavailable'});
    }
    if (resource==='access') return send(200,{access:true});
    if (resource==='layout') return layout ? send(200,layout) : send(404,{error:'layout-unavailable'});
    try {
      return send(200,await readDashboard());
    } catch {
      return send(503,{error:'n8n-unavailable'});
    }
  };
}
