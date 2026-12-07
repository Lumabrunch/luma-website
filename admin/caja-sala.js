/* Luma · Admin · Caja – Plano de mesas (mover mesas con el dedo o el ratón, añadir y cambiar mesas)
   Datos: Supabase caja_zonas, caja_mesas. Acceso: solo admin (RLS es_admin()).
   Las mesas nunca se borran: «Quitar del plano» pone activa = false y se pueden volver a poner.
   La caja (box) recoge el plano nuevo cuando vuelve a cargar los datos. */
(function () {
  var A = window.LumaAdmin; if (!A || !window.LumaCaja) return;
  var sb = A.sb, q = A.q, esc = A.esc, $ = A.$;

  var css = document.createElement('style');
  css.textContent =
    '#sa-plano{position:relative;background:#FBF9F3;border:1px solid var(--linea);border-radius:20px;overflow:hidden;touch-action:none;' +
      'background-image:radial-gradient(#E2E0D5 1px,transparent 1px);background-size:16px 16px}' +
    '#sa-lienzo{position:absolute;left:0;top:0;transform-origin:0 0}' +
    '.sa-m{position:absolute;display:flex;flex-direction:column;align-items:center;justify-content:center;border:2px solid #C9B79A;background:#fff;' +
      'border-radius:14px;color:var(--verde);cursor:grab;user-select:none;-webkit-user-select:none;touch-action:none;box-shadow:0 2px 6px rgba(57,74,50,.08)}' +
    '.sa-m.redonda{border-radius:50%}' +
    '.sa-m b{font-family:Fredoka,sans-serif;font-size:24px;font-weight:600;line-height:1}' +
    '.sa-m small{font-size:12px;color:#6C7161}' +
    '.sa-m.arr{cursor:grabbing;border-color:var(--verde);box-shadow:0 8px 20px rgba(57,74,50,.25);z-index:5}' +
    '.sa-m.ok{border-color:#3F6B34}' +
    '#sa-quitadas li{display:flex;justify-content:space-between;align-items:center;gap:10px}';
  document.head.appendChild(css);

  var D = { zonas: [], mesas: [] };
  var st = { zona: null, k: 1 };
  var REJILLA = 8;

  async function cargar() {
    var r = await Promise.all([
      q(sb.from('caja_zonas').select('*').order('orden')),
      q(sb.from('caja_mesas').select('*').order('orden'))
    ]);
    D = { zonas: r[0], mesas: r[1] };
    if (!st.zona || !D.zonas.some(function (z) { return z.id === st.zona; })) st.zona = (D.zonas[0] || {}).id;
  }

  function esqueleto() {
    $('t-sala').innerHTML =
      '<div class="row between"><div><h1 class="f">Plano de mesas</h1><div class="muted" id="sa-res"></div></div>' +
      '<div class="row"><button class="btn o s" id="sa-zona" type="button">+ Zona</button><button class="btn s" id="sa-new" type="button">+ Mesa</button></div></div>' +
      '<div class="pills" id="sa-zonas" style="margin-top:16px"></div>' +
      '<div id="sa-plano" style="margin-top:12px"><div id="sa-lienzo"></div></div>' +
      '<p class="muted">Arrastra una mesa para moverla (se guarda al soltarla). Toca una mesa para cambiar el nombre, los sitios, la forma o el tamaño. ' +
      'Las mesas no se borran: «Quitar del plano» la guarda abajo y la puedes volver a poner. Las iPads ven el plano nuevo cuando la caja vuelve a cargar los datos.</p>' +
      '<div class="card" id="sa-q" style="margin-top:12px"></div>';
    $('sa-new').addEventListener('click', function () { dlgMesa(null); });
    $('sa-zona').addEventListener('click', dlgZona);
    window.addEventListener('resize', function () { if (!$('t-sala').classList.contains('hidden')) escalar(); });
  }

  function activas() { return D.mesas.filter(function (m) { return m.activa && m.zona_id === st.zona; }); }

  function pintar() {
    var act = D.mesas.filter(function (m) { return m.activa; });
    $('sa-res').textContent = act.length + ' mesas · ' + act.reduce(function (t, m) { return t + (m.plazas || 0); }, 0) + ' sitios';
    $('sa-zonas').innerHTML = D.zonas.map(function (z) {
      var n = act.filter(function (m) { return m.zona_id === z.id; }).length;
      return '<button class="pill' + (z.id === st.zona ? ' on' : '') + '" data-z="' + z.id + '" type="button">' + esc(z.nombre) + ' <small style="opacity:.7">' + n + '</small></button>';
    }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('#sa-zonas [data-z]'), function (b) {
      b.addEventListener('click', function () { st.zona = b.dataset.z; pintar(); });
    });
    $('sa-lienzo').innerHTML = activas().map(function (m) {
      return '<div class="sa-m' + (m.forma === 'redonda' ? ' redonda' : '') + '" data-m="' + m.id + '" style="left:' + m.x + 'px;top:' + m.y + 'px;width:' + m.ancho + 'px;height:' + m.alto + 'px">' +
        '<b>' + esc(m.nombre) + '</b><small>' + m.plazas + ' sitios</small></div>';
    }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('#sa-lienzo [data-m]'), arrastrable);
    var fuera = D.mesas.filter(function (m) { return !m.activa; });
    $('sa-q').innerHTML = '<h2 class="f" style="margin:0 0 8px">Mesas quitadas</h2>' + (fuera.length
      ? '<ul class="lst" id="sa-quitadas">' + fuera.map(function (m) {
        var z = D.zonas.filter(function (x) { return x.id === m.zona_id; })[0] || {};
        return '<li><span><b>' + esc(m.nombre) + '</b> <span class="muted">· ' + esc(z.nombre || '') + ' · ' + m.plazas + ' sitios</span></span><button class="btn o s" data-poner="' + m.id + '" type="button">Volver a poner</button></li>';
      }).join('') + '</ul>'
      : '<p class="muted" style="margin:0">Ninguna.</p>');
    Array.prototype.forEach.call(document.querySelectorAll('#sa-q [data-poner]'), function (b) {
      b.addEventListener('click', async function () {
        b.disabled = true;
        try { await q(sb.from('caja_mesas').update({ activa: true }).eq('id', b.dataset.poner)); await recargar(); }
        catch (e) { b.disabled = false; A.fail(e); }
      });
    });
    escalar();
  }

  // el plano usa las mismas medidas que la caja (px); aquí se escala para que quepa en la pantalla
  function escalar() {
    var ms = activas();
    var W = Math.max.apply(null, ms.map(function (m) { return m.x + m.ancho; }).concat([700])) + 160;
    var H = Math.max.apply(null, ms.map(function (m) { return m.y + m.alto; }).concat([420])) + 120;
    var ancho = $('sa-plano').clientWidth || 800;
    st.k = Math.min(ancho / W, 1.4);
    $('sa-lienzo').style.width = W + 'px'; $('sa-lienzo').style.height = H + 'px';
    $('sa-lienzo').style.transform = 'scale(' + st.k + ')';
    $('sa-plano').style.height = Math.round(H * st.k) + 'px';
  }

  function arrastrable(el) {
    var m = D.mesas.filter(function (x) { return x.id === el.dataset.m; })[0];
    var ini = null;
    el.addEventListener('pointerdown', function (ev) {
      ev.preventDefault();
      el.setPointerCapture(ev.pointerId);
      ini = { px: ev.clientX, py: ev.clientY, x: m.x, y: m.y, movido: false };
    });
    el.addEventListener('pointermove', function (ev) {
      if (!ini) return;
      var dx = (ev.clientX - ini.px) / st.k, dy = (ev.clientY - ini.py) / st.k;
      if (!ini.movido && Math.abs(dx) + Math.abs(dy) < 6) return;
      ini.movido = true; el.classList.add('arr');
      var nx = Math.max(0, Math.round((ini.x + dx) / REJILLA) * REJILLA), ny = Math.max(0, Math.round((ini.y + dy) / REJILLA) * REJILLA);
      el.style.left = nx + 'px'; el.style.top = ny + 'px';
      ini.nx = nx; ini.ny = ny;
    });
    async function fin() {
      if (!ini) return;
      var r = ini; ini = null; el.classList.remove('arr');
      if (!r.movido) { dlgMesa(m); return; }
      if (r.nx === m.x && r.ny === m.y) return;
      try {
        await q(sb.from('caja_mesas').update({ x: r.nx, y: r.ny }).eq('id', m.id));
        m.x = r.nx; m.y = r.ny; el.classList.add('ok'); setTimeout(function () { el.classList.remove('ok'); }, 700);
        escalar();
      } catch (e) { el.style.left = m.x + 'px'; el.style.top = m.y + 'px'; A.fail(e); }
    }
    el.addEventListener('pointerup', fin);
    el.addEventListener('pointercancel', function () { if (ini) { el.style.left = m.x + 'px'; el.style.top = m.y + 'px'; el.classList.remove('arr'); ini = null; } });
  }

  // eerste vrije plek rechts/onder de bestaande tafels
  function sitioLibre(ancho, alto) {
    var ms = activas();
    for (var y = 32; y < 2000; y += 16) {
      for (var x = 32; x < 900; x += 16) {
        var choca = ms.some(function (m) { return x < m.x + m.ancho + 24 && x + ancho + 24 > m.x && y < m.y + m.alto + 24 && y + alto + 24 > m.y; });
        if (!choca) return { x: x, y: y };
      }
    }
    return { x: 32, y: 32 };
  }

  function siguienteNombre() {
    var nums = D.mesas.filter(function (m) { return m.zona_id === st.zona; }).map(function (m) { return parseInt(m.nombre, 10); }).filter(function (n) { return !isNaN(n); });
    return nums.length ? String(Math.max.apply(null, nums) + 1) : '1';
  }

  async function abiertaEn(mesaId) {
    var r = await q(sb.from('caja_pedidos').select('id').eq('mesa_id', mesaId).eq('estado', 'abierto').limit(1));
    return r.length > 0;
  }

  function dlgMesa(m) {
    var nueva = !m;
    m = m || { nombre: siguienteNombre(), plazas: 2, forma: 'cuadrada', ancho: 110, alto: 90, zona_id: st.zona };
    A.dlg('<h2 class="f">' + (nueva ? 'Nueva mesa' : 'Mesa ' + esc(m.nombre)) + '</h2>' +
      '<div class="form">' +
      '<label>Nombre o número<input id="x-n" maxlength="12" value="' + esc(m.nombre) + '"></label>' +
      '<label>Sitios<input id="x-pl" type="number" min="1" max="30" value="' + m.plazas + '"></label>' +
      '<label>Forma<select id="x-fo"><option value="cuadrada"' + (m.forma !== 'redonda' ? ' selected' : '') + '>Cuadrada</option><option value="redonda"' + (m.forma === 'redonda' ? ' selected' : '') + '>Redonda</option></select></label>' +
      '<label>Zona<select id="x-z">' + D.zonas.map(function (z) { return '<option value="' + z.id + '"' + (z.id === m.zona_id ? ' selected' : '') + '>' + esc(z.nombre) + '</option>'; }).join('') + '</select></label>' +
      '<label>Ancho<input id="x-an" type="number" min="60" max="400" step="10" value="' + m.ancho + '"></label>' +
      '<label>Alto<input id="x-al" type="number" min="60" max="400" step="10" value="' + m.alto + '"></label>' +
      '</div>' +
      '<div class="msg err" id="x-e"></div><div class="row"><button class="btn" id="x-ok" type="button">Guardar</button><button class="btn o" id="x-no" type="button">Cancelar</button>' +
      (nueva ? '' : '<button class="btn o s" id="x-quitar" type="button" style="margin-left:auto">Quitar del plano</button>') + '</div>');
    $('x-ok').addEventListener('click', async function () {
      var b = this; b.disabled = true; $('x-e').textContent = '';
      var nombre = $('x-n').value.trim(), plazas = Number($('x-pl').value), an = Number($('x-an').value), al = Number($('x-al').value), zona = $('x-z').value;
      function no(t) { $('x-e').textContent = t; b.disabled = false; }
      if (!nombre) return no('Falta el nombre.');
      if (!(plazas >= 1 && plazas <= 30)) return no('Los sitios tienen que ser entre 1 y 30.');
      if (!(an >= 60 && an <= 400 && al >= 60 && al <= 400)) return no('Ancho y alto entre 60 y 400.');
      if (D.mesas.some(function (x) { return x.id !== m.id && x.activa && x.zona_id === zona && x.nombre.toLowerCase() === nombre.toLowerCase(); })) return no('Ya hay una mesa con ese nombre en esta zona.');
      var forma = $('x-fo').value;
      if (forma === 'redonda') al = an;
      var row = { nombre: nombre, plazas: plazas, forma: forma, ancho: an, alto: al, zona_id: zona };
      try {
        if (nueva) {
          st.zona = zona;
          var p = sitioLibre(an, al);
          row.x = p.x; row.y = p.y; row.activa = true;
          row.orden = D.mesas.reduce(function (t, x) { return Math.max(t, x.orden || 0); }, 0) + 1;
          await q(sb.from('caja_mesas').insert(row));
        } else {
          if (zona !== m.zona_id) { var p2 = (st.zona = zona, sitioLibre(an, al)); row.x = p2.x; row.y = p2.y; }
          await q(sb.from('caja_mesas').update(row).eq('id', m.id));
        }
        A.closeDlg(); await recargar();
      } catch (e) { no(e.message); }
    });
    if (!nueva) {
      $('x-quitar').addEventListener('click', async function () {
        var b = this; b.disabled = true;
        try {
          if (await abiertaEn(m.id)) { $('x-e').textContent = 'Esta mesa tiene una cuenta abierta. Cóbrala o muévela antes de quitarla.'; b.disabled = false; return; }
          await q(sb.from('caja_mesas').update({ activa: false }).eq('id', m.id));
          A.closeDlg(); await recargar();
        } catch (e) { b.disabled = false; $('x-e').textContent = e.message; }
      });
    }
  }

  function dlgZona() {
    A.dlg('<h2 class="f">Nueva zona</h2><label>Nombre<input id="x-n" maxlength="20" placeholder="p. ej. Terraza 2"></label>' +
      '<div class="msg err" id="x-e"></div><div class="row"><button class="btn" id="x-ok" type="button">Guardar</button><button class="btn o" id="x-no" type="button">Cancelar</button></div>');
    $('x-ok').addEventListener('click', async function () {
      var n = $('x-n').value.trim(); if (!n) { $('x-e').textContent = 'Falta el nombre.'; return; }
      if (D.zonas.some(function (z) { return z.nombre.toLowerCase() === n.toLowerCase(); })) { $('x-e').textContent = 'Esa zona ya existe.'; return; }
      this.disabled = true;
      try {
        var r = await q(sb.from('caja_zonas').insert({ nombre: n, orden: D.zonas.reduce(function (t, z) { return Math.max(t, z.orden || 0); }, 0) + 1 }).select('id'));
        st.zona = r[0].id; A.closeDlg(); await recargar();
      } catch (e) { this.disabled = false; $('x-e').textContent = e.message; }
    });
  }

  async function recargar() { await cargar(); pintar(); }
  var listo = false;
  window.LumaCaja.sala = async function () {
    try {
      if (!listo) { esqueleto(); listo = true; }
      await recargar();
    } catch (e) { A.fail(e); }
  };
})();
