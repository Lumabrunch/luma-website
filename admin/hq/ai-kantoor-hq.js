// AI-kantoor (3D) voor LUMA HQ › #kantoor.
// Leest dezelfde n8n-gegevens als de rest van HQ (Edge Function luma-hq, alleen lezen) en laat elke
// Luma-workflow als poppetje in een isometrisch kantoor zien. Vanuit hier start of stopt er niets.
// Plattegrond en status: ai-kantoor.js (window.Kantoor). 3D-weergave: ai-kantoor-3d.js (Three.js).
import { readHQ } from './hq-access.js';

const $ = (id) => document.getElementById(id);
const K = window.Kantoor;
const STW = { werkt: 'Werkt', rust: 'Rust', wacht: 'Wacht op jou', fout: 'Fout', slaapt: 'Slaapt' };
const RUN = { success: 'Gelukt', error: 'Fout', crashed: 'Fout', waiting: 'Wacht', running: 'Bezig', new: 'Start', canceled: 'Gestopt' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tijd = (iso) => iso ? new Date(iso).toLocaleString('nl-NL', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }) : '';
const veiligeUrl = (u) => /^https:\/\/[\w.-]+(\/|$)/.test(u || '') ? String(u).replace(/\/$/, '') : '';

let opbouw = null, wereld = null, data = null, team = null, gekozen = null, bezig = false, klok = null;

// Gegevens van luma-hq omzetten naar de vorm die ai-kantoor.js verwacht.
function omzetten(d) {
  return {
    n8nUrl: veiligeUrl(d.n8nUrl),
    workflows: (d.workflows || []).map((w) => ({ id: w.id, naam: w.name, actief: !!w.active })),
    runs: (d.executions || []).map((e) => ({ id: e.id, wf: e.workflowId, status: e.status, start: e.startedAt, stop: e.stoppedAt })),
    mode: d.mode, asOf: d.asOf,
  };
}

async function maakWereld() {
  const houder = $('kantoor3d');
  try {
    const { maakKantoor3D } = await import('./ai-kantoor-3d.js');
    wereld = maakKantoor3D(houder, { onKies: kies });
    $('aik-beginstand').onclick = () => wereld.beginstand();
    const MODI = [['rustig', 'Labels: rustig'], ['vol', 'Labels: alles'], ['uit', 'Labels: uit']];
    let m = Math.max(0, MODI.findIndex((x) => x[0] === localStorage.getItem('kantoorLabels')));
    const zet = () => { houder.classList.remove('k3-rustig', 'k3-vol', 'k3-uit'); houder.classList.add('k3-' + MODI[m][0]); $('aik-labels').textContent = MODI[m][1]; localStorage.setItem('kantoorLabels', MODI[m][0]); };
    $('aik-labels').onclick = () => { m = (m + 1) % MODI.length; zet(); }; zet();
  } catch (err) { // geen WebGL of Three.js niet bereikbaar: 2D-kantoor
    console.warn('3D-kantoor niet beschikbaar, 2D wordt getoond:', err);
    houder.hidden = true; $('aik-doek').hidden = false;
    wereld = K.Wereld($('aik-doek'), { onKies: kies });
  }
}

function duur(r) {
  if (!r.start || !r.stop) return '';
  const s = Math.round((Date.parse(r.stop) - Date.parse(r.start)) / 1000);
  return s < 60 ? s + ' s' : Math.round(s / 60) + ' min';
}

