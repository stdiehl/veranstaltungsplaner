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
- Spendenangebote je Tag mit Beschreibung, benötigter Stückzahl und Abgabezeitfenster
- Einzelne Spendenzusagen mit öffentlichen Spendernamen und persönlichen Abmeldelinks

## Einrichtung

1. Supabase-Projekt erstellen.
2. Die Migrationen im Verzeichnis [`supabase/migrations/`](supabase/migrations/) in Dateinamen-Reihenfolge im Supabase SQL Editor ausführen oder über Supabase CLI anwenden.
3. In Supabase einen Benutzer erstellen und dessen UUID in `public.administrators` eintragen.
4. In [`js/config.js`](js/config.js) die Projekt-URL und den Publishable/Anon-Key eintragen.
5. Supabase Auth erlaubte Redirect-/Website-URLs auf die GitHub-Pages-Produktionsadresse setzen.
6. GitHub Pages für den Repository-Branch aktivieren.

Für ein bereits eingerichtetes Projekt sind nur noch nicht angewendete Migrationen auszuführen.
Die Migration [`20261211095000_delete_event.sql`](supabase/migrations/20261211095000_delete_event.sql)
ergänzt das Löschen von Veranstaltungen.

Die Migration [`20261211124500_donations.sql`](supabase/migrations/20261211124500_donations.sql)
ergänzt die Spendenliste. Bei einem bestehenden Projekt den vollständigen Inhalt dieser neuen Datei
im Supabase SQL Editor ausführen, bevor die neue Frontend-Version veröffentlicht wird.

## Veranstaltungstage und Schichten bearbeiten

URL-Kennungen von Veranstaltungen sind eindeutig und bleiben auch nach dem Löschen reserviert.
Bei einer neuen Veranstaltung eine neue Kennung verwenden, beispielsweise `sommerfest-2027`.
So führen alte QR-Codes und Links nicht unbeabsichtigt zu einer anderen Veranstaltung.

In der Administration bei einem Tag **Tag bearbeiten** oder bei einer Schicht **Schicht bearbeiten**
wählen. Datum und Bezeichnung eines Tages sowie Name, Zeiten, Kapazität, Sortierung und Freigaben
einer Schicht können geändert werden. Schichten können auf einen anderen Tag derselben Veranstaltung
verschoben werden. Bestehende Anmeldungen und Abmeldelinks bleiben erhalten.
Tage und Tagesauswahllisten werden nach Datum aufsteigend angezeigt (frühestes Datum oben).
Nach einer Datumsänderung wird automatisch neu sortiert; die Datumssortierung hat Vorrang vor der Sortierreihenfolge.
Auch die Spendenliste in der Administration zeigt das früheste Datum zuerst; Schichten innerhalb eines Tages
bleiben nach Beginn aufsteigend geordnet.
Eine Datumsänderung eines Tages gilt auch für dessen Spendenangebote; Helfer und Spender werden
nicht automatisch benachrichtigt.

Vor der Veröffentlichung dieser Funktion die neue Migration
[`20261211142000_edit_days_shifts.sql`](supabase/migrations/20261211142000_edit_days_shifts.sql)
im Supabase SQL Editor ausführen. Sie verhindert unter anderem Kapazitätsreduzierungen unter die
bestehende Belegung auch bei gleichzeitigen Anmeldungen.

## Spendenliste

In der Administration unter einem Veranstaltungstag **Spendenangebot hinzufügen** wählen.
Im Eingabefenster Bedarf (z. B. „Kuchen“), Beschreibung, benötigte Anzahl und Abgabezeitfenster eingeben.
Angebote können bearbeitet und unabhängig von den Schichten für weitere Zusagen gesperrt werden.

Öffentlich werden die Angebote neben den Schichten des jeweiligen Tages angezeigt. Jede Zusage zählt
genau eine Spende. Spender geben Vorname, Nachname und ihre Spende (z. B. „Apfelkuchen“) an.
Eine Person kann mehrere einzelne Zusagen mit unterschiedlichen Kuchen abgeben. Für jede Zusage
wird ein eigener Abmeldelink angezeigt. Die Anzahl der Zusagen darf den Bedarf nicht überschreiten.

Spendenzusagen können vom Administrator oder mit dem persönlichen Link gelöscht werden.
Ein Angebot mit bestehenden Zusagen kann nicht gelöscht, aber für neue Zusagen geschlossen werden.
Eine Anmeldesperre oder das Ausblenden der Veranstaltung verhindert keine Abmeldung.
Das Löschen einer Veranstaltung blendet auch deren Spendenangebote aus, ohne Zusagen zu löschen.
Spendenangebote sind unabhängig von Helferschichten; der bestehende Helfer-CSV-Export enthält keine Spenden.

## Tests

Mit Node.js (mindestens Version 20) ausführen:

```powershell
npm ci
npm test
```

Die Tests prüfen Spenden-RPCs in einer lokalen PostgreSQL-kompatiblen PGlite-Datenbank und die
öffentlichen/Admin-Oberflächen mit simulierten Supabase-Antworten. Es werden keine Produktivdaten verwendet.
Für eine echte Parallelitätsprüfung mit mehreren Datenbankverbindungen ist weiterhin ein Supabase-Staging-Projekt nötig.

Beim Löschen wird eine Veranstaltung ausgeblendet und für neue Anmeldungen gesperrt. Tage, Schichten
und bestehende Anmeldungen bleiben in der Datenbank erhalten; eine Wiederherstellung ist derzeit nur
über die Datenbank möglich. Das Ausblenden ersetzt keine datenschutzgerechte endgültige Löschung.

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
