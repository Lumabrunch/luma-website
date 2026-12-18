"""Maakt /privacidad/, /en/privacy/ en /nl/privacy/ (aviso legal + privacy + cookies).
Vul eerst DATOS in. Daarna:  python3 _tools/build_privacidad.py
Zolang er iets op PENDIENTE staat, mag dit niet live.
"""
import html, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent

DATOS = {
    'titular': 'PENDIENTE: nombre o razón social',
    'nif': 'PENDIENTE: NIF',
    'email': 'lumabenijofar@hotmail.com',
    'fecha': '2026-12-18',
}
ADRES = 'C. Aneto, Local 13, 03178 Benijófar, Alicante'
D = {k: (f'<mark>[{html.escape(v)}]</mark>' if v.startswith('PENDIENTE') else html.escape(v)) for k, v in DATOS.items()}
_m = DATOS['email']
D['email'] = f'<a href="mailto:{_m}">{_m}</a>'
G = '<a href="https://policies.google.com/privacy" rel="noopener">Google</a>'
M = '<a href="https://www.microsoft.com/privacy/privacystatement" rel="noopener">Microsoft</a>'
A = '<a href="https://www.aepd.es" rel="noopener">aepd.es</a>'

def tabla(kop, rijen):
    return '<div class="tabla"><table><thead><tr>' + ''.join(f'<th scope="col">{k}</th>' for k in kop) + '</tr></thead><tbody>' + ''.join('<tr>' + ''.join(f'<td>{c}</td>' for c in r) + '</tr>' for r in rijen) + '</tbody></table></div>'