function toonPaneel() {
  const p = $('aik-paneel'), lid = team?.leden.find((l) => l.id === gekozen);
  if (!lid) return;
  const afd = K.AFD.find((a) => a.id === lid.afd)?.naam || '';
  const base = data?.n8nUrl, wf = encodeURIComponent(lid.id);
  p.innerHTML = `<div><h2>${esc(lid.kort)}</h2><p class="aik-meta">${esc(afd)} · ${esc(lid.naam)}</p></div>
    <span class="aik-st ${lid.s}"><i></i>${STW[lid.s]} — ${esc(lid.tekst)}${lid.sinds ? ` (${tijd(lid.sinds)})` : ''}</span>
    <p class="aik-meta">Laatst gelukt: ${lid.gelukt ? tijd(lid.gelukt.start) : 'niet in de recente runs'}${lid.fout ? ` · laatste fout: ${tijd(lid.fout.start)}` : ''}</p>
    <h3 style="margin:4px 0 0;font-size:16px">Recente runs</h3>
    <ul class="aik-runs">${lid.runs.map((r) => `<li><span>${base ? `<a href="${esc(base)}/workflow/${wf}/executions/${encodeURIComponent(r.id)}" target="_blank" rel="noopener">${tijd(r.start)}</a>` : tijd(r.start)}</span><span>${RUN[r.status] || esc(r.status)}${duur(r) ? ' · ' + duur(r) : ''}</span></li>`).join('') || '<li>Geen runs in het venster dat n8n bewaart</li>'}</ul>
    ${base ? `<a class="aik-knop" href="${esc(base)}/workflow/${wf}" target="_blank" rel="noopener">Openen in n8n</a>` : ''}`;
}

function kies(id) {
  gekozen = id; wereld?.kies(id);
  document.querySelectorAll('#aik-team button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
  toonPaneel();
}

function bijwerken() {
  if (!data || !wereld) return;
  team = K.bouwTeam(data, null, { alles: $('aik-alles').checked });
  const tel = (s) => team.leden.filter((l) => l.s === s).length;
  $('aik-tellers').innerHTML =
    `<span class="aik-teller">👥 ${team.leden.length} in het kantoor</span><span class="aik-teller">⌨️ ${tel('werkt')} werkt</span>` +
    `<span class="aik-teller wacht">✋ ${tel('wacht')} wacht op jou</span><span class="aik-teller fout">❗ ${tel('fout')} fout</span><span class="aik-teller">💤 ${tel('slaapt')} slaapt</span>`;
  $('aik-team').innerHTML = team.leden.map((l) =>
    `<button type="button" class="${l.s}" data-id="${esc(l.id)}" aria-pressed="${l.id === gekozen}"><i></i>${esc(l.kort)} <span class="aik-meta">· ${STW[l.s]}</span></button>`).join('');
  document.querySelectorAll('#aik-team button').forEach((b) => (b.onclick = () => kies(b.dataset.id)));
  if (gekozen && !team.leden.some((l) => l.id === gekozen)) gekozen = null;
  wereld.zetTeam(team); toonPaneel();
}

async function ophalen() {
  if (bezig) return; bezig = true;
  try {
    const r = await readHQ('dashboard');
    if (!r.ok) throw new Error('HTTP ' + r.status);
    data = omzetten(await r.json());
    $('aik-bron').textContent = `Bron: n8n (${data.runs.length} recente runs${data.mode === 'stale' ? ', n8n even niet bereikbaar: laatst bekende stand' : ''}), opgehaald ${tijd(data.asOf || new Date().toISOString())}. Alleen lezen: vanuit hier start of stopt er niets.`;
    bijwerken();
  } catch (err) {
    $('aik-bron').textContent = 'Kon de n8n-gegevens niet ophalen (' + err.message + '). Probeer Vernieuwen.';
  } finally { bezig = false; }
}

// Pas opbouwen als het kantoor in beeld komt; verversen elke 30 s zolang het open is.
async function inBeeld() {
  const open = !$('office-view').hidden && location.hash === '#kantoor';
  if (!open) { clearInterval(klok); klok = null; return; }
  if (!wereld) await (opbouw ??= maakWereld()); // maar één keer opbouwen
  if (!klok) { ophalen(); klok = setInterval(() => { if (!document.hidden) ophalen(); }, 30_000); }
}
$('aik-alles').onchange = bijwerken;
$('refresh')?.addEventListener('click', ophalen);
window.addEventListener('hashchange', () => requestAnimationFrame(inBeeld));
// restaurant.js toont/verbergt #office-view; reageer daar ook op (bijv. bij het openen van de pagina op #kantoor)
new MutationObserver(() => inBeeld()).observe($('office-view'), { attributes: true, attributeFilter: ['hidden'] });
requestAnimationFrame(inBeeld);
