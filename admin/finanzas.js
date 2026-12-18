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
    '#t-facturas .fa-rev{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}#t-facturas .fa-rev .btn{padding:6px 12px;font-size:14px}' +
    '#t-facturas .fa-deshacer{all:unset;cursor:pointer;font-size:13px;text-decoration:underline;color:var(--texto)}' +
    '#t-facturas .fa-prov td{padding:7px 10px}' +
    '#t-resumen td.num,#t-resumen th.num{text-align:right;white-space:nowrap}#t-resumen tr.tot td{border-top:2px solid var(--suave)}' +
    '#t-gastos td.num,#t-gastos th.num{text-align:right;white-space:nowrap}#t-gastos td .sub{font-size:13px;color:var(--texto)}';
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
  function dudoso(f) { return f.zeker === false || /controleren/i.test(f.map || ''); }
  function duda(f) { return dudoso(f) && !f.revision; }
  function esFactura(f) { return f.soort === 'factuur' || f.soort === 'creditfactuur'; }

  function pasaTipo(f) {
    if (st.tipo === 'facturas') return esFactura(f);
    if (st.tipo === 'tickets') return f.soort === 'ticket' || f.soort === 'bonnetje';
    if (st.tipo === 'caja') return f.soort === 'kassarapport';
    if (st.tipo === 'dudas') return duda(f);
    if (st.tipo === 'gestor') return triDe(f) === tri;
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
      '<div class="card" id="fa-tri"></div>' +
      '<div class="card" id="fa-kpi" style="margin-top:14px"></div>' +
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

  // ---------- Trimestre para el gestor ----------
  // Para el gestor: todo lo que está en una carpeta de trimestre en Drive ("2026 › Q4", también "› Kassa & SumUp").
  // No van: "Controleren" (por revisar), "Mercadona-tickets" (van en la factura mensual) ni "Privé".
  var tri = null;
  function triDe(f) {
    if (f.revision === 'rechazado') return null;
    var m = /^(\d{4}) › (Q[1-4])/.exec(f.map || ''); if (m) return m[1] + '-' + m[2];
    return f.revision === 'aprobado' && f.jaar && f.kwartaal ? f.jaar + '-' + f.kwartaal : null;
  }
  function triTxt(t) { var p = t.split('-'); return p[1].replace('Q', '') + 'º trimestre ' + p[0]; }
  function triDocs(t) { return D.filter(function (f) { return triDe(f) === t; }); }
  function triDudas(t) { var p = t.split('-'); return D.filter(function (f) { return duda(f) && !triDe(f) && String(f.jaar) === p[0] && f.kwartaal === p[1]; }); }

  function pintarTri() {
    var lista = {}; D.forEach(function (f) { var t = triDe(f); if (t) lista[t] = true; });
    var ts = Object.keys(lista).sort().reverse();
    if (!tri || !lista[tri]) tri = ts[0] || null;
    if (!tri) { $('fa-tri').innerHTML = '<h2 class="f">Trimestre para el gestor</h2><p class="muted">Todavía no hay documentos.</p>'; return; }
    var ds = triDocs(tri), dudas = triDudas(tri);
    var gastos = ds.filter(function (f) { return f.soort !== 'kassarapport'; }), caja = ds.filter(function (f) { return f.soort === 'kassarapport'; });
    var sum = function (arr, k) { return arr.reduce(function (s, f) { return s + (Number(f[k]) || 0); }, 0); };
    var enviados = ds.filter(function (f) { return f.estado === 'enviado_gestor'; }).length, faltan = ds.length - enviados;
    var fuera = ds.filter(function (f) { return f.revision === 'aprobado' && !/^\d{4} › Q[1-4]/.test(f.map || ''); }).length;
    $('fa-tri').innerHTML =
      '<div class="row between"><h2 class="f" style="margin:0">Trimestre para el gestor</h2>' +
      '<select id="fa-tri-sel" aria-label="Trimestre">' + ts.map(function (t) { return '<option value="' + t + '"' + (t === tri ? ' selected' : '') + '>' + triTxt(t) + '</option>'; }).join('') + '</select></div>' +
      '<div class="res-k">' +
      '<div><div class="muted">Documentos</div><div class="n">' + ds.length + '</div></div>' +
      '<div><div class="muted">Gastos (total)</div><div class="n">' + eur(sum(gastos, 'totaal')) + '</div></div>' +
      '<div><div class="muted">IVA soportado</div><div class="n">' + eur(sum(gastos, 'iva_bedrag')) + '</div></div>' +
      '<div><div class="muted">Informes de caja</div><div class="n">' + caja.length + '</div></div>' +
      '<div><div class="muted">Enviados</div><div class="n">' + enviados + ' / ' + ds.length + '</div></div>' +
      '</div>' +
      (dudas.length ? '<div class="row" style="margin:12px 0 0;align-items:center"><p class="fa-duda" style="margin:0">Hay ' + dudas.length + ' documento(s) de este trimestre por revisar. No están en la lista hasta que los apruebes.</p><button class="btn t s" id="fa-tri-rev" type="button">Revisar ahora</button></div>' : '') +
      '<div class="row" style="margin-top:14px">' +
      '<button class="btn o s" id="fa-tri-csv" type="button">Descargar lista (CSV)</button>' +
      '<button class="btn o s" id="fa-tri-ver" type="button">Ver documentos</button>' +
      (faltan ? '<button class="btn s" id="fa-tri-env" type="button">Marcar ' + faltan + ' como enviados al gestor</button>' : '<span class="tag ok">Todo enviado al gestor</span>') +
      '</div>' +
      '<p class="muted" style="margin:10px 0 0">Los PDF están en Drive, carpeta ' + esc(tri.replace('-', ' › ')) + '. El envío lo haces tú (o Hermes); aquí solo se marca.</p>' +
      (fuera ? '<p class="muted" style="margin:4px 0 0">⚠️ ' + fuera + ' aprobado(s) por ti siguen en la carpeta Controleren; se mueven esta noche a las 21:45. El enlace al PDF ya está en la lista CSV.</p>' : '');
    $('fa-tri-sel').addEventListener('change', function () { tri = this.value; pintarTri(); });
    if (dudas.length) $('fa-tri-rev').addEventListener('click', function () {
      st.mes = null; st.tipo = 'dudas'; st.estado = ''; st.buscar = '';
      $('fa-mes').value = ''; $('fa-estado').value = ''; $('fa-buscar').value = ''; $('fa-tipo').value = 'dudas';
      pintar(); $('fa-lista').scrollIntoView({ behavior: 'smooth' });
    });
    $('fa-tri-csv').addEventListener('click', function () { csv(tri, ds); });
    $('fa-tri-ver').addEventListener('click', function () {
      st.mes = null; st.tipo = 'gestor'; st.estado = ''; st.buscar = '';
      $('fa-mes').value = ''; $('fa-estado').value = ''; $('fa-buscar').value = '';
      var o = $('fa-tipo').querySelector('option[value="gestor"]'); if (!o) { o = document.createElement('option'); o.value = 'gestor'; $('fa-tipo').appendChild(o); }
      o.textContent = 'Gestor: ' + triTxt(tri); $('fa-tipo').value = 'gestor';
      pintar(); $('fa-lista').scrollIntoView({ behavior: 'smooth' });
    });
    if (faltan) $('fa-tri-env').addEventListener('click', async function () {
      if (!confirm('¿Marcar ' + faltan + ' documentos del ' + triTxt(tri) + ' como enviados al gestor?')) return;
      var b = this, ids = ds.filter(function (f) { return f.estado !== 'enviado_gestor'; }).map(function (f) { return f.id; });
      b.disabled = true;
      try { await q(sb.from('facturas').update({ estado: 'enviado_gestor' }).in('id', ids)); ds.forEach(function (f) { f.estado = 'enviado_gestor'; }); }
      catch (e) { A.fail(e); }
      pintar();
    });
  }

  function csv(t, ds) {
    var cols = [['Fecha', function (f) { return fecha(f.factuurdatum); }], ['Tipo', function (f) { return SOORT[f.soort] || f.soort || ''; }],
      ['Proveedor', function (f) { return f.leverancier || ''; }], ['Número', function (f) { return f.factuurnummer || ''; }],
      ['Concepto', function (f) { return f.omschrijving || ''; }], ['Base', function (f) { return num(f.basis); }],
      ['IVA', function (f) { return num(f.iva_bedrag); }], ['Tipo IVA', function (f) { return f.iva_tarief || ''; }],
      ['Total', function (f) { return num(f.totaal); }], ['Carpeta', function (f) { return f.map || ''; }],
      ['Archivo', function (f) { return f.bestand || ''; }], ['PDF', function (f) { return f.link || ''; }]];
    function num(n) { return n == null ? '' : Number(n).toFixed(2).replace('.', ','); }
    function cel(v) { v = String(v); if (/^[=+\-@]/.test(v) && !/^-?\d/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }
    var orden = ds.slice().sort(function (a, b) { return String(a.factuurdatum).localeCompare(String(b.factuurdatum)); });
    var txt = [cols.map(function (c) { return cel(c[0]); }).join(';')].concat(orden.map(function (f) { return cols.map(function (c) { return cel(c[1](f)); }).join(';'); })).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + txt], { type: 'text/csv;charset=utf-8' }));
    a.download = 'Luma-facturas-' + t + '.csv'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  function revisar(id, rev) {
    var f = D.filter(function (x) { return x.id === id; })[0]; if (!f) return;
    async function guardar(v, err, b) {
      if (b) b.disabled = true;
      try { await q(sb.from('facturas').update(v).eq('id', f.id)); Object.keys(v).forEach(function (k) { f[k] = v[k]; }); A.closeDlg(); pintar(); }
      catch (e) { if (err) { err.textContent = e.message || String(e); b.disabled = false; } else A.fail(e); }
    }
    if (!rev) { if (confirm('¿Deshacer la decisión? El documento vuelve a "por revisar".')) guardar({ revision: null, revision_nota: null, revisado_en: null, revision_verwerkt: null }); return; }
    var si = rev === 'aprobado';
    A.dlg('<h2 class="f">' + (si ? '✅ Es de Luma' : '❌ Fuera') + '</h2>' +
      '<p><b>' + esc(f.leverancier || '—') + '</b> · ' + fecha(f.factuurdatum) + ' · ' + eur(f.totaal) + '</p>' +
      (f.opmerking ? '<p class="muted">' + esc(f.opmerking) + '</p>' : '') +
      '<p class="muted">' + (si ? 'Cuenta como gasto de Luma y entra en la lista del ' + (f.jaar && f.kwartaal ? triTxt(f.jaar + '-' + f.kwartaal) : 'trimestre') + ' para el gestor. Esta noche (21:45) el PDF pasa a esa carpeta de Drive.' : 'No cuenta como gasto de Luma (privado, duplicado o no es una factura). Esta noche (21:45) el PDF pasa a la carpeta «Afgekeurd (telt niet mee)». No se borra nada.') + '</p>' +
      '<label>Nota (opcional)<input id="x-rn" style="width:100%" placeholder="' + (si ? 'p. ej. 18,63 € en el banco' : 'p. ej. duplicado, privado') + '"></label>' +
      '<div class="msg err" id="x-e"></div><div class="row"><button class="btn" id="x-ok" type="button">Guardar</button><button class="btn o" id="x-no" type="button">Cancelar</button></div>');
    $('x-no').addEventListener('click', A.closeDlg);
    $('x-ok').addEventListener('click', function () {
      guardar({ revision: rev, revision_nota: $('x-rn').value.trim() || null, revisado_en: new Date().toISOString(), revision_verwerkt: null }, $('x-e'), this);
    });
  }

  function pintar() {
    pintarTri();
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
      var aviso = '';
      if (duda(f)) aviso = '<div class="sub fa-duda">Por revisar' + (f.opmerking ? ': ' + esc(f.opmerking) : '') + '</div>' +
        '<div class="fa-rev"><button class="btn s" type="button" data-rev="aprobado" data-id="' + esc(f.id) + '">✅ Es de Luma</button><button class="btn o s" type="button" data-rev="rechazado" data-id="' + esc(f.id) + '">❌ Fuera</button></div>';
      else if (f.revision) aviso = '<div class="sub"><span class="tag ' + (f.revision === 'aprobado' ? 'ok' : 'off') + '">' + (f.revision === 'aprobado' ? 'Aprobado: cuenta para el trimestre' : 'Rechazado: no cuenta') + '</span>' +
        (f.revision_nota ? ' ' + esc(f.revision_nota) : '') + ' <button class="fa-deshacer" type="button" data-rev="" data-id="' + esc(f.id) + '">deshacer</button></div>';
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

    Array.prototype.forEach.call(document.querySelectorAll('#fa-lista [data-rev]'), function (b) {
      b.addEventListener('click', function () { revisar(b.dataset.id, b.dataset.rev); });
    });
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
    if (cargado && !forzar) { if (!$('fa-mes').options.length) { if (D.some(function (f) { return mesDe(f) === mesHoy(); })) st.mes = mesHoy(); pintarMeses(); } return pintar(); }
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

  // ======================= Gastos fijos =======================
  // Lista de gastos fijos (Supabase public.gastos_fijos) + aviso si falta la factura del mes (se busca en facturas).
  var G = [], gst = { mes: null }, gCargado = false;
  var PERIODO = { mensual: 'Cada mes', trimestral: 'Cada 3 meses', anual: 'Cada año' };
  function mesHoy() { return new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Madrid' }).slice(0, 7); }
  function diaHoy() { return Number(new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Madrid' }).slice(8, 10)); }
  function toca(g, m) {
    var n = Number(m.slice(5, 7));
    if (g.periodicidad === 'mensual') return true;
    if (!g.mes_inicio) return null; // no sabemos el mes
    if (g.periodicidad === 'trimestral') return ((n - g.mes_inicio) % 3 + 3) % 3 === 0;
    return n === g.mes_inicio;
  }
  function facturasDe(g, m) {
    if (!g.proveedor_match) return [];
    var k = norm(g.proveedor_match);
    return D.filter(function (f) { return esFactura(f) && f.revision !== 'rechazado' && mesDe(f) === m && norm(f.leverancier).indexOf(k) >= 0; });
  }
  function estadoDe(g, m) {
    var fs = facturasDe(g, m), t = toca(g, m), hoy = mesHoy();
    var r = { fs: fs, toca: t, real: fs.reduce(function (s, f) { return s + (Number(f.totaal) || 0); }, 0) };
    if (g.comprobante === 'recibo_banco') { r.tag = 'off'; r.txt = 'Por banco'; return r; }
    if (t === false) { r.tag = 'off'; r.txt = 'No toca este mes'; return r; }
    if (t === null) { r.tag = 'off'; r.txt = 'Falta el mes'; return r; }
    if (!g.proveedor_match) { r.tag = 'off'; r.txt = 'Sin proveedor'; return r; }
    if (fs.length >= g.facturas_por_periodo) { r.tag = 'ok'; r.txt = 'Recibida'; return r; }
    var tarde = m < hoy || (m === hoy && g.dia && diaHoy() > g.dia + 3);
    r.falta = tarde; r.tag = tarde ? 'warn' : '';
    r.txt = (tarde ? 'Falta' : 'Pendiente') + (g.facturas_por_periodo > 1 ? ' (' + fs.length + ' de ' + g.facturas_por_periodo + ')' : '');
    return r;
  }

  function gEsqueleto() {
    $('t-gastos').innerHTML =
      '<div class="row between"><div><h1 class="f">Gastos fijos</h1>' +
      '<div class="muted">Lo que pagas siempre. Si un gasto tiene proveedor, se mira si su factura ya llegó.</div></div>' +
      '<div class="row"><select id="gf-mes" aria-label="Mes"></select><button class="btn s" id="gf-nuevo" type="button">Añadir gasto fijo</button></div></div>' +
      '<div class="card" id="gf-kpi" style="margin-top:14px"></div>' +
      '<div class="card tbl" style="margin-top:14px"><table><thead><tr><th>Gasto</th><th>Cada</th><th class="num">Importe</th><th>Este mes</th><th class="num">Factura</th><th></th></tr></thead><tbody id="gf-lista"></tbody></table></div>' +
      '<p class="muted">«Pendiente»: todavía puede llegar. «Falta»: ya debería estar (3 días después del día habitual, o el mes ya pasó). Los importes con ~ son estimados.</p>';
    $('gf-mes').addEventListener('change', function () { gst.mes = this.value; gPintar(); });
    $('gf-nuevo').addEventListener('click', function () { gEditar(null); });
  }

  function gPintar() {
    var hoy = mesHoy(); if (!gst.mes) gst.mes = hoy;
    var meses = [], d = new Date(hoy + '-01T12:00:00');
    for (var i = 0; i < 9; i++) { meses.push(d.toISOString().slice(0, 7)); d.setMonth(d.getMonth() - 1); }
    $('gf-mes').innerHTML = meses.map(function (m) { return '<option value="' + m + '"' + (m === gst.mes ? ' selected' : '') + '>' + esc(mesTxt(m)) + '</option>'; }).join('');
    var act = G.filter(function (g) { return g.activo; }), ina = G.filter(function (g) { return !g.activo; });
    var total = 0, estimado = false, recib = 0, esper = 0, faltan = 0, media = 0;
    var filas = act.map(function (g) {
      var e = estadoDe(g, gst.mes);
      if (g.importe != null) media += Number(g.importe) / (g.periodicidad === 'anual' ? 12 : g.periodicidad === 'trimestral' ? 3 : 1);
      var esteMes = null;
      if (e.toca !== false) {
        if (e.fs.length) esteMes = e.real; else if (g.importe != null) { esteMes = Number(g.importe); estimado = true; }
        if (esteMes != null) total += esteMes;
      }
      if (e.tag === 'ok') { recib++; esper++; } else if (e.tag === 'warn' || e.txt.indexOf('Pendiente') === 0) esper++;
      if (e.falta) faltan++;
      var imp = g.importe == null ? '<span class="muted">—</span>' : (g.variable ? '~' : '') + eur(g.importe);
      var pdf = e.fs.map(function (f) { return f.link && /^https:\/\/drive\.google\.com\//.test(f.link) ? '<a href="' + esc(f.link) + '" target="_blank" rel="noopener">' + eur(f.totaal) + '</a>' : eur(f.totaal); }).join('<br>');
      return '<tr><td><b>' + esc(g.nombre) + '</b><div class="sub">' + esc([g.categoria, g.proveedor_match ? 'proveedor: ' + g.proveedor_match : ''].filter(Boolean).join(' · ')) + '</div>' +
        (g.nota ? '<div class="sub">' + esc(g.nota) + '</div>' : '') + '</td>' +
        '<td>' + PERIODO[g.periodicidad] + (g.dia ? '<div class="sub">hacia el día ' + g.dia + '</div>' : '') + '</td>' +
        '<td class="num">' + imp + '</td>' +
        '<td><span class="tag ' + e.tag + '">' + esc(e.txt) + '</span></td>' +
        '<td class="num">' + (pdf || '<span class="muted">—</span>') + '</td>' +
        '<td><button class="btn o s" data-gf="' + esc(g.id) + '" type="button">Editar</button></td></tr>';
    });
    if (ina.length) filas.push('<tr><td colspan="6" class="muted" style="padding-top:18px">Desactivados: ' + ina.map(function (g) { return '<a href="#" data-gfi="' + esc(g.id) + '">' + esc(g.nombre) + '</a>'; }).join(', ') + '</td></tr>');
    $('gf-lista').innerHTML = filas.join('') || '<tr><td colspan="6" class="muted">Todavía no hay gastos fijos.</td></tr>';
    $('gf-kpi').innerHTML = '<div class="row between"><h2 class="f" style="margin:0">' + esc(mesTxt(gst.mes)) + '</h2></div><div class="res-k">' +
      '<div><div class="muted">Gastos fijos este mes</div><div class="n">' + (estimado ? '~' : '') + eur(total) + '</div></div>' +
      '<div><div class="muted">Media por mes</div><div class="n">~' + eur(media) + '</div></div>' +
      '<div><div class="muted">Facturas recibidas</div><div class="n">' + recib + ' / ' + esper + '</div></div>' +
      '<div><div class="muted">Faltan</div><div class="n' + (faltan ? ' mal' : '') + '">' + faltan + '</div></div></div>';
    Array.prototype.forEach.call(document.querySelectorAll('#gf-lista [data-gf]'), function (b) { b.addEventListener('click', function () { gEditar(b.dataset.gf); }); });
    Array.prototype.forEach.call(document.querySelectorAll('#gf-lista [data-gfi]'), function (b) { b.addEventListener('click', function (ev) { ev.preventDefault(); gEditar(b.dataset.gfi); }); });
  }

  function gEditar(id) {
    var g = G.filter(function (x) { return x.id === id; })[0], nuevo = !g;
    g = g || { nombre: '', periodicidad: 'mensual', facturas_por_periodo: 1, comprobante: 'factura', activo: true, variable: false };
    var num = function (n) { return n == null ? '' : Number(n).toFixed(2).replace('.', ','); };
    var opt = function (v, t, cur) { return '<option value="' + v + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + t + '</option>'; };
    A.dlg('<h2 class="f">' + (nuevo ? 'Nuevo gasto fijo' : esc(g.nombre)) + '</h2><div class="form">' +
      '<label>Nombre<input id="x-n" value="' + esc(g.nombre) + '"></label>' +
      '<label>Categoría<input id="x-c" value="' + esc(g.categoria) + '" placeholder="local, suministros…"></label>' +
      '<label>Importe (€)<input id="x-i" inputmode="decimal" value="' + num(g.importe) + '"></label>' +
      '<label>Cada<select id="x-p">' + opt('mensual', 'Cada mes', g.periodicidad) + opt('trimestral', 'Cada 3 meses', g.periodicidad) + opt('anual', 'Cada año', g.periodicidad) + '</select></label>' +
      '<label>Mes (trimestral/anual)<select id="x-m">' + opt('', '—', g.mes_inicio || '') + MESES.map(function (t, i) { return opt(i + 1, t, g.mes_inicio || ''); }).join('') + '</select></label>' +
      '<label>Día habitual<input id="x-d" type="number" min="1" max="31" value="' + (g.dia || '') + '"></label>' +
      '<label>Justificante<select id="x-j">' + opt('factura', 'Llega factura', g.comprobante) + opt('recibo_banco', 'Solo recibo del banco', g.comprobante) + '</select></label>' +
      '<label>Proveedor (texto en la factura)<input id="x-pm" value="' + esc(g.proveedor_match) + '" placeholder="p. ej. Avatel"></label>' +
      '<label>Facturas por periodo<input id="x-f" type="number" min="1" max="10" value="' + (g.facturas_por_periodo || 1) + '"></label>' +
      '</div><label>Nota<input id="x-no2" value="' + esc(g.nota) + '" style="width:100%"></label>' +
      '<label class="chk"><input type="checkbox" id="x-v"' + (g.variable ? ' checked' : '') + '> El importe cambia (es una estimación)</label>' +
      '<label class="chk"><input type="checkbox" id="x-a"' + (g.activo ? ' checked' : '') + '> Activo (quita el visto si ya no lo pagas)</label>' +
      '<div class="msg err" id="x-e"></div><div class="row"><button class="btn" id="x-ok" type="button">Guardar</button><button class="btn o" id="x-no" type="button">Cancelar</button>' +
      (nuevo ? '' : '<button class="btn t" id="x-del" type="button" style="margin-left:auto">Eliminar</button>') + '</div>');
    if (!nuevo) $('x-del').addEventListener('click', async function () {
      if (!confirm('¿Eliminar "' + g.nombre + '" de los gastos fijos? No se puede deshacer. (Las facturas no se tocan.)')) return;
      var b = this; b.disabled = true;
      try { await q(sb.from('gastos_fijos').delete().eq('id', g.id)); A.closeDlg(); await abrirGastos(true); }
      catch (e) { $('x-e').textContent = e.message || String(e); b.disabled = false; }
    });
    $('x-ok').addEventListener('click', async function () {
      var b = this, err = $('x-e'); err.textContent = '';
      var imp = $('x-i').value.trim().replace(/\./g, '').replace(',', '.');
      var v = {
        nombre: $('x-n').value.trim(), categoria: $('x-c').value.trim() || null,
        importe: imp === '' ? null : Number(imp), periodicidad: $('x-p').value,
        mes_inicio: $('x-m').value ? Number($('x-m').value) : null, dia: $('x-d').value ? Number($('x-d').value) : null,
        comprobante: $('x-j').value, proveedor_match: $('x-pm').value.trim() || null,
        facturas_por_periodo: Number($('x-f').value) || 1, nota: $('x-no2').value.trim() || null,
        variable: $('x-v').checked, activo: $('x-a').checked, actualizado_en: new Date().toISOString()
      };
      if (!v.nombre) { err.textContent = 'Falta el nombre.'; return; }
      if (v.importe != null && !isFinite(v.importe)) { err.textContent = 'El importe no es un número.'; return; }
      if (v.periodicidad !== 'mensual' && !v.mes_inicio) { err.textContent = 'Elige el mes (para trimestral: uno de los meses en que llega).'; return; }
      b.disabled = true;
      try {
        if (nuevo) await q(sb.from('gastos_fijos').insert(v)); else await q(sb.from('gastos_fijos').update(v).eq('id', g.id));
        A.closeDlg(); await abrirGastos(true);
      } catch (e) { err.textContent = e.message || String(e); b.disabled = false; }
    });
  }

  async function abrirGastos(forzar) {
    if (!$('gf-lista')) gEsqueleto();
    if (gCargado && !forzar) return gPintar();
    $('gf-lista').innerHTML = '<tr><td colspan="6" class="muted">Cargando…</td></tr>';
    try {
      var r = await Promise.all([
        q(sb.from('gastos_fijos').select('*').order('orden').order('nombre')),
        cargado && !forzar ? Promise.resolve(D) : q(sb.from('facturas').select('*').order('factuurdatum', { ascending: false, nullsFirst: false }).limit(5000))
      ]);
      G = r[0]; D = r[1]; gCargado = true; cargado = true; gPintar();
    } catch (e) {
      $('gf-lista').innerHTML = '<tr><td colspan="6" class="muted">No se pudieron cargar los gastos fijos.</td></tr>';
      A.fail(e);
    }
  }

  // ======================= Resumen =======================
  // Datos: Supabase public.resumen_mensual = copia del Maandoverzicht (Google Sheet), n8n lo copia cada noche a las 22:30.
  var R = [], rst = { mes: null }, rCargado = false;
  function pct(n, base) { return base ? (n / base * 100).toLocaleString('es-ES', { maximumFractionDigits: 1 }) + ' %' : ''; }
  function gastosDe(r) { return r.omzet_excl != null && r.resultaat != null ? Number(r.omzet_excl) - Number(r.resultaat) : null; }
  function delta(a, b, alReves) {
    if (a == null || b == null) return '';
    var d = Number(a) - Number(b); if (Math.abs(d) < 0.5) return '<span class="muted">=</span>';
    var bueno = alReves ? d < 0 : d > 0;
    return '<span style="color:' + (bueno ? 'var(--ok)' : 'var(--terracota)') + ';font-weight:700">' + (d > 0 ? '+' : '−') + eur(Math.abs(d)) + '</span>';
  }
  function rPintar() {
    if (!R.length) { $('t-resumen').innerHTML = '<h1 class="f">Resumen</h1><p class="muted">Todavía no hay meses cerrados.</p>'; return; }
    if (!rst.mes || !R.some(function (r) { return r.maand === rst.mes; })) rst.mes = R[0].maand;
    var i = R.findIndex(function (r) { return r.maand === rst.mes; }), r = R[i], prev = R[i + 1] || null;
    var ventas = Number(r.omzet_excl) || 0, gastos = gastosDe(r);
    var est = function (b) { return b === 'schatting' ? ' <span class="tag warn">estimado</span>' : b === 'vast' ? ' <span class="tag off">fijo</span>' : ''; };
    var filas = [
      ['Ventas caja (con IVA)', 'omzet_incl', false, ''],
      ['Descuentos en caja (con IVA)', 'kortingen_incl', true, ''],
      ['Glovo (con IVA)', 'glovo_incl', false, ''],
      ['<b>Ventas sin IVA</b>', 'omzet_excl', false, 'tot'],
      ['Compras y otros gastos (sin IVA)', 'inkopen_excl', true, ''],
      ['Personal (nóminas + SS empresa)', 'personeel', true, ''],
      ['Gestoría (sin IVA)', 'gestor_excl', true, ''],
      ['Autónomo', 'autonomo', true, ''],
      ['Alquiler', 'huur', true, ''],
      ['Luz' + est(r.bron_stroom), 'stroom', true, ''],
      ['Agua' + est(r.bron_water), 'water', true, ''],
      ['<b>Resultado (antes de IRPF)</b>', 'resultaat', false, 'tot']
    ];
    var hist = R.slice().reverse(), maxAbs = Math.max.apply(null, hist.map(function (h) { return Math.abs(Number(h.resultaat) || 0); }).concat([1]));
    $('t-resumen').innerHTML =
      '<div class="row between"><div><h1 class="f">Resumen</h1><div class="muted">Del Maandoverzicht (cierre de mes). Se actualiza cada noche.</div></div>' +
      '<select id="rs-mes" aria-label="Mes">' + R.map(function (x) { return '<option value="' + x.maand + '"' + (x.maand === rst.mes ? ' selected' : '') + '>' + esc(mesTxt(x.maand)) + '</option>'; }).join('') + '</select></div>' +
      '<div class="card" style="margin-top:14px"><h2 class="f" style="margin:0">' + esc(mesTxt(r.maand)) + '</h2><div class="res-k">' +
      '<div><div class="muted">Ventas sin IVA</div><div class="n">' + eur(r.omzet_excl) + '</div></div>' +
      '<div><div class="muted">Gastos</div><div class="n">' + eur(gastos) + '</div></div>' +
      '<div><div class="muted">Resultado</div><div class="n' + (Number(r.resultaat) < 0 ? ' mal' : '') + '">' + eur(r.resultaat) + '</div>' + (ventas ? '<div class="muted">' + pct(Number(r.resultaat), ventas) + ' de las ventas</div>' : '') + '</div>' +
      '<div><div class="muted">IVA a apartar</div><div class="n">' + eur(r.iva_opzij) + '</div></div>' +
      '</div>' + (r.opmerking ? '<p class="muted" style="margin:12px 0 0">' + esc(r.opmerking) + '</p>' : '') + '</div>' +
      '<div class="card tbl" style="margin-top:14px"><h2 class="f">Desglose</h2><table><thead><tr><th>Concepto</th><th class="num">Importe</th><th class="num">% ventas</th><th class="num">vs ' + (prev ? esc(mesTxt(prev.maand)) : 'mes anterior') + '</th></tr></thead><tbody>' +
      filas.map(function (f) {
        var v = r[f[1]];
        return '<tr' + (f[3] ? ' class="tot"' : '') + '><td>' + f[0] + '</td><td class="num">' + (f[3] ? '<b>' + eur(v) + '</b>' : eur(v)) + '</td>' +
          '<td class="num muted">' + (v != null && f[1] !== 'omzet_excl' && f[1] !== 'omzet_incl' && f[1] !== 'glovo_incl' && f[1] !== 'kortingen_incl' ? pct(Number(v), ventas) : '') + '</td>' +
          '<td class="num">' + (prev ? delta(v, prev[f[1]], f[2]) : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<div class="card tbl" style="margin-top:14px"><h2 class="f">IVA del mes</h2><table><tbody>' +
      '<tr><td>IVA de las ventas</td><td class="num">' + eur(r.iva_verkopen) + '</td></tr>' +
      '<tr><td>IVA deducible (compras, gestoría…)</td><td class="num">− ' + eur(r.iva_aftrekbaar) + '</td></tr>' +
      '<tr class="tot"><td><b>A apartar para Hacienda</b></td><td class="num"><b>' + eur(r.iva_opzij) + '</b></td></tr></tbody></table></div>' +
      '<div class="card tbl" style="margin-top:14px"><h2 class="f">Meses</h2><table><thead><tr><th>Mes</th><th class="num">Ventas sin IVA</th><th class="num">Gastos</th><th class="num">Resultado</th><th style="width:30%"></th><th class="num">IVA a apartar</th></tr></thead><tbody>' +
      R.map(function (h) {
        var res = Number(h.resultaat) || 0, w = Math.round(Math.abs(res) / maxAbs * 100);
        return '<tr' + (h.maand === rst.mes ? ' style="background:var(--suave)"' : '') + '><td>' + esc(mesTxt(h.maand)) + '</td><td class="num">' + eur(h.omzet_excl) + '</td><td class="num">' + eur(gastosDe(h)) + '</td>' +
          '<td class="num"><b>' + eur(h.resultaat) + '</b></td><td><div style="height:10px;border-radius:5px;width:' + w + '%;background:' + (res < 0 ? 'var(--terracota)' : 'var(--ok)') + '"></div></td><td class="num">' + eur(h.iva_opzij) + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="muted">El mes en curso aparece cuando se cierra (aprobación del cierre mensual en Telegram). Resultado antes de IRPF.</p>';
    $('rs-mes').addEventListener('change', function () { rst.mes = this.value; rPintar(); });
  }
  async function abrirResumen(forzar) {
    if (rCargado && !forzar) return rPintar();
    $('t-resumen').innerHTML = '<h1 class="f">Resumen</h1><p class="muted">Cargando…</p>';
    try { R = await q(sb.from('resumen_mensual').select('*').order('maand', { ascending: false })); rCargado = true; rPintar(); }
    catch (e) { $('t-resumen').innerHTML = '<h1 class="f">Resumen</h1><p class="muted">No se pudo cargar el resumen.</p>'; A.fail(e); }
  }

  window.LumaFinanzas = { facturas: abrir, gastos: abrirGastos, resumen: abrirResumen };
})();
