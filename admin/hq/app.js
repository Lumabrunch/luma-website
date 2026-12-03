import { readHQ } from './hq-access.js';
import { createOfficeView } from './office-3d.js';
import { paintOffice, project, stations } from './office.js';

const el = id => document.getElementById(id);
const officeCanvas = el('office-3d-canvas');
let officeView = createOfficeView(officeCanvas,el('workstations'));
function setOfficeVisibility() {
  officeCanvas.hidden = !officeView;
  el('office-canvas').hidden = Boolean(officeView);
  if (!officeView) paintOffice(el('office-canvas'));
}
setOfficeVisibility();
officeCanvas.addEventListener('webglcontextlost',event => {
  event.preventDefault();
  officeView?.update(new Map());
  officeView = null;
  setOfficeVisibility();
  if (dashboard) render();
});
const labels = {
  success: 'Geslaagd', error: 'Fout', running: 'Bezig', waiting: 'Wacht',
  crashed: 'Vastgelopen', canceled: 'Geannuleerd', new: 'Nieuw', unknown: 'Onbekend',
};
const date = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Madrid' });
const when = value => value ? date.format(new Date(value)) : '—';
const cleanName = name => name.replace(/^LUMA\s+[–-]\s*/i, '');
function node(tag, value, className) {
  const element = document.createElement(tag);
  if (value) element.textContent = value;
  if (className) element.className = className;
  return element;
}
function status(value) {
  return node('span', labels[value] || 'Geen uitvoering in overzicht', 'badge ' + (labels[value] ? value : ''));
}
function row(values) {
  const result = node('tr');
  for (const value of values) {
    const cell = node('td');
    cell.append(value);
    result.append(cell);
  }
  return result;
}
function empty(text) {
  const result = row([text]);
  result.firstChild.colSpan = 4;
  return result;
}
let dashboard;
let selected;
let selectedExecution;
const failed = run => ['error','crashed'].includes(run?.status);
function countCard(number,label) {
  const card = node('div','','metric');
  card.append(node('strong',String(number)),label);
  return card;
}
function render() {
  const { workflows, mode, asOf, n8nUrl, historyTruncated } = dashboard;
  const executions = [...dashboard.executions].sort((a, b) => Date.parse(b.startedAt || 0) - Date.parse(a.startedAt || 0));
  const latest = new Map();
  for (const run of executions) if (!latest.has(run.workflowId)) latest.set(run.workflowId, run);
  const names = new Map(workflows.map(workflow => [workflow.id, cleanName(workflow.name)]));
  el('connection').textContent = { live: 'n8n verbonden', snapshot: 'n8n-momentopname', stale: 'n8n verversen mislukt' }[mode];
  el('sync').textContent = 'Gegevens opgehaald op ' + when(asOf) +
    (historyTruncated ? ' · Uitvoeringshistorie beperkt tot recente gegevens.' : '');
  const totals = [
    [workflows.length, 'Workflows'],
    [workflows.filter(w => w.active).length, 'Gepubliceerd'],
    [executions.filter(e => ['running', 'waiting'].includes(e.status)).length, 'Bezig of wachtend in overzicht'],
    [[...latest.values()].filter(failed).length, 'Laatste uitvoering mislukt'],
  ];
  el('metrics').replaceChildren(...totals.map(([number,label]) => countCard(number,label)));
  const knownOpen = executions.filter(run => ['running','waiting'].includes(run.status));
  const incidents = workflows.filter(w => w.active && failed(latest.get(w.id)))
    .map(w => latest.get(w.id))
    .sort((a,b) => Date.parse(b.startedAt)-Date.parse(a.startedAt));
  const source = mode==='live' ? 'n8n verbonden' : mode==='stale' ? 'n8n verversen mislukt' : 'n8n-momentopname';
  el('control-source').textContent = source+' · '+when(asOf);
  el('incident-counts').replaceChildren(
    countCard(incidents.length,'Actieve workflows met laatste fout'),
    countCard(knownOpen.filter(run => run.status==='waiting').length,'Wachtende uitvoeringen in overzicht'),
    countCard(knownOpen.filter(run => run.status==='running').length,'Lopende uitvoeringen in overzicht'),
  );
  function renderRunDetail() {
    const run = executions.find(item => item.id===selectedExecution);
    const panel = el('run-detail');
    if (!run) {
      selectedExecution = undefined;
      panel.replaceChildren(node('h2','Uitvoeringsdetails'),node('p','Kies een fout of uitvoering om de details te bekijken.'));
      return;
    }
    panel.replaceChildren(node('h2',names.get(run.workflowId)));
    const meta = node('p');
    meta.append('Uitvoering #'+run.id+' · ',status(run.status),' · Gestart '+when(run.startedAt));
    panel.append(meta);
    if (run.detail) {
      panel.append(node('h3',run.detail.category),node('p',run.detail.message));
      if (run.detail.step) panel.append(node('p','Stap · '+run.detail.step));
    } else if (failed(run)) {
      panel.append(node('p','De foutoorzaak is in dit overzicht niet beschikbaar.'));
    }
    const nextSuccess = failed(run) && executions.find(item => item.workflowId===run.workflowId &&
      item.status==='success' && Date.parse(item.startedAt)>Date.parse(run.startedAt));
    if (nextSuccess) panel.append(node('p','Er is een latere geslaagde uitvoering op '+when(nextSuccess.startedAt)+'.'));
    if (n8nUrl) {
      const link = node('a','Open uitvoering in n8n');
      link.href = n8nUrl.replace(/\/$/,'')+'/workflow/'+encodeURIComponent(run.workflowId)+'/executions/'+encodeURIComponent(run.id);
      panel.append(link);
    }
  }
  function showExecution(run) {
    selectedExecution = run.id;
    renderRunDetail();
    const focusDetail = () => {
      const panel = el('run-detail');
      panel.focus({preventScroll:true});
      panel.scrollIntoView({block:'nearest'});
    };
    if (location.hash==='#controle') focusDetail();
    else {
      window.addEventListener('hashchange',() => requestAnimationFrame(focusDetail),{once:true});
      location.hash = 'controle';
    }
  }
  function executionButton(run) {
    const button = node('button','#'+run.id,'execution-button');
    button.type = 'button';
    button.setAttribute('aria-label','Bekijk uitvoering '+run.id);
    button.addEventListener('click',() => showExecution(run));
    return button;
  }
  const cards = incidents.map(run => {
    const card = node('article','','panel incident-card');
    const header = node('h3',names.get(run.workflowId));
    const details = node('p',run.detail?.message || 'Foutoorzaak niet in het opgehaalde overzicht.');
    const footer = node('div','','incident-actions');
    footer.append(executionButton(run),node('span',when(run.startedAt)));
    card.append(header,details,footer);
    return card;
  });
  el('incident-list').replaceChildren(...(cards.length ? cards : [node('p','Geen actieve workflow met een laatste fout in dit overzicht.')]));
  renderRunDetail();
  function renderTables() {
    const query = el('query').value.toLocaleLowerCase('nl').trim();
    const filtered = workflows.filter(w => w.name.toLocaleLowerCase('nl').includes(query));
    const registry = filtered.map(w => {
      const run = latest.get(w.id);
      return row([names.get(w.id), w.active === true ? 'Gepubliceerd' : w.active === false ? 'Inactief' : 'Onbekend', status(run?.status), when(run?.startedAt)]);
    });
    const filter = el('run-filter').value;
    const runStatuses = { errors: ['error', 'crashed'], open: ['running', 'waiting'] };
    const recent = executions.filter(run => !filter || runStatuses[filter].includes(run.status)).slice(0,30)
      .map(run => row([names.get(run.workflowId),executionButton(run),status(run.status),when(run.startedAt)]));
    el('registry').replaceChildren(...(registry.length ? registry : [empty('Geen workflows gevonden.')]));
    el('activity').replaceChildren(...(recent.length ? recent : [empty('Geen uitvoeringen gevonden.')]));
  }
  const kinds = { agent: ['●', 'Agent'], automation: ['■', 'Automatisering'], check: ['◆', 'Geplande controle'] };
  function renderStationDetail() {
    const station = stations.find(item => item.id === selected);
    if (!station) return;
    const workflow = workflows.find(item => item.id === selected);
    const runs = executions.filter(run => run.workflowId === selected);
    const last = runs[0];
    const lastSuccess = runs.find(run => run.status === 'success');
    const panel = el('station-detail');
    panel.replaceChildren(node('h2', station.label), node('p', kinds[station.kind][1]));
    panel.append(node('p', mode === 'live' ? 'Bron · verbonden met n8n' : 'Bron · momentopname van '+when(asOf), 'task-source'));
    if (!workflow) {
      panel.append(node('p', 'Geen workflowgegevens ontvangen voor deze werkplek.'));
      return;
    }
    panel.append(node('h3', 'Workflow'));
    panel.append(node('p',workflow.name));
    if (workflow.description) panel.append(node('p', workflow.description));
    panel.append(node('h3','Uitvoeringen'));
    const actual = node('p');
    const headline = mode === 'live' && last?.status === 'running' ? 'Huidige uitvoering'
      : mode === 'live' && last?.status === 'waiting' ? 'Wachtende uitvoering' : 'Laatste bekende uitvoering';
    actual.append(headline + ' · ', status(last?.status), ' · ' + when(last?.startedAt));
    panel.append(actual, node('p', 'Laatste succes in overzicht · ' + when(lastSuccess?.startedAt)));
    if (runs.length) {
      const timeline = node('ol','','task-history');
      for (const run of runs.slice(0,6)) {
        const item = node('li');
        item.append(executionButton(run));
        item.append(status(run.status),node('time',when(run.startedAt)));
        timeline.append(item);
      }
      panel.append(timeline);
    }
    if (n8nUrl) {
      const link = node('a', 'Open workflow in n8n');
      link.href = n8nUrl.replace(/\/$/, '') + '/workflow/' + encodeURIComponent(workflow.id);
      panel.append(link);
    }
  }
  el('workstations').replaceChildren(...stations.map(station => {
    const [x,y] = project(station.x, station.y, 81);
    const button = node('button', '', 'workstation');
    const run = latest.get(station.id);
    button.type = 'button';
    button.style.left = x / 10 + '%';
    button.style.top = y / 570 * 100 + '%';
    button.dataset.status = run?.status || '';
    button.dataset.liveRunning = String(mode === 'live' && run?.status === 'running');
    button.setAttribute('aria-pressed', String(selected === station.id));
    button.setAttribute('aria-label', station.label + ' · ' + kinds[station.kind][1] + ' · ' + status(run?.status).textContent);
    button.setAttribute('aria-controls', 'station-detail');
    const signal = node('span', '', 'signal');
    signal.setAttribute('aria-hidden', 'true');
    button.append(kinds[station.kind][0] + ' ' + station.label, signal);
    button.addEventListener('click', () => {
      selected = station.id;
      for (const control of el('workstations').querySelectorAll('button')) control.setAttribute('aria-pressed', String(control === button));
      renderStationDetail();
    });
    return button;
  }));
  const door = node('a','Naar restaurant →','workstation office-return');
  door.href = '#restaurant';
  if (!officeView) door.classList.add('return-fallback');
  el('workstations').append(door);
  officeView?.update(new Map(stations.map(station => {
    const run = latest.get(station.id);
    return [station.id,{ status:run?.status,liveRunning:mode==='live' && run?.status==='running' }];
  })));
  renderStationDetail();
  el('query').oninput = renderTables;
  el('run-filter').onchange = renderTables;
  renderTables();
}
let refreshing = false;
async function refresh() {
  if (refreshing) return;
  refreshing = true;
  el('refresh').disabled = true;
  el('control-refresh').disabled = true;
  try {
    const response = await readHQ('dashboard');
    if (!response.ok) throw new Error();
    dashboard = await response.json();
    render();
  } catch {
    if (dashboard?.mode === 'live') {
      dashboard = { ...dashboard, mode:'stale' };
      render();
    } else {
      el('connection').textContent = 'LUMA HQ ophalen mislukt';
      el('control-source').textContent = 'n8n-gegevens ophalen mislukt';
    }
  } finally {
    refreshing = false;
    el('refresh').disabled = false;
    el('control-refresh').disabled = false;
  }
}
el('refresh').addEventListener('click', refresh);
el('control-refresh').addEventListener('click', refresh);
await refresh();
setInterval(() => {
  if (!document.hidden && dashboard?.mode !== 'snapshot') void refresh();
}, 30000);
