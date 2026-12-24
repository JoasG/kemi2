# Studieportalen

Lees gericht op ID of kop. Schrijf Zweeds op gymnasieniveau en leg begrippen vóór gebruik uit.

- `index.html` registreert onderwerpen en toont vakoverzichten.
- `style.css` bevat algemene stijlen. `main.js` laadt alle onderwerpen en beheert menu, zoeken, thema, notities en voortgang.
- `kemi/organisk-kemi.html`, `fysik/elektricitet.html`, `juridik/juridik.html` hebben vijf delen. 1 menu, 2 lessen, 3 JSON met quizvragen, 4 eigen CSS, 5 modellen en quizlogica.

## Nieuwe les

Blijf in het onderwerpbestand. Werk menu, tankekarta, vorige/volgende, quizfilter en vaste aantallen bij. Gebruik één les-ID voor `section.page`, `chapters[].id`, `data-check`, `data-note` en `data-complete`. Behoud oude ID’s en opslagsleutels (`kemi2-study-`).

## Nieuw hoofdonderwerp, bijvoorbeeld Mekanik

1. Maak `fysik/mekanik.html`. Dit werkende minimum toont één les. Breid uit met theorie, tankekarta en oefeningen. Houd ID’s, CSS en scripts uniek met `mek-`. Alle onderwerpen delen één pagina.

```html
<!doctype html>
<html lang="sv">
<meta charset="utf-8">
<title>Mekanik</title>
<script defer src="../main.js"></script>
<template id="topic" data-start="mek-kraft">
  <div id="mek-nav" hidden>
    <a class="navlink" href="#mek-kraft">Kraft</a>
  </div>
  <section class="page" id="mek-kraft" hidden>
    <a href="#fysik-course">← Fysik</a>
    <h1>Kraft</h1>
    <label><input type="checkbox" data-complete="mek-kraft"> Klar</label>
  </section>
  <script type="application/json">
    {"chapters":[{"id":"mek-kraft","title":"Kraft","desc":"Kraft och rörelse"}]}
  </script>
</template>
</html>
```

2. Voeg in `index.html` na de link voor Elektricitet toe.

```html
<link rel="study-topic" href="fysik/mekanik.html" data-subject="phys" data-course="fysik-course" data-theme="physics">
```

3. Voeg in `#fysik-course` een kaart naar `#mek-kraft` toe. Actualiseer de vakbeschrijving. Gebruik per kaart eigen aantallen. `data-total="phys.chapters"` telt **heel Fysik**.

Test mobiel, desktop, beide thema’s, zoeken, quiz en voortgang na herladen. Lever gewijzigde bestanden met hun mappaden. Publiceer alleen op verzoek.
