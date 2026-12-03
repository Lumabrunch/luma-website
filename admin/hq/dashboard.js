// Controlecentrum – "Vandaag in de zaak" en "Vraagt aandacht".
// Leest dezelfde gegevens als Admin › Asistencia de hoy (jornadas, turnos, ausencias, empleados)
// en de omzet uit de nieuwe kassa (caja_informe). Alleen lezen; alleen admin (RLS).
import { client } from './hq-access.js';

const TZ = 'Europe/Madrid';
const el = id => document.getElementById(id);
const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ });
const nu = () => new Date().toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const hhmm = t => (t ? t.slice(0, 5) : '');
const eur = c => (c / 100).toLocaleString('nl-NL', { style: 'currency', currency: 'EUR' });
const AFW = { vacaciones: 'vakantie', no_retribuido: 'onbetaald verlof', baja: 'ziek (baja)', permiso_retribuido: 'verlof', festivo: 'feestdag' };

function kaart(getal, label, sub, klasse) {
  const d = document.createElement('div');
  d.className = 'metric' + (klasse ? ' ' + klasse : '');
  const s = document.createElement('strong'); s.textContent = getal;
  d.append(s, label);
  if (sub) { const m = document.createElement('small'); m.textContent = sub; d.append(m); }
  return d;
}
function melding(tekst, klasse) {
  const li = document.createElement('li');
  li.textContent = tekst;
  if (klasse) li.className = klasse;
  return li;
}
async function q(p) { const r = await p; if (r.error) throw r.error; return r.data; }

async function laden() {
  if (!client) return;
  const d = hoy(), tijd = nu();
  el('dash-datum').textContent = new Date().toLocaleDateString('nl-NL', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }) + ' · bijgewerkt ' + tijd;
  try {
    const [emp, jor, tur, aus, tol, inf] = await Promise.all([
      q(client.from('empleados').select('id,nombre_corto,activo').eq('activo', true)),
      q(client.from('jornadas').select('*').eq('fecha', d)),
      q(client.from('turnos').select('empleado_id,hora_inicio,hora_fin,periodos_rooster!inner(estado)')
        .eq('fecha', d).in('periodos_rooster.estado', ['aprobado', 'enviado']).order('hora_inicio')),
      q(client.from('ausencias').select('empleado_id,tipo').neq('estado', 'anulada').lte('desde', d).or('hasta.is.null,hasta.gte.' + d)),
      q(client.from('ajustes').select('valor').eq('clave', 'tolerancia_min')),
      q(client.rpc('caja_informe', { p_desde: d, p_hasta: d, p_pruebas: false })),
    ]);
    const tolMin = Number(tol?.[0]?.valor) || 5;
    const jMap = new Map(jor.map(j => [j.empleado_id, j]));
    const tMap = new Map(); tur.forEach(t => { if (!tMap.has(t.empleado_id)) tMap.set(t.empleado_id, t); });
    const aMap = new Map(aus.map(a => [a.empleado_id, a]));
    let binnen = 0, metDienst = 0, telaat = 0;
    const aandacht = [];
    for (const e of emp) {
      const j = jMap.get(e.id) || {}, t = tMap.get(e.id), a = aMap.get(e.id);
      if (t) metDienst++;
      if (j.entrada && !j.salida) {
        binnen++;
        if (tijd >= '16:30') aandacht.push(melding(e.nombre_corto + ' is nog ingeklokt (vergeten uit te klokken?)', 'bad'));
      }
      if (j.minutos_tarde > tolMin && !j.retraso_justificado) {
        telaat++;
        aandacht.push(melding(e.nombre_corto + ' was vandaag ' + j.minutos_tarde + ' min te laat'));
      }
      if (t && !j.entrada && !a && hhmm(t.hora_inicio) < tijd) {
        aandacht.push(melding(e.nombre_corto + ' heeft dienst vanaf ' + hhmm(t.hora_inicio) + ' maar is niet ingeklokt', 'bad'));
      }
      if (t && a) aandacht.push(melding(e.nombre_corto + ' staat ingeroosterd maar heeft ' + (AFW[a.tipo] || a.tipo)));
    }
    const k = inf?.kpi || {};
    const omzet = (k.ventas_cent || 0) > 0
      ? kaart(eur(k.ventas_cent), 'Omzet vandaag', (k.pedidos || 0) + ' bestellingen · ' + (k.comensales || 0) + ' gasten')
      : kaart('—', 'Omzet vandaag', 'Nieuwe kassa nog niet in gebruik (Tiller)');
    el('dash-vandaag').replaceChildren(
      kaart(binnen + ' / ' + metDienst, 'Nu binnen', 'van wie vandaag dienst heeft'),
      kaart(String(telaat), 'Te laat vandaag', 'meer dan ' + tolMin + ' min, niet verantwoord', telaat ? 'warn' : ''),
      kaart(String(aus.length), 'Afwezig vandaag', 'vakantie, ziek of verlof'),
      omzet,
    );
    if (!aandacht.length) aandacht.push(melding('Personeel: niets bijzonders vandaag.', 'ok'));
    el('dash-aandacht').replaceChildren(...aandacht);
  } catch (err) {
    el('dash-vandaag').replaceChildren(kaart('—', 'Gegevens van vandaag niet geladen', String(err?.message || err)));
  }
}

el('control-refresh').addEventListener('click', laden);
await laden();
setInterval(() => { if (!document.hidden) void laden(); }, 60000);
