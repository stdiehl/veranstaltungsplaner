# veranstaltungsplaner
Veranstaltungsplaner für den Förderverin des kath. Kindergarten St. Joseph
# Digitale Helferliste

Webanwendung zur Verwaltung mehrerer Veranstaltungen, Helferschichten und Abmeldungen. Die Anwendung arbeitet mit GitHub Pages und Supabase PostgreSQL.

## Funktionen

- Öffentliche Helferliste über `?event=<slug>`
- Anmeldung nur mit Vor- und Nachname
- Mehrfachanmeldungen, Duplikatschutz und atomare Kapazitätsprüfung
- Kryptografisch sichere persönliche Abmeldelinks
- Supabase-Authentifizierung und serverseitige Administratorprüfung
- Verwaltung von Veranstaltungen, Tagen, Schichten und Anmeldungen
- CSV-Export mit UTF-8-BOM und Excel-Schutz
- QR-Codes für öffentliche Veranstaltungslinks

## Einrichtung

1. Supabase-Projekt erstellen.
2. Die Migration [`supabase/migrations/20261211084500_initial_schema.sql`](supabase/migrations/20261211084500_initial_schema.sql) im Supabase SQL Editor ausführen oder über Supabase CLI anwenden.
3. In Supabase einen Benutzer erstellen und dessen UUID in `public.administrators` eintragen.
4. In [`js/config.js`](js/config.js) die Projekt-URL und den Publishable/Anon-Key eintragen.
5. Supabase Auth erlaubte Redirect-/Website-URLs auf die GitHub-Pages-Produktionsadresse setzen.
6. GitHub Pages für den Repository-Branch aktivieren.

## Lokale Vorschau

Die Anwendung kann über einen lokalen statischen Server gestartet werden:

```powershell
python -m http.server 8080
```

Danach `http://localhost:8080/` aufrufen.

## Sicherheit

- Der Service Role Key darf niemals im Repository oder im Frontend stehen.
- Öffentliche Schreibzugriffe erfolgen ausschließlich über RPC-Funktionen.
- Der Klartext-Abmeldetoken wird nur in der URL-Fragment-Komponente verwendet und niemals gespeichert.
- Datenbankänderungen erfolgen über versionierte Migrationen.
- Direktzugriff auf Datenbanktabellen bleibt durch RLS und fehlende Rollenrechte eingeschränkt.

## Seiten

- `index.html`: öffentliche Veranstaltungsübersicht
- `cancel.html`: persönliche Abmeldebestätigung
- `login.html`: Administrator-Anmeldung
- `admin.html`: Veranstaltungsverwaltung
