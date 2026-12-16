/* Luma · Admin · Exportar informes
   LumaExport.xlsx(nombre, hojas)  → descarga un Excel (.xlsx) de verdad, sin librerías externas.
   LumaExport.imprimir(html, titulo) → abre el diálogo de imprimir (o «Guardar como PDF») con el logo de Luma.

   hojas: [{ nombre: 'Productos', anchos: [40, 20, 12], filas: [[celda, …], …] }]
   celda: texto, número, null, o { v: valor, s: 'titulo' | 'negrita' | 'eur' | 'eur_negrita' | 'pct' | 'cabecera' } */
(function () {
  // ---------- ZIP (sin compresión) ----------
  var CRC = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

  function zip(archivos) { // [{ nombre, datos: string }]
    var enc = new TextEncoder(), partes = [], central = [], off = 0;
    var d = new Date(), hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    var fecha = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    archivos.forEach(function (f) {
      var nom = enc.encode(f.nombre), dat = enc.encode(f.datos), crc = crc32(dat);
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, hora, true); h.setUint16(12, fecha, true); h.setUint32(14, crc, true);
      h.setUint32(18, dat.length, true); h.setUint32(22, dat.length, true); h.setUint16(26, nom.length, true); h.setUint16(28, 0, true);
      partes.push(new Uint8Array(h.buffer), nom, dat);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, hora, true); c.setUint16(14, fecha, true); c.setUint32(16, crc, true);
      c.setUint32(20, dat.length, true); c.setUint32(24, dat.length, true); c.setUint16(28, nom.length, true);
      c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), nom);
      off += 30 + nom.length + dat.length;
    });
    var tamC = central.reduce(function (a, b) { return a + b.length; }, 0);
    var e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, archivos.length, true); e.setUint16(10, archivos.length, true);
    e.setUint32(12, tamC, true); e.setUint32(16, off, true);
    return new Blob(partes.concat(central, [new Uint8Array(e.buffer)]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  // ---------- XLSX ----------
  function x(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); }
  var ESTILO = { titulo: 1, negrita: 2, eur: 3, eur_negrita: 4, pct: 5, cabecera: 6, num: 7, num_negrita: 8 };
  function col(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function nombreHoja(s) { return String(s).replace(/[\\\/?*\[\]:]/g, ' ').slice(0, 31); }

  function hojaXml(h) {
    var filas = h.filas.map(function (f, r) {
      return '<row r="' + (r + 1) + '">' + f.map(function (c, i) {
        if (c === null || c === undefined || c === '') return '';
        var v = c, s = 0;
        if (typeof c === 'object') { v = c.v; s = ESTILO[c.s] || 0; }
        if (v === null || v === undefined || v === '') return s ? '<c r="' + col(i) + (r + 1) + '" s="' + s + '"/>' : '';
        var ref = col(i) + (r + 1) + '"' + (s ? ' s="' + s + '"' : '');
        if (typeof v === 'number' && isFinite(v)) return '<c r="' + ref + '><v>' + v + '</v></c>';
        return '<c r="' + ref + ' t="inlineStr"><is><t xml:space="preserve">' + x(v) + '</t></is></c>';
      }).join('') + '</row>';
    }).join('');
    var cols = (h.anchos || []).map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('');
    var fija = h.fijarFila ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="' + h.fijarFila + '" topLeftCell="A' + (h.fijarFila + 1) + '" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : '';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' + fija +
      (cols ? '<cols>' + cols + '</cols>' : '') + '<sheetData>' + filas + '</sheetData>' +
      '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/></worksheet>';
  }

  var ESTILOS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00\\ &quot;€&quot;"/><numFmt numFmtId="165" formatCode="0.0%"/></numFmts>' +
    '<fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="16"/><color rgb="FF394A32"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFF7F3E8"/><name val="Calibri"/></font></fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF394A32"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="9">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +                       // 0 normal
    '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +          // 1 titulo
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +          // 2 negrita
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' + // 3 eur
    '<xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>' + // 4 eur negrita
    '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' + // 5 pct
    '<xf numFmtId="0" fontId="3" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' + // 6 cabecera
    '<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +   // 7 num
    '<xf numFmtId="3" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>' + // 8 num negrita
    '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

  function xlsx(nombre, hojas) {
    var f = [
      { nombre: '[Content_Types].xml', datos: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        hojas.map(function (h, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '</Types>' },
      { nombre: '_rels/.rels', datos: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { nombre: 'xl/workbook.xml', datos: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
        hojas.map(function (h, i) { return '<sheet name="' + x(nombreHoja(h.nombre)) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets></workbook>' },
      { nombre: 'xl/_rels/workbook.xml.rels', datos: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        hojas.map(function (h, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') +
        '<Relationship Id="rId' + (hojas.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { nombre: 'xl/styles.xml', datos: ESTILOS }
    ].concat(hojas.map(function (h, i) { return { nombre: 'xl/worksheets/sheet' + (i + 1) + '.xml', datos: hojaXml(h) }; }));
    bajar(nombre, zip(f));
  }

  function bajar(nombre, blob) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
  }

  // ---------- Imprimir ----------
  var CSS_PRINT =
    '@page{size:A4;margin:14mm 12mm}' +
    '*{box-sizing:border-box}body{margin:0;font-family:Figtree,system-ui,-apple-system,sans-serif;color:#2B3326;font-size:11pt}' +
    'header{display:flex;align-items:center;gap:14px;border-bottom:2px solid #394A32;padding-bottom:10px;margin-bottom:14px}' +
    'header .flor{width:46px;height:46px}header .marca{height:40px}' +
    'header .t{margin-left:auto;text-align:right}header h1{font-family:Fredoka,sans-serif;font-size:18pt;margin:0;color:#394A32}' +
    'header .p{font-size:10.5pt;color:#565B4C;margin-top:2px}' +
    '.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:14px}' +
    '.kpi{border:1px solid #DCDACB;border-radius:8px;padding:7px 9px}.kpi .l{font-size:9pt;color:#6C7161}.kpi .n{font-family:Fredoka,sans-serif;font-size:15pt;font-weight:600;color:#394A32}' +
    'h2{font-family:Fredoka,sans-serif;font-size:13pt;color:#394A32;margin:16px 0 6px}' +
    '.dos{display:grid;grid-template-columns:1fr 1fr;gap:16px}' +
    'table{width:100%;border-collapse:collapse;font-size:10pt}th{background:#394A32;color:#F7F3E8;text-align:left;padding:5px 7px;font-weight:700}' +
    'td{padding:4px 7px;border-bottom:1px solid #ECEAE1}tr:nth-child(even) td{background:#F7F5EE}.num{text-align:right;white-space:nowrap}' +
    'tfoot td{font-weight:700;border-top:2px solid #394A32;background:#fff!important}thead{display:table-header-group}tr{break-inside:avoid}' +
    '.nota{font-size:9pt;color:#6C7161;margin-top:6px}footer{margin-top:18px;font-size:8.5pt;color:#8B8E80;border-top:1px solid #DCDACB;padding-top:6px}' +
    '*{-webkit-print-color-adjust:exact;print-color-adjust:exact}';

  function imprimir(cuerpo, titulo) {
    var base = new URL('../', location.href).href;
    var fr = document.createElement('iframe');
    fr.setAttribute('aria-hidden', 'true');
    fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    document.body.appendChild(fr);
    var doc = fr.contentDocument;
    doc.open();
    doc.write('<!doctype html><html lang="es"><head><meta charset="utf-8"><base href="' + base + '"><title>' + x(titulo) + '</title>' +
      '<style>' + CSS_PRINT + '</style></head><body>' + cuerpo + '</body></html>');
    doc.close();
    var hecho = false;
    function ir() {
      if (hecho) return; hecho = true;
      fr.contentWindow.focus(); fr.contentWindow.print();
      setTimeout(function () { fr.remove(); }, 60000);
    }
    var imgs = Array.prototype.slice.call(doc.images), faltan = imgs.length;
    if (!faltan) setTimeout(ir, 50);
    imgs.forEach(function (im) { if (im.complete) { if (!--faltan) setTimeout(ir, 50); } else { im.onload = im.onerror = function () { if (!--faltan) setTimeout(ir, 50); }; } });
    setTimeout(ir, 3000);
  }

  function cabecera(titulo, sub) {
    return '<header><img class="flor" src="home-assets/luma-flower.webp" alt=""><img class="marca" src="home-assets/luma-wordmark.webp" alt="Luma Brunch">' +
      '<div class="t"><h1>' + x(titulo) + '</h1><div class="p">' + x(sub) + '</div></div></header>';
  }

  window.LumaExport = { xlsx: xlsx, imprimir: imprimir, cabecera: cabecera, esc: x };
})();
