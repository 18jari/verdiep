# Kompas - bedrijfsbeheer

Een Nederlandstalige bedrijfsapp in HTML, CSS en JavaScript. Vercel serveert de app en de API; Neon bewaart standaard de gegevens.

## Lokaal starten

Installeer dependencies met `npm install` en start lokaal met `npm run dev`. De app gebruikt Neon Managed Better Auth voor inloggen met e-mailadres en wachtwoord, met een resetlink per e-mail voor wachtwoordherstel. Openbare registratie staat uit; beheerders maken accounts aan in Neon Auth. `DATABASE_URL` en `NEON_AUTH_BASE_URL` moeten lokaal in `.env.local` en op Vercel als omgevingsvariabelen beschikbaar zijn. Kies **Lokaal opslaan** om tijdelijk browseropslag te gebruiken; die modus is beschikbaar met `?mode=local`.

## Opslag en toegang

De server houdt de databaseverbinding in `DATABASE_URL` en controleert Neon Auth-sessies voor iedere aanvraag naar `/api/data`. De browser gebruikt een same-origin proxy voor de Neon Auth-sessies; wachtwoorden en Neon-instellingen worden niet in de app opgeslagen. Alle ingelogde accounts werken in dezelfde gedeelde administratie (`user_id='shared'`).

De records staan per verzameling in `public.kompas_collections`. De browser verwijdert oude lokale sleutels niet automatisch; lokale opslag via `?mode=local` is apart van Neon.

## Databasemigraties

Nieuwe databasewijzigingen staan als genummerde SQL-bestanden in `migrations/`. `npm run migrate` voert nog niet toegepaste migraties uit en controleert checksums van eerder toegepaste migraties. Vercel voert dit automatisch uit als buildstap voor iedere deployment; een migratiefout laat de deployment stoppen. `DATABASE_URL` moet daarvoor als Vercel-omgevingsvariabele beschikbaar zijn en blijft uitsluitend in de server- en buildomgeving.

Voer lokaal `npm run migrate` uit om de database bij te werken. `npm run check` controleert de JavaScript-syntaxis. Pas toegepaste SQL-bestanden niet aan; voeg voor wijzigingen altijd een nieuw genummerd bestand toe.

## Bestanden

- `app.js` - schermen, formulieren en opslagkeuze
- `api/[...path].js` - data-API voor Neon
- `migrations/` en `scripts/migrate.mjs` - SQL-wijzigingen en migratierunner
- `setup-neon.mjs` - Neon Auth-originconfiguratie; `schema.sql` - schemasnapshot
- `styles.css` en `index.html` - vormgeving en paginastructuur

`.env.local` bevat lokale instellingen en blijft buiten versiebeheer. De orderstatus `Afgerond` markeert een voltooide inkoop- of verkooporder.
