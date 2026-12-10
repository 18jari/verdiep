# Kompas — bedrijfsbeheer

Een Nederlandstalige webapp voor het lokaal beheren van bedrijfsgegevens. De app gebruikt gewone HTML, CSS en JavaScript; er is geen framework, server of buildstap nodig.

## Starten

Open `index.html` in een recente browser. Voor browserinstellingen die lokale bestanden beperken, kun je de map met een eenvoudige lokale HTTP-server openen. De app heeft geen externe runtime-afhankelijkheden; de lettertypen worden, wanneer internet beschikbaar is, van Google Fonts geladen.

## Onderdelen

- **Dashboard:** aantallen klanten en artikelen, open verkooporders en artikelen onder minimumvoorraad.
- **Artikelen:** categorieën en artikelen met artikelnummer, aankoop- en verkoopprijs en minimumvoorraad.
- **Relaties:** klanten en leveranciers met bedrijfs-, contact- en adresgegevens.
- **Voorraad:** één totale hoeveelheid per artikel. Elk artikel kan één voorraadrecord hebben.
- **Inkoop:** inkooporders en bijbehorende regels.
- **Verkoop:** verkooporders en regels, facturen en betalingen.

De schermen ondersteunen toevoegen, bekijken, bewerken, zoeken en verwijderen. Verplichte velden en verwijzingen naar bestaande records worden gecontroleerd. Records waarnaar andere records verwijzen, kunnen niet worden verwijderd totdat die verwijzingen zijn verwijderd of aangepast.

## Opslag en gegevens

De gegevens staan in `localStorage` van de huidige browser, in aparte verzamelingen met de prefix `kompas_`. Ze worden na wijzigingen direct opgeslagen en blijven beschikbaar na herladen in dezelfde browser. Er is geen synchronisatie tussen browsers of apparaten. Browsergegevens wissen kan de administratie verwijderen; maak zo nodig zelf een browserprofielexport/back-up.

De app bevat geen automatische orderverwerking: inkooporders, verkooporders, regels, facturen en betalingen zijn beheerrecords. Orderregels wijzigen de voorraad niet en factuurtotalen worden niet automatisch uit regels berekend. Magazijnen en voorraadbewegingen uit het oorspronkelijke diagram vallen buiten deze versie.

## Bestanden

- `index.html` — paginastructuur en navigatie
- `styles.css` — responsive vormgeving
- `app.js` — formulieren, validatie en lokale opslag
- `IDEEEN.md` — mogelijke uitbreidingen
