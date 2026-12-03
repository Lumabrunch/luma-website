const bounded = (value,max) => typeof value === 'string' ? value.slice(0,max) : null;
const knownStatuses = new Set(['new','running','waiting','success','error','crashed','canceled','unknown']);

export function httpsBase(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('Gebruik een HTTPS-basisadres zonder credentials of queryparameters.');
  }
  return url.href.replace(/\/$/,'');
}

export function createN8nReader({
  url,apiKey,projectId,allowWorkflow,agentIds=[],snapshot,fetcher=fetch,
}) {
  const base = httpsBase(url);
  if (!apiKey || typeof allowWorkflow !== 'function') throw new Error('n8n-leesconfiguratie ontbreekt.');
  async function list(path,params,maxPages) {
    const rows = [];
    let cursor;
    for (let page=0;page<maxPages;page++) {
      const endpoint = new URL(base+'/api/v1/'+path);
      for (const [key,value] of Object.entries(params)) endpoint.searchParams.set(key,value);
      if (projectId) endpoint.searchParams.set('projectId',projectId);
      if (cursor) endpoint.searchParams.set('cursor',cursor);
      const response = await fetcher(endpoint,{
        headers:{'X-N8N-API-KEY':apiKey},redirect:'error',signal:AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error('n8n-read-failed');
      const body = await response.json();
      if (!Array.isArray(body.data)) throw new Error('n8n-response-invalid');
      rows.push(...body.data);
      cursor = typeof body.nextCursor === 'string' ? body.nextCursor : undefined;
      if (!cursor) break;
    }
    return {rows,truncated:Boolean(cursor)};
  }
  async function refresh() {
    const inventory = await list('workflows',{limit:'100',excludePinnedData:'true'},20);
    if (inventory.truncated) throw new Error('n8n-inventory-incomplete');
    const workflows = inventory.rows.filter(w => w && typeof w.id === 'string' && !w.isArchived && allowWorkflow(w))
      .map(w => ({
        id:w.id,name:bounded(w.name,200)||'Naamloze workflow',
        active:typeof w.active==='boolean' ? w.active : null,
        updatedAt:bounded(w.updatedAt,50),description:bounded(w.description,1200),
        tags:Array.isArray(w.tags) ? w.tags.filter(t => t && typeof t.name==='string' && /^(luma-hq$|hq-team:)/.test(t.name))
          .map(({name}) => ({name:bounded(name,80)})) : [],
      }));
    const ids = new Set(workflows.map(w => w.id));
    const requested = agentIds.filter(id => ids.has(id));
    const [history,...agentHistory] = await Promise.all([
      list('executions',{limit:'100',includeData:'false'},2),
      ...requested.map(workflowId => list('executions',{workflowId,limit:'12',includeData:'false'},1)),
    ]);
    const unique = new Map();
    function collect(rows,requestedId) {
      for (const e of rows) {
        if (!e || !ids.has(e.workflowId) || (requestedId && requestedId!==e.workflowId) || e.id==null) continue;
        const id = String(e.id);
        unique.set(id,{
          id,workflowId:e.workflowId,status:knownStatuses.has(e.status) ? e.status : 'unknown',
          startedAt:bounded(e.startedAt,50),stoppedAt:bounded(e.stoppedAt,50),
        });
      }
    }
    collect(history.rows);
    agentHistory.forEach(({rows},index) => collect(rows,requested[index]));
    return {
      asOf:new Date().toISOString(),workflows,executions:[...unique.values()],
      historyTruncated:history.truncated,mode:'live',n8nUrl:base,
    };
  }
  let pending;
  let lastLive;
  let freshUntil = 0;
  return async function readDashboard() {
    if (lastLive && Date.now()<freshUntil) return lastLive;
    if (!pending) pending = refresh().then(result => {
      lastLive = result;
      freshUntil = Date.now()+12000;
      return result;
    }).finally(() => { pending = undefined; });
    try {
      return await pending;
    } catch (error) {
      if (!lastLive && !snapshot) throw error;
      return {...(lastLive || snapshot),mode:'stale',n8nUrl:base};
    }
  };
}
