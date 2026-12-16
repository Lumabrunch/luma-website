/* Finanzas › Facturas
   Datos: Supabase public.facturas (copia del registro de facturas, lo llena n8n "Facturen uitvoeren" cada noche a las 21:30).
   Solo admin (RLS). Desde aquí solo se cambia el estado (nuevo / revisado / enviado a gestor). */
(function () {
  var A = window.LumaAdmin; if (!A) return;
  var sb = A.sb, q = A.q, esc = A.esc, $ = A.$;

  var css = document.createElement('style');
  css.textContent =
    '#t-facturas .fa-filtros{display:flex;flex-wrap:wrap;gap:10px;align-items:end;margin:14px 0}' +
    '#t-facturas .fa-filtros label{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:700;color:var(--texto)}' +
    '#t-facturas .fa-filtros input,#t-facturas .fa-filtros select{min-height:40px}' +
    '#t-facturas td.num,#t-facturas th.num{text-align:right;white-space:nowrap}' +
    '#t-facturas tr.neg td.num{color:var(--terracota)}' +
    '#t-facturas td .sub{font-size:13px;color:var(--texto)}' +
    '#t-facturas select.fa-est{min-height:34px;font-size:13px;font-weight:700;border-radius:999px;padding:2px 10px;border:1px solid var(--linea);background:var(--suave)}' +
    '#t-facturas select.fa-est.revisado{background:#DCE8D6;color:#2F4F26}' +
    '#t-facturas select.fa-est.enviado_gestor{background:#E4D3B9;color:#6A4128}' +
    '#t-facturas .fa-duda{color:var(--terracota);font-weight:700}' +
    '#t-facturas .fa-prov td{padding:7px 10px}';
  document.head.appendChild(css);

  var D = [];
  var st = { mes: null, tipo: 'facturas', estado: '', buscar: '' };
  var SOORT = { factuur: 'Factura', creditfactuur: 'Abono', ticket: 'Ticket', bonnetje: 'Recibo', kassarapport: 'Informe de caja', duplicaat: 'Duplicado', anders: 'Otro' };
  var ESTADO = { nuevo: 'Nuevo', revisado: 'Revisado', enviado_gestor: 'Enviado a gestor' };
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  function eur(n) { return n == null ? '—' : Number(n).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €'; }
  function fecha(d) { return d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '—'; }
  function mesDe(f) { return f.factuurdatum ? f.factuurdatum.slice(0, 7) : 'sin-fecha'; }
  function mesTxt(m) { if (m === 'sin-fecha') return 'Sin fecha'; var p = m.split('-'); return MESES[Number(p[1]) - 1] + ' ' + p[0]; }
  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function duda(f) { return f.zeker === false || /controleren/i.test(f.map || ''); }
  function esFactura(f) { return f.soort === 'factuur' || f.soort === 'creditfactuur'; }

  function pasaTipo(f) {
    if (st.tipo === 'facturas') return esFactura(f);
    if (st.tipo === 'tickets') return f.soort === 'ticket' || f.soort === 'bonnetje';
    if (st.tipo === 'caja') return f.soort === 'kassarapport';
    if (st.tipo === 'dudas') return duda(f);
    return true;
  }
  function visibles() {
    var b = norm(st.buscar);
    return D.filter(function (f) {
      if (st.mes && mesDe(f) !== st.mes) return false;
      if (!pasaTipo(f)) return false;
      if (st.estado && f.estado !== st.estado) return false;
      if (b && [f.leverancier, f.factuurnummer, f.omschrijving, f.kostensoort].map(norm).join(' ').indexOf(b) < 0) return false;
      return true;
    });
  }

  function esqueleto() {
    $('t-facturas').innerHTML =
      '<div class="row between"><div><h1 class="f">Facturas</h1>' +
      '<div class="muted">Copia del registro de facturas. Se añaden solas cada noche a las 21:30.</div></div>' +
      '<button class="btn o s" id="fa-reload" type="button">Actualizar</button></div>' +
      '<div class="fa-filtros">' +
      '<label>Mes<select id="fa-mes"></select></label>' +
      '<label>Mostrar<select id="fa-tipo">' +
      '<option value="facturas">Facturas y abonos</option><option value="tickets">Tickets y recibos</option>' +
      '<option value="caja">Informes de caja</option><option value="dudas">Por revisar</option><option value="todo">Todo</option></select></label>' +
      '<label>Estado<select id="fa-estado"><option value="">Todos</option><option value="nuevo">Nuevo</option><option value="revisado">Revisado</option><option value="enviado_gestor">Enviado a gestor</option></select></label>' +
      '<label style="flex:1 1 220px">Buscar<input id="fa-buscar" type="search" placeholder="Proveedor, número, concepto…"></label>' +
      '</div>' +
      '<div class="card" id="fa-kpi"></div>' +
      '<div class="card tbl" style="margin-top:14px"><h2 class="f">Por proveedor</h2><table class="fa-prov"><thead><tr><th>Proveedor</th><th class="num">Documentos</th><th class="num">Base</th><th class="num">IVA</th><th class="num">Total</th></tr></thead><tbody id="fa-prov"></tbody></table></div>' +
      '<div class="card tbl" style="margin-top:14px"><h2 class="f">Documentos</h2><table><thead><tr><th>Fecha</th><th>Proveedor</th><th>Concepto</th><th class="num">Base</th><th class="num">IVA</th><th class="num">Total</th><th>Estado</th><th></th></tr></thead><tbody id="fa-lista"></tbody></table></div>' +
      '<p class="muted">Los tickets de Mercadona no cuentan aparte: van en la factura mensual de Mercadona. Los informes de caja (SumUp) son ingresos, no gastos.</p>';
    $('fa-reload').addEventListener('click', function () { abrir(true); });
    $('fa-mes').addEventListener('change', function () { st.mes = this.value || null; pintar(); });
    $('fa-tipo').addEventListener('change', function () { st.tipo = this.value; pintar(); });
    $('fa-estado').addEventListener('change', function () { st.estado = this.value; pintar(); });
    $('fa-buscar').addEventListener('input', function () { st.buscar = this.value; pintar(); });
  }

  function pintarMeses() {
    var meses = {};
    D.forEach(function (f) { meses[mesDe(f)] = true; });
    var lista = Object.keys(meses).sort().reverse();
    if (st.mes && !meses[st.mes]) st.mes = null;
    $('fa-mes').innerHTML = '<option value="">Todos los meses</option>' + lista.map(function (m) {
      return '<option value="' + m + '"' + (st.mes === m ? ' selected' : '') + '>' + esc(mesTxt(m)) + '</option>';
    }).join('');
  }

  function pintar() {
    var vs = visibles();
    var suma = function (k) { return vs.reduce(function (s, f) { return s + (Number(f[k]) || 0); }, 0); };
    var porRevisar = vs.filter(duda).length, nuevos = vs.filter(function (f) { return f.estado === 'nuevo'; }).length;
    $('fa-kpi').innerHTML = '<div class="row between"><h2 class="f" style="margin:0">' + esc(st.mes ? mesTxt(st.mes) : 'Todos los meses') + '</h2>' +
      '<span class="muted">' + vs.length + ' documentos</span></div>' +
      '<div class="res-k">' +
      '<div><div class="muted">Total</div><div class="n">' + eur(suma('totaal')) + '</div></div>' +
      '<div><div class="muted">Base</div><div class="n">' + eur(suma('basis')) + '</div></div>' +
      '<div><div class="muted">IVA</div><div class="n">' + eur(suma('iva_bedrag')) + '</div></div>' +
      '<div><div class="muted">Por revisar</div><div class="n' + (porRevisar ? ' mal' : '') + '">' + porRevisar + '</div></div>' +
      '<div><div class="muted">Sin revisar (estado nuevo)</div><div class="n">' + nuevos + '</div></div>' +
      '</div>';

    var prov = {};
    vs.forEach(function (f) {
      var k = f.leverancier || '—';
      var p = prov[k] = prov[k] || { n: 0, basis: 0, iva: 0, total: 0 };
      p.n++; p.basis += Number(f.basis) || 0; p.iva += Number(f.iva_bedrag) || 0; p.total += Number(f.totaal) || 0;
    });
    $('fa-prov').innerHTML = Object.keys(prov).sort(function (a, b) { return prov[b].total - prov[a].total; }).map(function (k) {
      var p = prov[k];
      return '<tr><td><b>' + esc(k) + '</b></td><td class="num">' + p.n + '</td><td class="num">' + eur(p.basis) + '</td><td class="num">' + eur(p.iva) + '</td><td class="num"><b>' + eur(p.total) + '</b></td></tr>';
    }).join('') || '<tr><td colspan="5" class="muted">Nada.</td></tr>';

    $('fa-lista').innerHTML = vs.map(function (f) {
      var tipo = SOORT[f.soort] || f.soort || '';
      var sub = [tipo, f.factuurnummer ? 'nº ' + f.factuurnummer : '', f.kostensoort || ''].filter(Boolean).map(esc).join(' · ');
      var aviso = duda(f) ? '<div class="sub fa-duda">Por revisar' + (f.opmerking ? ': ' + esc(f.opmerking) : '') + '</div>' : '';
      var sel = '<select class="fa-est ' + esc(f.estado) + '" data-id="' + esc(f.id) + '" aria-label="Estado">' + Object.keys(ESTADO).map(function (e) {
        return '<option value="' + e + '"' + (f.estado === e ? ' selected' : '') + '>' + ESTADO[e] + '</option>';
      }).join('') + '</select>';
      var pdf = f.link && /^https:\/\/drive\.google\.com\//.test(f.link) ? '<a href="' + esc(f.link) + '" target="_blank" rel="noopener">PDF</a>' : '';
      return '<tr' + (Number(f.totaal) < 0 ? ' class="neg"' : '') + '><td>' + fecha(f.factuurdatum) + '</td>' +
        '<td><b>' + esc(f.leverancier || '—') + '</b><div class="sub">' + sub + '</div></td>' +
        '<td>' + esc(f.omschrijving || '') + aviso + '</td>' +
        '<td class="num">' + eur(f.basis) + '</td><td class="num">' + eur(f.iva_bedrag) + '</td><td class="num"><b>' + eur(f.totaal) + '</b></td>' +
        '<td>' + sel + '</td><td>' + pdf + '</td></tr>';
    }).join('') || '<tr><td colspan="8" class="muted">No hay documentos con estos filtros.</td></tr>';

    Array.prototype.forEach.call(document.querySelectorAll('#fa-lista select.fa-est'), function (s) {
      s.addEventListener('change', async function () {
        var f = D.filter(function (x) { return x.id === s.dataset.id; })[0], antes = f.estado, nuevo = s.value;
        s.disabled = true;
        try { await q(sb.from('facturas').update({ estado: nuevo }).eq('id', f.id)); f.estado = nuevo; pintar(); return; }
        catch (e) { s.value = antes; A.fail(e); }
        s.disabled = false;
      });
    });
  }

  var cargado = false;
  async function abrir(forzar) {
    if (!$('fa-lista')) esqueleto();
    if (cargado && !forzar) return pintar();
    $('fa-lista').innerHTML = '<tr><td colspan="8" class="muted">Cargando facturas…</td></tr>';
    try {
      D = await q(sb.from('facturas').select('*').order('factuurdatum', { ascending: false, nullsFirst: false }).limit(5000));
      cargado = true;
      if (st.mes === null && !forzar) {
        var hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Madrid' }).slice(0, 7);
        if (D.some(function (f) { return mesDe(f) === hoy; })) st.mes = hoy;
      }
      pintarMeses(); pintar();
    } catch (e) {
      $('fa-lista').innerHTML = '<tr><td colspan="8" class="muted">No se pudieron cargar las facturas.</td></tr>';
      A.fail(e);
    }
  }

  window.LumaFinanzas = { facturas: abrir };
})();