P = {
 'es': dict(pad='privacidad', home='/', titel='Aviso legal, privacidad y cookies', terug='Volver a la web', datum='Última actualización', desc='Aviso legal, privacidad y cookies de Luma Brunch, Benijófar.', s=[
  ('titular', 'Quiénes somos', f'<p>Titular de esta web: {D["titular"]}, NIF {D["nif"]}.<br>Nombre comercial: Luma Brunch. {ADRES}.<br>Contacto: {D["email"]}.</p>'),
  ('datos', 'Qué datos usamos y para qué', f'''<h3>Boletín</h3><p>Si te suscribes, guardamos tu correo, tu nombre si lo indicas, tu idioma y cómo llegaste al formulario. Los usamos solo para enviarte novedades y ofertas, porque nos das tu consentimiento. Los conservamos hasta que te des de baja, con el enlace de cada correo o escribiéndonos. Se guardan en Supabase (servidores en la UE). Todavía no enviamos el boletín; antes de empezar indicaremos aquí con qué servicio lo hacemos.</p>
<h3>Estadísticas de la web</h3><p>Solo si aceptas. Vemos qué páginas y platos se miran, dónde se hace clic, hasta dónde se baja en la página y datos técnicos como el tipo de dispositivo y la zona aproximada. Clarity también reproduce la visita como una grabación de la pantalla de nuestra web; lo que escribes en los formularios se oculta. No usamos estos datos para publicidad.</p>
<h3>Servicios necesarios para mostrar la web</h3><p>La web está alojada en GitHub Pages y usa tipografías y un mapa de Google. Al cargarlos, GitHub y Google reciben tu dirección IP.</p>'''),
  ('cookies', 'Cookies', '<p>Google Analytics y Microsoft Clarity están apagados hasta que pulsas «Aceptar». Si rechazas, la web funciona igual. Volvemos a preguntarte a los 180 días.</p>' + tabla(('Nombre', 'De quién', 'Para qué', 'Duración'), [
     ('_ga, _ga_*', G, 'Distinguir visitas en las estadísticas', 'Hasta 2 años'),
     ('_clck', M + ' Clarity', 'Reconocer a un visitante que vuelve', 'Hasta 1 año'),
     ('_clsk', M + ' Clarity', 'Unir las páginas de una misma visita', '1 día'),
     ('luma-cookies', 'Luma', 'Recordar tu elección sobre cookies', '180 días'),
     ('luma-lang', 'Luma', 'Recordar tu idioma', 'Hasta que lo borres'),
     ('luma-nl-auto', 'Luma', 'No mostrarte el boletín una y otra vez', 'Hasta que lo borres')]) +
     '<p>Las tres últimas se guardan solo en tu navegador y no se envían a nadie. Microsoft puede usar otras cookies propias; las explica en su política.</p><p><button class="button" type="button" data-cookies hidden>Cambiar cookies</button></p>'),
  ('plazos', 'Cuánto tiempo y dónde', '<p>Google Analytics guarda los datos de las visitas 14 meses. Clarity guarda las grabaciones 30 días y los mapas de calor 9 meses; las grabaciones que marcamos, hasta 9 meses. Google y Microsoft pueden tratar datos en Estados Unidos, dentro del Marco de Privacidad de Datos UE-EE. UU.</p>'),
  ('derechos', 'Tus derechos', f'<p>Puedes pedirnos ver, corregir, borrar o recibir tus datos, limitar su uso u oponerte, y retirar tu consentimiento cuando quieras. Escríbenos a {D["email"]}. Si crees que no lo hacemos bien, puedes reclamar ante la Agencia Española de Protección de Datos ({A}).</p>')]),
 'en': dict(pad='en/privacy', home='/en/', titel='Legal notice, privacy and cookies', terug='Back to the website', datum='Last updated', desc='Legal notice, privacy and cookies of Luma Brunch, Benijófar.', s=[
  ('titular', 'Who we are', f'<p>Owner of this website: {D["titular"]}, NIF {D["nif"]}.<br>Trading as: Luma Brunch. {ADRES}.<br>Contact: {D["email"]}.</p>'),
  ('datos', 'What data we use and why', f'''<h3>Newsletter</h3><p>If you subscribe, we store your email address, your name if you give it, your language and how you reached the form. We only use this to send you news and offers, because you gave your consent. We keep it until you unsubscribe, using the link in any email or by writing to us. It is stored in Supabase (servers in the EU). We are not sending the newsletter yet; before we start, we will say here which service we use.</p>
<h3>Website statistics</h3><p>Only if you accept. We see which pages and dishes people view, where they click, how far they scroll, and technical data such as device type and approximate area. Clarity also replays a visit as a screen recording of our website; whatever you type in forms is hidden. We do not use this data for advertising.</p>
<h3>Services needed to show the website</h3><p>The website is hosted on GitHub Pages and uses fonts and a map from Google. When these load, GitHub and Google receive your IP address.</p>'''),
  ('cookies', 'Cookies', '<p>Google Analytics and Microsoft Clarity stay off until you press “Accept”. If you decline, the website works just the same. We ask again after 180 days.</p>' + tabla(('Name', 'Whose', 'What for', 'How long'), [
     ('_ga, _ga_*', G, 'Telling visits apart in the statistics', 'Up to 2 years'),
     ('_clck', M + ' Clarity', 'Recognising a returning visitor', 'Up to 1 year'),
     ('_clsk', M + ' Clarity', 'Linking the pages of one visit', '1 day'),
     ('luma-cookies', 'Luma', 'Remembering your cookie choice', '180 days'),
     ('luma-lang', 'Luma', 'Remembering your language', 'Until you delete it'),
     ('luma-nl-auto', 'Luma', 'Not showing the newsletter again and again', 'Until you delete it')]) +
     '<p>The last three are stored only in your browser and are not sent to anyone. Microsoft may use other cookies of its own; its policy explains them.</p><p><button class="button" type="button" data-cookies hidden>Change cookies</button></p>'),
  ('plazos', 'How long and where', '<p>Google Analytics keeps visit data for 14 months. Clarity keeps recordings for 30 days and heatmaps for 9 months; recordings we mark are kept for up to 9 months. Google and Microsoft may process data in the United States, under the EU-US Data Privacy Framework.</p>'),
  ('derechos', 'Your rights', f'<p>You can ask us to show, correct, delete or hand over your data, to limit its use, or object to it, and you can withdraw your consent at any time. Write to {D["email"]}. If you think we are getting it wrong, you can complain to the Spanish data protection authority ({A}).</p>')]),
 'nl': dict(pad='nl/privacy', home='/nl/', titel='Juridische informatie, privacy en cookies', terug='Terug naar de website', datum='Laatst bijgewerkt', desc='Juridische informatie, privacy en cookies van Luma Brunch, Benijófar.', s=[
  ('titular', 'Wie we zijn', f'<p>Eigenaar van deze website: {D["titular"]}, NIF {D["nif"]}.<br>Handelsnaam: Luma Brunch. {ADRES}.<br>Contact: {D["email"]}.</p>'),
  ('datos', 'Welke gegevens we gebruiken en waarom', f'''<h3>Nieuwsbrief</h3><p>Als je je aanmeldt, bewaren we je e-mailadres, je naam als je die invult, je taal en hoe je bij het formulier kwam. We gebruiken dit alleen om je nieuws en aanbiedingen te sturen, omdat je daar toestemming voor geeft. We bewaren het tot je je afmeldt, via de link in elke e-mail of door ons te schrijven. De gegevens staan in Supabase (servers in de EU). We versturen de nieuwsbrief nog niet; voordat we beginnen, zetten we hier met welke dienst we dat doen.</p>
<h3>Statistieken van de website</h3><p>Alleen als je accepteert. We zien welke pagina's en gerechten bekeken worden, waar mensen klikken, hoe ver ze scrollen, en technische gegevens zoals het soort apparaat en de globale regio. Clarity speelt een bezoek ook af als schermopname van onze website; wat je in formulieren typt, wordt verborgen. We gebruiken deze gegevens niet voor reclame.</p>
<h3>Diensten die nodig zijn om de site te tonen</h3><p>De website staat op GitHub Pages en gebruikt lettertypes en een kaart van Google. Bij het laden daarvan ontvangen GitHub en Google je IP-adres.</p>'''),
  ('cookies', 'Cookies', '<p>Google Analytics en Microsoft Clarity staan uit tot je op ‘Accepteren’ drukt. Weiger je, dan werkt de website net zo goed. Na 180 dagen vragen we het opnieuw.</p>' + tabla(('Naam', 'Van wie', 'Waarvoor', 'Hoe lang'), [
     ('_ga, _ga_*', G, 'Bezoeken uit elkaar houden in de statistieken', 'Tot 2 jaar'),
     ('_clck', M + ' Clarity', 'Een terugkerende bezoeker herkennen', 'Tot 1 jaar'),
     ('_clsk', M + ' Clarity', "De pagina's van één bezoek aan elkaar koppelen", '1 dag'),
     ('luma-cookies', 'Luma', 'Je cookiekeuze onthouden', '180 dagen'),
     ('luma-lang', 'Luma', 'Je taal onthouden', 'Tot je het wist'),
     ('luma-nl-auto', 'Luma', 'De nieuwsbrief niet steeds opnieuw tonen', 'Tot je het wist')]) +
     '<p>De laatste drie staan alleen in je browser en worden naar niemand verstuurd. Microsoft kan zelf nog andere cookies gebruiken; die staan in hun beleid.</p><p><button class="button" type="button" data-cookies hidden>Cookies wijzigen</button></p>'),
  ('plazos', 'Hoe lang en waar', '<p>Google Analytics bewaart bezoekgegevens 14 maanden. Clarity bewaart opnames 30 dagen en heatmaps 9 maanden; opnames die we markeren tot 9 maanden. Google en Microsoft kunnen gegevens in de Verenigde Staten verwerken, onder het EU-VS-dataprivacykader.</p>'),
  ('derechos', 'Jouw rechten', f'<p>Je kunt ons vragen je gegevens te laten zien, te verbeteren, te wissen of mee te geven, het gebruik te beperken of er bezwaar tegen maken, en je toestemming altijd intrekken. Schrijf naar {D["email"]}. Vind je dat we het niet goed doen, dan kun je een klacht indienen bij de Spaanse toezichthouder ({A}).</p>')]),
}
CSS = ''':root{--cream:#f7f3e8;--green:#394a32;--line:#d9d9c9;--soft:#e7e9da;--paper:#fffcf5}*{box-sizing:border-box}body{margin:0;background:var(--cream);color:var(--green);font:1rem/1.6 Figtree,system-ui,sans-serif}a{color:inherit;text-decoration:underline;text-underline-offset:3px}:focus-visible{outline:3px solid #96613b;outline-offset:3px}.wrap{width:min(760px,calc(100% - 36px));margin-inline:auto}
header{border-bottom:1px solid var(--line)}.top{display:flex;align-items:center;justify-content:space-between;min-height:76px}.brand{display:flex;align-items:center;gap:8px}.brand img{object-fit:contain}.langs a{display:inline-block;padding:8px;font-weight:700;font-size:.9rem;text-decoration:none}.langs a[aria-current]{background:var(--soft);border-radius:100px}
main{padding:40px 0 56px}h1,h2{font-family:Fredoka,system-ui,sans-serif;font-weight:600;line-height:1.08;text-wrap:balance}h1{font-size:clamp(2.2rem,7vw,3.4rem);margin:0 0 10px}h2{font-size:1.65rem;margin:38px 0 10px}h3{font-size:1.05rem;margin:20px 0 2px}p{margin:0 0 12px}.fecha{color:#5f6656}
.tabla{overflow-x:auto;margin:14px 0;border:1px solid var(--line);border-radius:12px;background:var(--paper)}table{border-collapse:collapse;width:100%;min-width:560px;font-size:.92rem}th,td{text-align:left;vertical-align:top;padding:10px 14px;border-bottom:1px solid var(--line)}tr:last-child td{border-bottom:0}
.button{border:1px solid var(--green);background:var(--green);color:var(--paper);border-radius:100px;min-height:44px;padding:.7rem 1.25rem;font:700 1rem Figtree,system-ui,sans-serif;cursor:pointer}mark{background:#ffe08a;color:#3b2d00}footer{border-top:1px solid var(--line);padding:22px 0}'''
CUR = ' aria-current="true"'
TALEN = [(l, '/' + P[l]['pad'] + '/') for l in P]
for l, p in P.items():
    url = f'https://luma-brunch.es/{p["pad"]}/'
    alt = ''.join(f'<link rel="alternate" hreflang="{x}" href="https://luma-brunch.es{u}">\n' for x, u in TALEN)
    langs = ''.join(f'<a href="{u}" hreflang="{x}" lang="{x}"{CUR if x == l else ""}>{x.upper()}</a>' for x, u in TALEN)
    body = ''.join(f'<section id="{i}"><h2>{h}</h2>{b}</section>\n' for i, h, b in p['s'])
    out = ROOT / p['pad'] / 'index.html'
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(f'''<!doctype html>
<html lang="{l}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#f7f3e8">
<title>{p["titel"]} | Luma Brunch</title>
<meta name="description" content="{p["desc"]}">
<link rel="canonical" href="{url}">
{alt}<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Figtree:wght@400;500;600;700&display=swap">
<style>{CSS}</style>
<script src="/meting.js" defer></script>
</head>
<body>
<header><div class="wrap top"><a class="brand" href="{p["home"]}" aria-label="Luma Brunch"><img src="/home-assets/luma-flower.webp" alt="" width="32" height="32"><img src="/home-assets/luma-wordmark.webp" alt="" width="88" height="40"></a><span class="langs">{langs}</span></div></header>
<main class="wrap">
<h1>{p["titel"]}</h1>
<p class="fecha">{p["datum"]}: {D["fecha"]}</p>
{body}</main>
<footer><div class="wrap"><a href="{p["home"]}">{p["terug"]}</a></div></footer>
</body>
</html>
''', encoding='utf8')
    print(l, out.relative_to(ROOT))
open_ = [k for k, v in DATOS.items() if v.startswith('PENDIENTE')]
if open_: print('LET OP, nog invullen vóór livegang:', ', '.join(open_))
