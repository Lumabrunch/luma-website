// Edge Function luma-hq – leest (alleen lezen) workflows en uitvoeringen uit n8n voor LUMA HQ in /admin.
// Toegang: alleen met een geldige admin-login (es_admin). De n8n-sleutel staat alleen in de geheimen van Supabase.
// Geheim (Supabase › Edge Functions › Secrets): N8N_API_KEY. Optioneel: N8N_URL, HQ_N8N_PROJECT_ID,
// HQ_N8N_WORKFLOW_IDS (komma's), HQ_N8N_AGENT_WORKFLOW_IDS, HQ_ADMIN_ORIGIN (standaard https://luma-brunch.es).
import { createN8nReader } from './n8n-reader.mjs';
import { createHqHandler } from './hq-handler.mjs';

const env = (name: string) => Deno.env.get(name) || '';
const ids = new Set(env('HQ_N8N_WORKFLOW_IDS').split(',').map(id => id.trim()).filter(Boolean));
const agentIds = env('HQ_N8N_AGENT_WORKFLOW_IDS').split(',').map(id => id.trim()).filter(Boolean).slice(0, 12);

// Alleen Luma-workflows: op ID-lijst, anders naam begint met "LUMA –" of tag luma-hq.
const allowWorkflow = (w: { id: string; name?: string; tags?: { name: string }[] }) =>
  ids.size ? ids.has(w.id)
    : /^LUMA\s+[–-]/i.test(w.name || '') || (w.tags || []).some(t => t && t.name === 'luma-hq');

let readDashboard: () => Promise<unknown>;
try {
  readDashboard = createN8nReader({
    url: env('N8N_URL') || 'https://hendrik-automation.app.n8n.cloud', apiKey: env('N8N_API_KEY'),
    projectId: env('HQ_N8N_PROJECT_ID') || undefined, agentIds, allowWorkflow,
  });
} catch {
  readDashboard = () => Promise.reject(new Error('n8n-niet-ingesteld'));
}

Deno.serve(createHqHandler({
  origin: env('HQ_ADMIN_ORIGIN') || 'https://luma-brunch.es,https://www.luma-brunch.es',
  supabaseUrl: env('SUPABASE_URL'),
  publishableKey: env('HQ_SUPABASE_PUBLISHABLE_KEY') || 'sb_publishable_pi4sOvXDpl67TLaq5E_BWQ_-N1vnGEa',
  readDashboard,
}));
