(function () {
  'use strict';

  var formatMoney = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
  var formatDate = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeZone: 'Europe/Madrid' });
  var statuses = { identified: 'Leído', insufficient_detail: 'Sin detalle suficiente', review: 'Sin líneas de producto', approved: 'Leído' };
  var client;
  var version = 0;
  var detailVersion = 0;
  var monthVersion = 0;
  var productVersion = 0;
  var historyVersion = 0;
  var aliasVersion = 0;
  var aliasDetailVersion = 0;
  var hqVersion = 0;
  var products = [];
  var formatPercent = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1, signDisplay: 'exceptZero' });
  var formatValue = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 });
  var formatPrice = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 4 });
  var unitLabels = { kg: 'kg', l: 'l', stuk: 'ud.', verpakking: 'envase' };

  function element(tag, value) {
    var node = document.createElement(tag);
    if (value !== undefined) node.textContent = value;
    return node;
  }

  function money(cents) {
    return Number.isSafeInteger(cents) ? formatMoney.format(cents / 100) : '—';
  }

  function appendCells(row, values) {
    values.forEach(function (value) { row.append(element('td', String(value))); });
  }

  function reset() {
    version++;
    hqVersion++;
    var hqCounts = document.getElementById('compras-hq-counts');
    if (hqCounts) {
      hqCounts.replaceChildren();
      document.getElementById('compras-hq-status').textContent = '';
    }
    detailVersion++;
    monthVersion++;
    productVersion++;
    historyVersion++;
    aliasVersion++;
    aliasDetailVersion++;
    document.getElementById('compras-aliases').replaceChildren();
    document.getElementById('compras-alias-detail').replaceChildren();
    document.getElementById('compras-alias-message').textContent = '';
    products = [];
    reviewRecords.clear();
    document.getElementById('compras-products').replaceChildren();
    document.getElementById('compras-product-detail').replaceChildren();
    document.getElementById('compras-product-message').textContent = '';
    document.getElementById('compras-prices').replaceChildren();
    document.getElementById('compras-month-message').textContent = '';
    document.getElementById('compras-docs').replaceChildren();
    document.getElementById('compras-detail').replaceChildren();
    document.getElementById('compras-message').textContent = '';
  }

  function showOCR(panel, extraction) {
    var heading = element('h2', 'Revisión de la lectura OCR');
    var summary = element('p', [extraction.supplier, extraction.invoiceNumber, extraction.invoiceDate]
      .filter(Boolean).join(' · '));
    var totals = element('p', 'Total impreso: ' + money(extraction.grossCents) +
      ' · Base de líneas reconocidas: ' + money(extraction.netCents));
    var warning = element('p', 'Incluye solo alimentos, bebidas e ingredientes de la carta. En tickets mixtos, revisa cada línea por separado. Verifica los envases y los precios unitarios antes de aprobar.');
    var issues = element('ul');
    (extraction.issues || []).forEach(function (issue) { issues.append(element('li', issue)); });
    var table = element('table');
    var head = table.createTHead().insertRow();
    ['Página', 'Referencia', 'Descripción', 'Cantidad impresa', 'Base OCR', 'Importe con IVA', 'IVA', 'Uso en la carta'].forEach(function (label) {
      var cell = element('th', label);
      cell.scope = 'col';
      head.append(cell);
    });
    var rows = table.createTBody();
    var classifications = (extraction.lines || []).map(function (line, index) {
      var row = rows.insertRow();
      appendCells(row, [line.page, line.reference, line.description,
        line.invoicedUnits ?? '—', line.netMills == null ? '—' : formatPrice.format(line.netMills / 1000),
        money(line.grossCents), line.ivaPercent == null ? '—' : line.ivaPercent + '%']);
      var classification = element('select');
      classification.setAttribute('aria-label', 'Línea ' + (index + 1) + ': ' + line.description);
      [['?', 'Por revisar'], ['S', 'Producto de carta'], ['N', 'Fuera de la carta']].forEach(function (item) {
        var option = element('option', item[1]);
        option.value = item[0];
        classification.append(option);
      });
      row.insertCell().append(classification);
      return classification;
    });
    var wrap = element('div');
    wrap.className = 'tbl';
    wrap.append(table);
    panel.replaceChildren(heading, summary, totals, warning, issues, wrap);
    heading.tabIndex = -1;
    heading.focus();
    return classifications;
  }

  var decisionLabels = {
    source_checked: 'Fuente comprobada',
    approved: 'Aprobar e incluir en precios e informes',
    needs_evidence: 'Falta documentación',
    out_of_scope: 'Fuera del alcance',
  };
  var reviewRecords = new Map();

  function appendDecisionForm(panel, id, statusCell, current, classifications, verifiedLines) {
    var previous = reviewRecords.get(id);
    var form = element('form');
    form.className = 'card';
    var outcome = element('select');
    var placeholder = element('option', 'Seleccionar resultado');
    placeholder.value = '';
    outcome.append(placeholder);
    outcome.required = true;
    Object.entries(decisionLabels).forEach(function (item) {
      var option = element('option', item[1]);
      option.value = item[0];
      outcome.append(option);
    });
    outcome.value = previous ? previous.uitkomst : '';
    var outcomeLabel = element('label', 'Resultado ');
    outcomeLabel.append(outcome);
    var note = element('textarea');
    note.required = true;
    note.maxLength = 600;
    var previousNote = previous?.toelichting ?? '';
    var recorded = /\n\[Carta OCR: ([SN?]+)\]$/.exec(previousNote);
    note.value = recorded ? previousNote.slice(0, recorded.index) : previousNote;
    if (recorded?.[1].length === classifications.length) {
      classifications.forEach(function (field, index) { field.value = recorded[1][index]; });
    }
    var noteLabel = element('label', 'Motivo ');
    noteLabel.append(note);
    var menuLines = element('fieldset');
    menuLines.append(element('legend', 'Líneas verificadas para la carta'));
    if (!verifiedLines.length) {
      menuLines.append(element('p', 'Este documento todavía no tiene líneas con un coste neto verificado.'));
    }
    var approvalInputs = verifiedLines.map(function (line) {
      var input = element('input');
      input.type = 'checkbox';
      input.checked = line.goedgekeurd;
      input.value = line.bronregel;
      var label = element('label');
      label.append(input, ' ' + line.omschrijving + ' · ' + money(line.netto_cent));
      var row = element('div');
      row.append(label);
      menuLines.append(row);
      return input;
    });
    function updateApprovalConfirmation() {
      menuLines.hidden = outcome.value !== 'approved';
    }
    outcome.addEventListener('change', updateApprovalConfirmation);
    updateApprovalConfirmation();
    var save = element('button', 'Guardar revisión');
    save.type = 'submit';
    var status = element('p');
    status.setAttribute('role','status');
    form.append(element('h3','Revisión de la fuente'), outcomeLabel, noteLabel, menuLines, save, status);
    form.onsubmit = async function (event) {
      event.preventDefault();
      if (save.disabled || !outcome.value || !note.value.trim()) return;
      var selected = outcome.value;
      var explanation = note.value.trim();
      var lineReview = classifications.map(function (field) { return field.value; }).join('');
      var approvedLines = approvalInputs.filter(function (input) { return input.checked; })
        .map(function (input) { return Number(input.value); });
      if (selected === 'approved' && !approvedLines.length) {
        status.textContent = 'Selecciona al menos una línea verificada para la carta.';
        return;
      }
      if (/[SN]/.test(lineReview)) explanation += '\n[Carta OCR: ' + lineReview + ']';
      if (explanation.length > 600) {
        status.textContent = 'Acorta el motivo para guardar también la revisión de las líneas.';
        return;
      }
      save.disabled = true;
      try {
        var result = selected === 'approved'
          ? await client.rpc('inkoop_keur_kaartregels_goed', {
            p_drive_id:id, p_bronregels:approvedLines, p_toelichting:explanation,
          })
          : await client.rpc('inkoop_beoordeel_document', {
            p_drive_id:id, p_uitkomst:selected, p_toelichting:explanation,
          });
        if (result.error) throw result.error;
        if (current !== detailVersion) return;
        reviewRecords.set(id,{uitkomst:selected,toelichting:explanation});
        if (selected !== 'approved') approvalInputs.forEach(function (input) { input.checked = false; });
        statusCell.textContent = selected === 'approved' ? statuses.approved : decisionLabels[selected];
        status.textContent = 'Revisión guardada.';
      } catch (error) {
        if (current === detailVersion) status.textContent = error.code === '23514' && selected === 'approved'
          ? 'Para aprobar el documento, primero debe tener líneas de compra verificadas.'
          : 'No se pudo guardar la revisión.';
      } finally {
        if (current === detailVersion) save.disabled = false;
      }
    };
    panel.append(form);
  }

  async function showDetails(id, statusCell) {
    var current = ++detailVersion;
    var panel = document.getElementById('compras-detail');
    panel.replaceChildren(element('p', 'Cargando revisión…'));
    try {
      var [result, verified] = await Promise.all([
        client.rpc('inkoop_makro_controle', { p_drive_id: id }),
        client.rpc('inkoop_verifieerbare_kaartregels', { p_drive_id: id }),
      ]);
      if (current !== detailVersion) return;
      if (result.error || verified.error) throw result.error || verified.error;
      var data = result.data;
      if (!data) {
        var ocr = await client.rpc('inkoop_ocr_controle', { p_drive_id: id });
        if (current !== detailVersion) return;
        if (ocr.error) throw ocr.error;
        var classifications = [];
        if (ocr.data) classifications = showOCR(panel, ocr.data);
        else panel.replaceChildren(element('p', 'Este documento no tiene un detalle de revisión disponible.'));
        return;
      }
      var heading = element('h2', 'Revisión Makro');
      var summary = element('p', 'Base: ' + money(data.netCents) + ' · IVA: ' + money(data.ivaCents) + ' · Total: ' + money(data.totalCents));
      var issues = element('ul');
      var issueLabels = {
        'Kortingen sluiten niet aan': 'Los descuentos extraídos no coinciden con el total de descuentos.',
        'Factuurtotalen sluiten niet aan': 'Los importes extraídos no coinciden con los totales de la factura.',
        'Korting hoger dan regelbedrag': 'El descuento supera el importe de una línea.',
      };
      (data.issues || []).forEach(function (issue) { issues.append(element('li', issueLabels[issue] || issue)); });
      var table = element('table');
      var header = table.createTHead().insertRow();
      ['Línea de origen', 'Producto', 'Importe previo', 'Descuento', 'Importe neto', 'IVA'].forEach(function (label) {
        var cell = element('th', label);
        cell.scope = 'col';
        header.append(cell);
      });
      var body = table.createTBody();
      (data.lines || []).forEach(function (line) {
        appendCells(body.insertRow(), [line.sourceLine, line.description, money(line.beforeDiscountCents),
          money(line.discountCents), money(line.netCents), line.ivaPercent == null ? '—' : line.ivaPercent + '%']);
      });
      var wrap = element('div');
      wrap.className = 'tbl';
      wrap.append(table);
      panel.replaceChildren(heading, summary, issues, wrap);
      heading.tabIndex = -1;
      heading.focus();
    } catch (error) {
      if (current === detailVersion) panel.replaceChildren(element('p', 'No se pudo cargar la revisión.'));
    }
  }

  function formatNumber(value, formatter, suffix) {
    return value == null || !Number.isFinite(Number(value)) ? '—' :
      formatter.format(Number(value)) + (suffix || '');
  }

  async function showMonth(month) {
    var current = ++monthVersion;
    var message = document.getElementById('compras-month-message');
    var body = document.getElementById('compras-prices');
    body.replaceChildren();
    if (!/^\d{4}-\d{2}$/.test(month)) {
      message.textContent = 'Selecciona un mes.';
      return;
    }
    message.textContent = 'Cargando precios…';
    try {
      var result = await client.rpc('inkoop_maandprijzen', { p_maand: month + '-01' });
      if (current !== monthVersion) return;
      if (result.error) throw result.error;
      var rows = result.data || [];
      message.textContent = rows.length ? '' : 'No hay compras de catálogo para este mes.';
      rows.forEach(function (item) {
        var unit = unitLabels[item.eenheid] || item.eenheid;
        appendCells(body.insertRow(), [item.productnaam, item.categorie,
          formatNumber(item.gewogen_prijs, formatPrice, '/' + unit),
          formatNumber(item.vergelijkbare_hoeveelheid, formatValue, ' ' + unit),
          formatNumber(item.netto_kosten, formatMoney), item.regels_zonder_vergelijkbare_prijs]);
      });
    } catch (error) {
      if (current === monthVersion) message.textContent = 'No se pudieron cargar los precios mensuales.';
    }
  }

  function madridDate() {
    return new Intl.DateTimeFormat('sv-SE', {
      year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Madrid',
    }).format(new Date());
  }

  function displayDate(date) {
    return date ? formatDate.format(new Date(date + 'T12:00:00Z')) : '—';
  }

  function driveLink(id) {
    var link = element('a', 'Abrir en Drive');
    link.href = 'https://drive.google.com/file/d/' + encodeURIComponent(id) + '/view';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  }

  function chartHistory(rows, unit) {
    var canvas = element('canvas');
    canvas.width = 920;
    canvas.height = 260;
    canvas.style.width = '100%';
    canvas.style.height = 'auto';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Evolución del precio pagado en euros por ' + unit);
    var context = canvas.getContext('2d');
    var values = rows.slice().reverse().map(function (row) {
      return [Date.parse(row.aankoopdatum), Number(row.prijs)];
    });
    var first = values[0][0];
    var last = values[values.length - 1][0];
    var minimum = values.reduce(function (a, point) { return Math.min(a, point[1]); }, Infinity);
    var maximum = values.reduce(function (a, point) { return Math.max(a, point[1]); }, -Infinity);
    var span = maximum - minimum;
    var startX = 105, endX = 895, startY = 25, endY = 210;
    var theme = getComputedStyle(document.getElementById('t-compras'));
    context.font = '17px sans-serif';
    function position(point) {
      return [
        last === first ? (startX + endX) / 2 : startX + (point[0] - first) / (last - first) * (endX - startX),
        span === 0 ? (startY + endY) / 2 : endY - (point[1] - minimum) / span * (endY - startY),
      ];
    }
    context.fillStyle = theme.color;
    context.strokeStyle = theme.color;
    context.globalAlpha = 0.45;
    context.beginPath();
    context.moveTo(startX, startY);
    context.lineTo(startX, endY);
    context.lineTo(endX, endY);
    context.stroke();
    context.globalAlpha = 1;
    context.fillText(formatPrice.format(maximum), 8, span === 0 ? (startY + endY) / 2 : startY + 6);
    if (span !== 0) context.fillText(formatPrice.format(minimum), 8, endY);
    context.fillText(displayDate(rows[rows.length - 1].aankoopdatum), startX, 242);
    if (first !== last) {
      context.textAlign = 'right';
      context.fillText(displayDate(rows[0].aankoopdatum), endX, 242);
    }
    context.strokeStyle = theme.getPropertyValue('--terracota').trim() || '#9d4f3d';
    context.fillStyle = context.strokeStyle;
    context.lineWidth = 3;
    context.beginPath();
    values.forEach(function (point, index) {
      var xy = position(point);
      if (index) context.lineTo(xy[0], xy[1]);
      else context.moveTo(xy[0], xy[1]);
    });
    context.stroke();
    values.forEach(function (point) {
      var xy = position(point);
      context.beginPath();
      context.arc(xy[0], xy[1], 3, 0, Math.PI * 2);
      context.fill();
    });
    return canvas;
  }

  function rangeStart(end, months) {
    var date = new Date(end + 'T12:00:00Z');
    if (!months) date.setUTCDate(date.getUTCDate() - 29);
    else {
      var day = date.getUTCDate();
      date.setUTCDate(1);
      date.setUTCMonth(date.getUTCMonth() - months);
      var lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
      date.setUTCDate(Math.min(day, lastDay));
    }
    return date.toISOString().slice(0, 10);
  }

  async function showHistory(product) {
    var current = ++historyVersion;
    var panel = document.getElementById('compras-product-detail');
    var title = element('h3', product.productnaam);
    var since = element('input');
    var until = element('input');
    since.type = 'date';
    until.type = 'date';
    var sinceLabel = element('label', 'Desde ');
    var untilLabel = element('label', 'Hasta ');
    sinceLabel.append(since);
    untilLabel.append(until);
    var controls = element('div');
    controls.className = 'row';
    var range = element('select');
    [['all', 'Todo'], ['year', 'Este año'], ['previousYear', 'Año anterior'], ['30', 'Últimos 30 días'], ['3', 'Últimos 3 meses'],
      ['6', 'Últimos 6 meses'], ['12', 'Últimos 12 meses'], ['custom', 'Personalizado']]
      .forEach(function (option) {
        var item = element('option', option[1]);
        item.value = option[0];
        range.append(item);
      });
    var rangeLabel = element('label', 'Periodo ');
    rangeLabel.append(range);
    controls.append(rangeLabel, sinceLabel, untilLabel);
    var body = element('div');
    body.setAttribute('role', 'status');
    panel.replaceChildren(title, controls, body);

    async function load() {
      var request = ++historyVersion;
      current = request;
      if (since.value && until.value && since.value > until.value) {
        body.replaceChildren(element('p', 'Selecciona un intervalo de fechas válido.'));
        return;
      }
      body.replaceChildren(element('p', 'Cargando historial…'));
      try {
        var result = await client.rpc('inkoop_producthistorie', {
          p_product_id: product.product_id, p_vanaf: since.value || null, p_tot: until.value || null,
        });
        if (request !== historyVersion) return;
        if (result.error) throw result.error;
        var rows = result.data || [];
        if (!rows.length) {
          body.replaceChildren(element('p', 'No hay precios comparables en este intervalo.'));
          return;
        }
        var table = element('table');
        var head = table.createTHead().insertRow();
        ['Fecha de compra', 'Proveedor', 'Cantidad', 'Precio pagado', 'Coste neto', 'Documento'].forEach(function (name) {
          var cell = element('th', name);
          cell.scope = 'col';
          head.append(cell);
        });
        var group = table.createTBody();
        var unit = unitLabels[product.eenheid] || product.eenheid;
        rows.forEach(function (item) {
          var row = group.insertRow();
          appendCells(row, [displayDate(item.aankoopdatum), item.leverancier,
            formatNumber(item.hoeveelheid, formatValue, ' ' + unit),
            formatNumber(item.prijs, formatPrice, '/' + unit), formatNumber(item.netto_kosten, formatMoney)]);
          var source = row.insertCell();
          if (item.drive_id) source.append(driveLink(item.drive_id));
        });
        var wrap = element('div');
        wrap.className = 'card tbl';
        wrap.append(table);
        body.replaceChildren(chartHistory(rows, unit), wrap);
      } catch (error) {
        if (request === historyVersion) body.replaceChildren(element('p', 'No se pudo cargar el historial.'));
      }
    }

    range.onchange = function () {
      if (range.value !== 'custom') {
        var lastDay = madridDate();
        var year = Number(lastDay.slice(0, 4));
        if (range.value === 'year' || range.value === 'previousYear') {
          var selectedYear = range.value === 'year' ? year : year - 1;
          since.value = selectedYear + '-01-01';
          until.value = selectedYear === year ? lastDay : selectedYear + '-12-31';
        } else {
          since.value = range.value === 'all' ? '' : rangeStart(lastDay, range.value === '30' ? 0 : Number(range.value));
          until.value = range.value === 'all' ? '' : lastDay;
        }
      }
      if (current === historyVersion) load();
    };
    since.onchange = until.onchange = function () {
      range.value = 'custom';
      if (current === historyVersion) load();
    };
    title.tabIndex = -1;
    title.focus();
    await load();
  }

  // Categorías cerradas al abrir la página; se abren una a una (o todas al buscar).
  var expandedProductCategories = new Set();

  function renderProducts() {
    var body = document.getElementById('compras-products');
    var message = document.getElementById('compras-product-message');
    var search = document.getElementById('compras-product-search').value.trim().toLocaleLowerCase('es');
    var results = products.filter(function (product) {
      return [product.productnaam, product.categorie, product.leverancier].some(function (value) {
        return value && value.toLocaleLowerCase('es').includes(search);
      });
    });
    body.replaceChildren();
    message.textContent = results.length ? '' : 'No hay productos para mostrar.';
    results.sort(function (a,b) {
      return a.categorie.localeCompare(b.categorie,'es') || a.productnaam.localeCompare(b.productnaam,'es');
    });
    var category;
    var categoryRows;
    var categoryExpanded;
    results.forEach(function (product) {
      if (category !== product.categorie) {
        category = product.categorie;
        const categoryName = category;
        const rows = [];
        categoryRows = rows;
        categoryExpanded = Boolean(search) || expandedProductCategories.has(categoryName);
        var label = element('th');
        label.colSpan = 8;
        var toggle = element('button');
        toggle.type = 'button';
        toggle.setAttribute('aria-label', categoryName);
        function setExpanded(expanded) {
          toggle.setAttribute('aria-expanded', String(expanded));
          toggle.textContent = (expanded ? '▾ ' : '▸ ') + categoryName;
          rows.forEach(function (row) { row.hidden = !expanded; });
        }
        setExpanded(categoryExpanded);
        toggle.onclick = function () {
          var expanded = toggle.getAttribute('aria-expanded') !== 'true';
          if (!search) {
            if (expanded) expandedProductCategories.add(categoryName);
            else expandedProductCategories.delete(categoryName);
          }
          setExpanded(expanded);
        };
        label.append(toggle);
        body.insertRow().append(label);
      }
      var row = body.insertRow();
      categoryRows.push(row);
      row.hidden = !categoryExpanded;
      var name = row.insertCell();
      name.append(element('span', product.productnaam));
      if (product.verpakking) name.append(element('br'), element('small', product.verpakking));
      var unit = unitLabels[product.eenheid] || product.eenheid;
      appendCells(row, [product.leverancier || '—', unit]);
      row.insertCell().append(element('strong', formatNumber(product.prijs_ex_iva, formatPrice, '/' + unit)));
      var incl = row.insertCell();
      incl.textContent = formatNumber(product.prijs_incl_iva, formatPrice, '/' + unit);
      incl.title = 'IVA ' + product.iva_percentage + '%' + (product.iva_bron === 'geschat' ? ' (estimado)' : ' (factura)');
      if (product.iva_bron === 'geschat') incl.textContent += ' *';
      appendCells(row, [displayDate(product.aankoopdatum), formatNumber(product.vorige_prijs_ex_iva, formatPrice, '/' + unit)]);
      var change = row.insertCell();
      change.textContent = formatNumber(product.prijsverschil_pct, formatPercent, '%');
      if (Number(product.prijsverschil_pct) > 0) change.style.color = 'var(--terracota, #9d3326)';
      if (Number(product.prijsverschil_pct) < 0) change.style.color = 'var(--verde, #236034)';
    });
  }

  async function loadProducts() {
    var current = ++productVersion;
    var message = document.getElementById('compras-product-message');
    var search = document.getElementById('compras-product-search');
    search.disabled = true;
    search.oninput = renderProducts;
    message.textContent = 'Cargando productos…';
    try {
      var result = await client.rpc('inkoop_eenheidsprijzen', { p_peildatum: madridDate() });
      if (current !== productVersion) return;
      if (result.error) throw result.error;
      products = result.data || [];
      search.disabled = false;
      renderProducts();
      var requested = new URLSearchParams(location.search).get('producto');
      if (!requested || document.getElementById('t-compras').classList.contains('hidden')) return;
      var product = products.find(function (item) { return String(item.product_id) === requested; });
      if (product && !document.getElementById('compras-product-detail').hasChildNodes()) showHistory(product);
    } catch (error) {
      if (current === productVersion) message.textContent = 'No se pudieron cargar los productos.';
    }
  }

  async function selectAlias(alias) {
    var current = ++aliasDetailVersion;
    var panel = document.getElementById('compras-alias-detail');
    panel.replaceChildren(element('p', 'Buscando productos compatibles…'));
    try {
      var result = await client.rpc('inkoop_alias_producten', { p_entiteit: alias.entiteit, p_eenheid: alias.eenheid });
      if (current !== aliasDetailVersion) return;
      if (result.error) throw result.error;
      var options = result.data || [];
      if (!options.length) {
        panel.replaceChildren(element('p', 'No hay productos compatibles en el catálogo.'));
        return;
      }
      var form = element('form');
      form.className = 'card';
      var title = element('h3', alias.voorbeeld + ' · ' + alias.leverancier);
      var field = element('label', 'Producto ');
      var choose = element('select');
      var placeholder = element('option', 'Seleccionar producto');
      placeholder.value = '';
      choose.required = true;
      choose.append(placeholder);
      options.forEach(function (product) {
        var option = element('option', product.naam + (product.specificatie ? ' · ' + product.specificatie : ''));
        option.value = String(product.product_id);
        choose.append(option);
      });
      field.append(choose);
      var button = element('button', 'Confirmar alias');
      button.type = 'submit';
      var info = element('p');
      info.setAttribute('role', 'status');
      form.append(title, field, button, info);
      form.onsubmit = async function (event) {
        event.preventDefault();
        if (!choose.value || button.disabled) return;
        button.disabled = true;
        try {
          var saved = await client.rpc('inkoop_bevestig_alias', {
            p_product_id: choose.value, p_leverancier: alias.leverancier, p_sleutel: alias.sleutel,
          });
          if (current !== aliasDetailVersion) return;
          if (saved.error) throw saved.error;
          panel.replaceChildren(element('p', 'Alias guardado. Líneas vinculadas: ' + saved.data + '.'));
          loadAliases();
          loadProducts();
          showMonth(document.getElementById('compras-month').value);
        } catch (error) {
          if (current === aliasDetailVersion) {
            info.textContent = 'No se pudo confirmar el alias. Actualiza la lista y comprueba la asociación.';
            button.disabled = false;
          }
        }
      };
      panel.replaceChildren(form);
      choose.focus();
    } catch (error) {
      if (current === aliasDetailVersion) panel.replaceChildren(element('p', 'No se pudieron cargar los productos compatibles.'));
    }
  }

  async function loadAliases() {
    var current = ++aliasVersion;
    var message = document.getElementById('compras-alias-message');
    var body = document.getElementById('compras-aliases');
    message.textContent = 'Cargando alias…';
    try {
      var result = await client.rpc('inkoop_openstaande_aliassen');
      if (current !== aliasVersion) return;
      if (result.error) throw result.error;
      var rows = result.data || [];
      body.replaceChildren();
      message.textContent = rows.length ? '' : 'No hay alias con unidad confirmada pendientes de revisión.';
      rows.forEach(function (alias) {
        var row = body.insertRow();
        appendCells(row, [alias.voorbeeld, alias.leverancier, unitLabels[alias.eenheid] || alias.eenheid, alias.aantal]);
        var button = element('button', 'Vincular producto');
        button.type = 'button';
        button.onclick = function () { selectAlias(alias); };
        row.insertCell().append(button);
      });
    } catch (error) {
      if (current === aliasVersion) message.textContent = 'No se pudieron cargar los alias.';
    }
  }

  function bindClient(adminClient) {
    if (client) return;
    client = adminClient;
    client.auth.onAuthStateChange(function (event) { if (event === 'SIGNED_OUT') reset(); });
  }

  async function openHQ(adminClient, entity) {
    bindClient(adminClient);
    var current = ++hqVersion;
    var status = document.getElementById('compras-hq-status');
    var counts = document.getElementById('compras-hq-counts');
    counts.replaceChildren();
    status.textContent = 'Cargando estado de compras…';
    document.getElementById('compras-hq-open').onclick = function () {
      document.querySelector('nav [data-tab="compras"]').click();
    };
    try {
      var result = await client.rpc('inkoop_agent_status', { p_entiteit: entity });
      if (current !== hqVersion) return;
      if (result.error) throw result.error;
      var data = result.data;
      if (!data) throw new Error('Estado vacío');
      status.textContent = data.lastIngestAt ? 'Último documento: ' + formatDate.format(new Date(data.lastIngestAt)) :
        'Todavía no hay documentos procesados.';
      var notices = data.notificationStates || {};
      [
        ['Documentos registrados', data.documents],
        ['Documentos por revisar', data.documentsForReview],
        ['Compras identificadas', data.purchases],
        ['Productos de catálogo', data.catalogProducts],
        ['Líneas sin producto', data.unmatchedLines],
        ['Avisos por enviar', notices.pending || 0],
        ['Avisos por verificar', (notices.claimed || 0) + (notices.review || 0)],
      ].forEach(function (item) { counts.append(element('dt', item[0]), element('dd', item[1])); });
    } catch (error) {
      if (current === hqVersion) status.textContent = 'No se pudo consultar el estado de compras.';
    }
  }

  async function open(adminClient) {
    bindClient(adminClient);
    reset();
    loadProducts();
    loadAliases();
    var month = document.getElementById('compras-month');
    if (!month.value) {
      month.value = madridDate().slice(0, 7);
    }
    month.onchange = function () { showMonth(month.value); };
    showMonth(month.value);
    var current = version;
    var message = document.getElementById('compras-message');
    var body = document.getElementById('compras-docs');
    message.textContent = 'Cargando documentos…';
    try {
      var responses = await Promise.all([
        client.rpc('inkoop_documentstatus'), client.rpc('inkoop_documentbeoordelingen'),
      ]);
      if (current !== version) return;
      var result = responses[0];
      if (result.error) throw result.error;
      reviewRecords = new Map((responses[1].data || []).map(function (row) { return [row.drive_id,row]; }));
      var rows = result.data || [];
      message.textContent = rows.length ? '' : 'Todavía no hay documentos procesados.';
      rows.forEach(function (data) {
        var row = body.insertRow();
        row.insertCell().append(driveLink(data.drive_id));
        var date = new Date(data.geregistreerd_op);
        var decision = reviewRecords.get(data.drive_id);
        var statusCell = row.insertCell();
        statusCell.textContent = data.status === 'approved' ? statuses.approved
          : (decision && decisionLabels[decision.uitkomst]) || statuses[data.status] || '—';
        appendCells(row, [data.aantal_aankopen, Number.isNaN(date.valueOf()) ? '—' : formatDate.format(date)]);
        var actions = row.insertCell();
        if (Object.hasOwn(statuses, data.status)) {
          var button = element('button', 'Ver detalle');
          button.type = 'button';
          button.addEventListener('click', function () { showDetails(data.drive_id,statusCell); });
          actions.append(button);
        }
      });
    } catch (error) {
      if (current === version) message.textContent = 'No se pudieron cargar los documentos de compra.';
    }
  }

  window.LumaCompras = { open: open, openHQ: openHQ };
}());
