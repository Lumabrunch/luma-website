/* LUMA HQ › Contenido (Creative Engine)
   Datos: Supabase public.contenido. El agente Luma (Hermes) crea y mueve las tarjetas
   (investigación → ideas → guion → grabar → editar → revisar). Aquí Hendrik y Melissa deciden:
   elegir o descartar ideas, aprobar ("sí"), pedir cambios con una nota y marcar como publicado.
   Desde aquí nunca se publica nada en Instagram: publicar lo hace siempre una persona. Solo admin (RLS). */
(function () {
  var A = window.LumaAdmin; if (!A) return;
  var sb = A.sb, q = A.q, esc = A.esc, $ = A.$;

  var css = document.createElement('style');
  css.textContent =
    '#t-contenido .co-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:14px;margin-top:14px;align-items:start}' +
    '#t-contenido .co-col{background:var(--suave);border-radius:16px;padding:12px}' +
    '#t-contenido .co-col h2{font-size:15px;margin:2px 4px 10px;display:flex;justify-content:space-between;gap:8px}' +
    '#t-contenido .co-col h2 .muted{font-weight:600}' +
    '#t-contenido .co-card{background:#fff;border:1px solid var(--linea);border-radius:14px;padding:12px 14px;margin-bottom:10px}' +
    '#t-contenido .co-card .t{font-weight:800;margin:6px 0 2px}' +
    '#t-contenido .co-card .p{font-size:14px;color:var(--texto)}' +
    '#t-contenido .co-card .sig{font-size:13px;margin-top:8px;padding-top:8px;border-top:1px dashed var(--linea);color:var(--texto)}' +
    '#t-contenido .co-card .nota{font-size:13px;margin-top:8px;background:#F3E2D6;color:#6A4128;border-radius:10px;padding:6px 10px}' +
    '#t-contenido .co-card .acc{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}' +
    '#t-contenido .co-card .acc .btn{padding:7px 12px;font-size:14px;border-radius:10px}' +
    '#t-contenido .co-card .acc .btn.o{padding:5px 10px}' +
    '#t-contenido .co-card img{width:100%;border-radius:10px;margin-top:8px;display:block}' +
    '#t-contenido .co-card details{margin-top:8px;font-size:14px}#t-contenido .co-card details summary{cursor:pointer;font-weight:700}' +
    '#t-contenido .co-card details p{white-space:pre-wrap;margin:6px 0}' +
    '#t-contenido .co-top{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-top:12px}' +
    '#t-contenido .co-reglas{font-size:14px;margin-top:10px}' +
    '#t-contenido .co-top label{display:inline-flex;flex-direction:row;align-items:center;gap:8px;font-weight:600;cursor:pointer}#t-contenido .co-top input{width:18px;height:18px;padding:0}';
  document.head.appendChild(css);

  var PASO = {
    idea: 'Idea', elegida: 'Elegida', script: 'Guion', por_grabar: 'Por grabar', grabado: 'Grabado',
    editado: 'Editado', revisado: 'Para aprobar', aprobado: 'Aprobado', publicado: 'Publicado', descartada: 'Descartada'
  };
  var COLS = [
    { k: 'decidir', t: 'Por decidir', pasos: ['idea'], ayuda: '¿Cuáles hacemos?' },
    { k: 'marcha', t: 'En marcha', pasos: ['elegida', 'script', 'por_grabar', 'grabado', 'editado'], ayuda: 'El agente y el equipo' },
    { k: 'aprobar', t: 'Para aprobar', pasos: ['revisado'], ayuda: 'Tu "sí" o cambios' },
    { k: 'listo', t: 'Listo para publicar', pasos: ['aprobado'], ayuda: 'Lo publicas tú' },
    { k: 'hecho', t: 'Publicado', pasos: ['publicado'], ayuda: 'Últimos 30 días' }
  ];
  var TIPO = { foto: '📷 Foto', carrusel: '🗂️ Carrusel', reel: '🎬 Reel', historia: '⏱️ Historia' };
  var C = [], cargado = false, verDescartadas = false;

  function fecha(d) { return d ? d.slice(8, 10) + '/' + d.slice(5, 7) : ''; }
  function esImagen(u) { return /^https:\/\//.test(u || '') && /\.(jpe?g|png|webp|gif)(\?|$)/i.test(u); }
  function enlaceSeguro(u) { return /^https:\/\//.test(u || '') ? u : null; }

  function esqueleto() {
    $('t-contenido').innerHTML =
      '<div class="row between"><div><p class="ruta">LUMA HQ</p><h1 class="f">Contenido</h1></div>' +
      '<div class="row"><button class="btn o" id="co-nueva" type="button">+ Idea propia</button><button class="btn o" id="co-rec" type="button">Actualizar</button></div></div>' +
      '<p class="muted co-reglas">El agente Luma prepara las ideas, los guiones y la edición. Tú decides aquí. <b>Nada se publica sin tu "sí", y publicar lo haces siempre tú.</b></p>' +
      '<div class="co-top"><label><input type="checkbox" id="co-desc"> Ver descartadas</label><span class="muted" id="co-info"></span></div>' +
      '<div class="co-cols" id="co-cols"><div class="muted">Cargando…</div></div>';
    $('co-rec').addEventListener('click', function () { abrir(true); });
    $('co-nueva').addEventListener('click', function () { editar(null); });
    $('co-desc').addEventListener('change', function () { verDescartadas = this.checked; pintar(); });
    $('co-cols').addEventListener('click', accion);
  }

  function botones(c) {
    var b = function (acc, txt, cls) { return '<button class="btn' + (cls ? ' ' + cls : '') + '" type="button" data-acc="' + acc + '" data-id="' + esc(c.id) + '">' + txt + '</button>'; };
    var h = '';
    if (c.paso === 'idea') h += b('elegir', '✅ Elegir') + b('descartar', '❌ Descartar', 'o');
    else if (c.paso === 'revisado') h += b('aprobar', '✅ Sí, aprobar') + b('cambios', '✏️ Cambios', 'o');
    else if (c.paso === 'aprobado') h += b('publicado', '📣 Ya publicado') + b('cambios', '✏️ Cambios', 'o');
    else if (c.paso === 'descartada') h += b('recuperar', '↩︎ Recuperar', 'o');
    h += b('editar', 'Detalles', 'o');
    return '<div class="acc">' + h + '</div>';
  }

  function tarjeta(c) {
    var url = enlaceSeguro(c.media_url), enl = enlaceSeguro(c.enlace);
    var textos = '';
    if (c.texto_es) textos += '<details><summary>Texto (ES)</summary><p>' + esc(c.texto_es) + '</p></details>';
    if (c.texto_en) textos += '<details><summary>Texto (EN)</summary><p>' + esc(c.texto_en) + '</p></details>';
    return '<div class="co-card">' +
      '<div class="row between"><span class="tag">' + esc(TIPO[c.tipo] || c.tipo || '—') + '</span>' +
      '<span class="muted">' + esc(c.id) + (c.fecha_publicar ? ' · 📅 ' + fecha(c.fecha_publicar) : '') + '</span></div>' +
      '<div class="t">' + esc(c.titulo) + '</div>' +
      (c.plato ? '<div class="p">' + esc(c.plato) + '</div>' : '') +
      (c.paso !== 'idea' && c.paso !== 'revisado' && c.paso !== 'aprobado' ? '<div class="p"><span class="tag ' + (c.paso === 'descartada' ? 'off' : 'warn') + '">' + esc(PASO[c.paso] || c.paso) + '</span></div>' : '') +
      (url && esImagen(url) ? '<img src="' + esc(url) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '') +
      (url && !esImagen(url) ? '<div class="p"><a href="' + esc(url) + '" target="_blank" rel="noopener">▶ Ver el material</a></div>' : '') +
      (enl ? '<div class="p"><a href="' + esc(enl) + '" target="_blank" rel="noopener">📁 Carpeta / guion</a></div>' : '') +
      textos +
      (c.nota ? '<div class="nota">✏️ ' + esc(c.nota) + '</div>' : '') +
      (c.siguiente ? '<div class="sig">Siguiente: ' + esc(c.siguiente) + '</div>' : '') +
      botones(c) + '</div>';
  }

  function pintar() {
    var hace30 = new Date(Date.now() - 30 * 864e5).toISOString();
    var cols = COLS.slice();
    if (verDescartadas) cols.push({ k: 'desc', t: 'Descartadas', pasos: ['descartada'], ayuda: '' });
    var abiertas = C.filter(function (c) { return c.paso !== 'publicado' && c.paso !== 'descartada'; }).length;
    var porAprobar = C.filter(function (c) { return c.paso === 'revisado'; }).length;
    $('co-info').textContent = abiertas + ' en el tablero' + (porAprobar ? ' · ' + porAprobar + ' esperan tu "sí"' : '');
    $('co-cols').innerHTML = cols.map(function (col) {
      var lista = C.filter(function (c) {
        if (col.pasos.indexOf(c.paso) < 0) return false;
        if (c.paso === 'publicado') return c.actualizado_en >= hace30;
        return true;
      });
      return '<div class="co-col"><h2><span>' + esc(col.t) + ' · ' + lista.length + '</span><span class="muted">' + esc(col.ayuda) + '</span></h2>' +
        (lista.length ? lista.map(tarjeta).join('') : '<p class="muted" style="margin:4px">Nada por ahora.</p>') + '</div>';
    }).join('');
  }

  async function mover(id, cambios) {
    cambios.actualizado_por = 'admin';
    await q(sb.from('contenido').update(cambios).eq('id', id));
    var c = C.filter(function (x) { return x.id === id; })[0];
    Object.keys(cambios).forEach(function (k) { c[k] = cambios[k]; });
    c.actualizado_en = new Date().toISOString();
    pintar();
  }

  async function accion(ev) {
    var b = ev.target.closest('button[data-acc]'); if (!b) return;
    var id = b.getAttribute('data-id'), acc = b.getAttribute('data-acc');
    var c = C.filter(function (x) { return x.id === id; })[0]; if (!c) return;
    try {
      if (acc === 'elegir') await mover(id, { paso: 'elegida', siguiente: 'El agente escribe el guion y la lista de tomas' });
      else if (acc === 'descartar') await mover(id, { paso: 'descartada', siguiente: null });
      else if (acc === 'recuperar') await mover(id, { paso: 'idea', siguiente: 'Elegir o descartar' });
      else if (acc === 'aprobar') {
        if (!confirm('¿Apruebas "' + c.titulo + '"? Después lo publicas tú en Instagram.')) return;
        await mover(id, { paso: 'aprobado', nota: null, siguiente: 'Publicar (Hendrik/Melissa) y marcar como publicado' });
      } else if (acc === 'publicado') await mover(id, { paso: 'publicado', nota: null, siguiente: null });
      else if (acc === 'cambios') cambiosDlg(c);
      else if (acc === 'editar') editar(c);
    } catch (e) { A.fail(e); }
  }

  function cambiosDlg(c) {
    A.dlg('<h2 class="f">Cambios: ' + esc(c.titulo) + '</h2>' +
      '<p class="muted">El agente lee esta nota y lo vuelve a preparar.</p>' +
      '<label>¿Qué hay que cambiar?<textarea id="x-nota" rows="4" style="width:100%">' + esc(c.nota) + '</textarea></label>' +
      '<div class="msg err" id="x-e"></div><div class="row"><button class="btn" id="x-ok" type="button">Enviar al agente</button><button class="btn o" id="x-no" type="button">Cancelar</button></div>');
    $('x-no').addEventListener('click', A.closeDlg);
    $('x-ok').addEventListener('click', async function () {
      var nota = $('x-nota').value.trim();
      if (!nota) { $('x-e').textContent = 'Escribe qué hay que cambiar.'; return; }
      this.disabled = true;
      try { await mover(c.id, { paso: 'editado', nota: nota, siguiente: 'El agente aplica los cambios de la nota' }); A.closeDlg(); }
      catch (e) { $('x-e').textContent = e.message || String(e); this.disabled = false; }
    });
  }

  function editar(c) {
    var nuevo = !c;
    c = c || { id: '', titulo: '', paso: 'idea', tipo: 'foto' };
    var opt = function (v, t, cur) { return '<option value="' + v + '"' + (String(cur || '') === String(v) ? ' selected' : '') + '>' + t + '</option>'; };
    A.dlg('<h2 class="f">' + (nuevo ? 'Idea propia' : esc(c.id) + ' · ' + esc(c.titulo)) + '</h2><div class="form">' +
      '<label>Título<input id="x-t" value="' + esc(c.titulo) + '"></label>' +
      '<label>Plato o bebida<input id="x-pl" value="' + esc(c.plato) + '"></label>' +
      '<label>Tipo<select id="x-ti">' + Object.keys(TIPO).map(function (k) { return opt(k, TIPO[k], c.tipo); }).join('') + '</select></label>' +
      (nuevo ? '' : '<label>Paso<select id="x-pa">' + Object.keys(PASO).filter(function (k) { return k !== 'aprobado'; }).map(function (k) { return opt(k, PASO[k], c.paso); }).join('') +
        (c.paso === 'aprobado' ? opt('aprobado', 'Aprobado', c.paso) : '') + '</select></label>') +
      '<label>Publicar el día<input id="x-f" type="date" value="' + esc(c.fecha_publicar) + '"></label>' +
      '</div><label>Nota para el agente<textarea id="x-nota" rows="3" style="width:100%">' + esc(c.nota) + '</textarea></label>' +
      (nuevo ? '' : '<p class="muted">Para aprobar usa el botón "Sí, aprobar" de la tarjeta.</p>') +
      '<div class="msg err" id="x-e"></div><div class="row"><button class="btn" id="x-ok" type="button">Guardar</button><button class="btn o" id="x-no" type="button">Cancelar</button></div>');
    $('x-no').addEventListener('click', A.closeDlg);
    $('x-ok').addEventListener('click', async function () {
      var err = $('x-e'); err.textContent = '';
      var v = {
        titulo: $('x-t').value.trim(), plato: $('x-pl').value.trim() || null, tipo: $('x-ti').value,
        fecha_publicar: $('x-f').value || null, nota: $('x-nota').value.trim() || null, actualizado_por: 'admin'
      };
      if (!v.titulo) { err.textContent = 'Falta el título.'; return; }
      this.disabled = true;
      try {
        if (nuevo) {
          v.id = 'P-' + new Date().toISOString().slice(2, 10).replace(/-/g, '') + '-' + Math.random().toString(36).slice(2, 5);
          v.paso = 'elegida'; v.siguiente = 'El agente escribe el guion y la lista de tomas';
          await q(sb.from('contenido').insert(v));
        } else {
          v.paso = $('x-pa').value;
          await q(sb.from('contenido').update(v).eq('id', c.id));
        }
        A.closeDlg(); await abrir(true);
      } catch (e) { err.textContent = e.message || String(e); this.disabled = false; }
    });
  }

  async function abrir(forzar) {
    if (!$('co-cols')) esqueleto();
    if (cargado && !forzar) return pintar();
    try {
      C = await q(sb.from('contenido').select('*').order('semana', { ascending: false, nullsFirst: false }).order('orden').order('id'));
      cargado = true; pintar();
    } catch (e) { $('co-cols').innerHTML = '<p class="muted">No se pudo cargar: ' + esc(e.message || String(e)) + '</p>'; }
  }

  window.LumaContenido = { abrir: abrir };
})();
