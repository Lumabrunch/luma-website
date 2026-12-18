/* Luma Brunch: bezoekmeting + cookiemelding.
   Geladen op /, /en/, /nl/, /carta/ en de privacypagina's. NOOIT op /admin/ of /fichar/.
   Er gaat niets naar Google Analytics of Clarity voordat de bezoeker op Accepteren klikt.
   Zonder ID's hieronder doet dit bestand niets en is er ook geen cookiemelding.
   Eigen bezoek uitsluiten: open één keer luma-brunch.es/?medir=no (weer aan: ?medir=si). */
(() => {
  'use strict';
  const ID = { ga: 'G-TED2TE7Q6T', clarity: 'zuzou8m8uu' };   // ga: 'G-XXXXXXXXXX', clarity: project-ID

  // Alleen lokaal: test-ID's, bv. localStorage 'luma-meting-test' = {"ga":"G-TEST","clarity":"test"}
  if (location.hostname === 'localhost') {
    try { Object.assign(ID, JSON.parse(localStorage.getItem('luma-meting-test') || '{}')); } catch (e) {}
  }

  const KEUZE = 'luma-cookies', NIET = 'luma-no-medir', GELDIG = 180 * 864e5; // na 180 dagen opnieuw vragen
  const lees = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const bewaar = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };

  const medir = new URLSearchParams(location.search).get('medir');
  if (medir === 'no') bewaar(NIET, '1');
  if (medir === 'si') bewaar(NIET, null);

  if ((!ID.ga && !ID.clarity) || lees(NIET)) return;

  const T = {
    es: { titel: '¿Nos ayudas a mejorar?', tekst: 'Si aceptas, usamos Google Analytics y Microsoft Clarity para ver qué se mira y dónde se hace clic en nuestra web. Si rechazas, no se activan.', ja: 'Aceptar', nee: 'Rechazar', meer: 'Más información', url: '/privacidad/', knop: 'Cambiar cookies', aria: 'Cookies' },
    en: { titel: 'Can you help us improve?', tekst: 'If you accept, we use Google Analytics and Microsoft Clarity to see what people view and click on our website. If you decline, they stay off.', ja: 'Accept', nee: 'Decline', meer: 'More information', url: '/en/privacy/', knop: 'Change cookies', aria: 'Cookies' },
    nl: { titel: 'Help je ons verbeteren?', tekst: 'Als je accepteert, gebruiken we Google Analytics en Microsoft Clarity om te zien wat mensen op onze site bekijken en aanklikken. Weiger je, dan blijven ze uit.', ja: 'Accepteren', nee: 'Weigeren', meer: 'Meer informatie', url: '/nl/privacy/', knop: 'Cookies wijzigen', aria: 'Cookies' }
  };
  const taal = () => T[document.documentElement.lang] ? document.documentElement.lang : 'es';

  /* ---------- keuze ---------- */
  function keuze() {
    try {
      const k = JSON.parse(lees(KEUZE));
      return k && Date.now() - k.t < GELDIG ? k.ok : null;
    } catch (e) { return null; }
  }
  let actief = false;

  function zetKeuze(ok) {
    bewaar(KEUZE, JSON.stringify({ ok, t: Date.now() }));
    sluitMelding();
    if (ok) start();
    else if (actief) stop();
  }

  /* ---------- laden, pas na akkoord ---------- */
  function script(src) {
    const s = document.createElement('script');
    s.async = true; s.src = src; document.head.appendChild(s);
  }

  function start() {
    if (actief) return;
    actief = true;
    if (ID.ga) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
      gtag('js', new Date());
      gtag('config', ID.ga, { allow_google_signals: false, allow_ad_personalization_signals: false });
      script('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ID.ga));
    }
    if (ID.clarity) {
      window.clarity = window.clarity || function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
      clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' });
      clarity('set', 'idioma', taal());
      script('https://www.clarity.ms/tag/' + encodeURIComponent(ID.clarity));
    }
  }

  // Intrekken: cookies van beide tools weg en pagina verversen, zodat er niets blijft draaien.
  function stop() {
    if (window.clarity) { try { clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'denied' }); clarity('consent', false); } catch (e) {} }
    if (ID.ga) window['ga-disable-' + ID.ga] = true;
    const wis = () => document.cookie.split(';').map(c => c.split('=')[0].trim())
      .filter(n => /^(_ga|_clck|_clsk)/.test(n))
      .forEach(n => ['', location.hostname, '.' + location.hostname].forEach(d => {
        document.cookie = n + '=; Max-Age=0; path=/' + (d ? '; domain=' + d : '');
      }));
    wis();
    setTimeout(() => { wis(); location.reload(); }, 150);
  }

  /* ---------- gebeurtenissen: nooit namen, e-mail of ingevulde tekst ---------- */
  function meet(naam, extra) {
    if (!actief) return;
    const p = Object.assign({ site_language: taal() }, extra);
    if (window.gtag) gtag('event', naam, p);
    if (window.clarity) clarity('event', naam);
  }

  const kaart = () => (typeof MENU !== 'undefined' && MENU.es) || null; // alleen op /carta/; Spaans, zodat elke taal dezelfde naam telt
  const plek = el => {
    const s = el.closest('header,footer,section[id],section[class]');
    if (!s) return 'page';
    return s.id || s.tagName === 'SECTION' && s.className.replace('wrap', '').trim().split(' ')[0] || s.tagName.toLowerCase();
  };

  function linkNaam(a) {
    const h = a.href;
    if (/\/local\/writereview/.test(h)) return 'click_review';
    if (/google\.[a-z.]+\/maps\/search/.test(h)) return 'click_read_reviews';
    if (/(maps\.google\.|google\.[a-z.]+\/maps)/.test(h)) return 'click_route';
    if (/instagram\.com/.test(h)) return 'click_social';
    if (a.host === location.host && /^\/carta\//.test(a.pathname) && !/^\/carta\//.test(location.pathname)) return 'click_menu';
    return null;
  }

  document.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('a,button');
    if (!el) return;
    if (el.dataset.lang && el.closest('.langs')) return meet('change_language', { new_language: el.dataset.lang });
    if (el.matches('.photo-card')) {
      const img = el.querySelector('img');
      return meet('view_item', { item: img.getAttribute('src').split('/').pop().replace(/\.\w+$/, ''), link_location: plek(el) });
    }
    if (el.matches('.photo-btn') && kaart()) {
      const [i, j] = el.dataset.k.split('-').map(Number), c = kaart()[i];
      return meet('view_item', { item: c.i[j].n, category: c.c, link_location: 'carta' });
    }
    if (el.closest('#cats') && kaart()) {
      const c = kaart()[Number(el.hash.replace('#cat-', ''))];
      return c && meet('click_category', { category: c.c });
    }
    if (el.tagName === 'A') {
      const naam = linkNaam(el);
      if (naam) meet(naam, { link_location: plek(el) });
    }
  }, true);

  // Carta: een categorie telt als bekeken na 2 seconden in beeld (één keer per bezoek aan de pagina).
  const gezien = new Set(); let vorige = null;
  if (kaart()) setInterval(() => {
    if (!actief || document.hidden) return;
    const y = innerHeight * .4;
    const s = [...document.querySelectorAll('.cat')].find(c => { const r = c.getBoundingClientRect(); return r.top <= y && r.bottom > y; });
    const id = s ? Number(s.id.replace('cat-', '')) : null;
    if (id !== null && id === vorige && !gezien.has(id)) { gezien.add(id); meet('view_category', { category: kaart()[id].c }); }
    vorige = id;
  }, 2000);

  const form = document.getElementById('nl-form');
  if (form) {
    let begonnen = false;
    form.addEventListener('input', () => { if (!begonnen) { begonnen = true; meet('form_start_newsletter'); } });
    const klaar = document.querySelector('.nl-done');
    if (klaar) new MutationObserver(() => { if (!klaar.hidden) meet('form_submit_newsletter'); }).observe(klaar, { attributes: true, attributeFilter: ['hidden'] });
  }

  /* ---------- melding ---------- */
  const stijl = document.createElement('style');
  stijl.textContent = `
.ck{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(14px + env(safe-area-inset-bottom));z-index:50;width:min(560px,calc(100% - 24px));max-height:calc(100dvh - 28px);overflow:auto;background:#fffcf5;color:#394a32;border:1px solid #d9d9c9;border-radius:16px;padding:18px 20px;box-shadow:0 12px 36px #242e2233;font:1rem/1.5 Figtree,system-ui,sans-serif;text-align:left}
.ck h2{font:600 1.35rem/1.1 Fredoka,system-ui,sans-serif;letter-spacing:0;margin:0 0 6px;color:inherit}
.ck p{margin:0 0 14px;font-size:.94rem;color:#46543d}
.ck p a{text-decoration:underline;text-underline-offset:3px;font-weight:600;color:#394a32}
.ck-knoppen{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.ck-knoppen button{min-height:46px;padding:.6rem 1rem;border-radius:100px;border:1px solid #394a32;background:#394a32;color:#fffcf5;font:700 1rem Figtree,system-ui,sans-serif;cursor:pointer}
.ck-knoppen button:focus-visible,.ck a:focus-visible{outline:3px solid #96613b;outline-offset:3px}`;
  let melding = null;

  function toonMelding(focus) {
    sluitMelding();
    if (!stijl.isConnected) document.head.appendChild(stijl);
    const t = T[taal()];
    melding = document.createElement('section');
    melding.className = 'ck';
    melding.setAttribute('role', 'region');
    melding.setAttribute('aria-label', t.aria);
    melding.innerHTML = `<h2 tabindex="-1">${t.titel}</h2><p>${t.tekst} <a href="${t.url}#cookies">${t.meer}</a></p><div class="ck-knoppen"><button type="button" data-ck="nee">${t.nee}</button><button type="button" data-ck="ja">${t.ja}</button></div>`;
    melding.addEventListener('click', e => { const b = e.target.closest('[data-ck]'); if (b) zetKeuze(b.dataset.ck === 'ja'); });
    document.body.appendChild(melding);
    if (focus) melding.querySelector('h2').focus();
  }
  function sluitMelding() { if (melding) { melding.remove(); melding = null; } }

  function knoppen() {
    document.querySelectorAll('[data-cookies]').forEach(b => { b.hidden = false; b.textContent = T[taal()].knop; });
  }
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-cookies]')) toonMelding(true); });
  knoppen();
  new MutationObserver(() => { knoppen(); if (melding) toonMelding(false); }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

  const k = keuze();
  if (k === true) start();
  else if (k === null) toonMelding(false);
})();
