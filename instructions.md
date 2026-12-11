# Projektbeschreibung: Digitale Helferliste

**Projekt:** Helferliste – Webbasierte Schicht- und Helferverwaltung  
**Version:** 1.0  
**Technologie:** HTML, CSS, JavaScript, Supabase, GitHub Pages  
**Sprache der Anwendung:** Deutsch

---

# 1. Projektziel

Es soll eine moderne, responsive Webanwendung zur Verwaltung von Helfern und Schichten für Veranstaltungen entwickelt werden.

Die Anwendung soll über einen QR-Code erreichbar sein. Besucher können darüber eine Veranstaltung öffnen, verfügbare Schichten einsehen und sich ohne Registrierung mit ihrem Vor- und Nachnamen für eine oder mehrere Schichten anmelden.

Alle eingetragenen Helfer und deren Schichten sind öffentlich sichtbar.

Zusätzlich gibt es einen geschützten Administrationsbereich, in dem Veranstaltungen, Veranstaltungstage, Schichten und Anmeldungen verwaltet werden können.

Die Anwendung soll nicht auf eine bestimmte Veranstaltung beschränkt sein. Es müssen mehrere Veranstaltungen unabhängig voneinander angelegt und verwaltet werden können.

Ein wesentlicher Bestandteil ist die Möglichkeit, dass Helfer ihre Anmeldung über einen persönlichen Abmeldelink selbstständig zurücknehmen können. Hierfür ist keine E-Mail-Adresse erforderlich.

# 2. Technische Architektur

## 2.1 Verwendete Technologien

| Komponente | Technologie |
|---|---|
| Frontend | HTML5 |
| Styling | CSS3 |
| Programmlogik | Vanilla JavaScript |
| Hosting | GitHub Pages |
| Datenbank | Supabase PostgreSQL |
| Authentifizierung | Supabase Auth |
| Datenbankzugriff | Supabase JavaScript Client |
| QR-Code | JavaScript QR-Code-Bibliothek |
| Sprache | Deutsch |

Es soll zunächst bewusst auf Frameworks wie React, Angular oder Vue verzichtet werden.

Die Anwendung soll möglichst einfach aufgebaut, wartbar und erweiterbar sein.

## 2.2 Architektur

Die Anwendung besteht aus drei Komponenten:

1. GitHub Pages stellt die HTML-, CSS- und JavaScript-Dateien bereit.
2. Supabase stellt die Datenbank, Authentifizierung und serverseitigen Datenbankfunktionen bereit.
3. Der Browser kommuniziert über die Supabase JavaScript SDK mit Supabase.

GitHub Pages darf keine sensiblen Zugangsdaten enthalten.

Der öffentliche Supabase Anon-/Publishable-Key darf im Frontend verwendet werden, sofern sämtliche Datenbankzugriffe durch Row Level Security und abgesicherte Datenbankfunktionen geschützt sind.

Der Supabase Service Role Key darf niemals im Frontend verwendet oder veröffentlicht werden.

## 2.3 Hosting

Die Anwendung wird über GitHub Pages veröffentlicht.

Beispieladresse:

`https://USERNAME.github.io/helferliste/`

Die Anwendung muss vollständig über HTTPS funktionieren.

## 2.4 Umgebungen und Deployment

Es müssen mindestens zwei getrennte Umgebungen eingerichtet werden:

- **Entwicklung/Staging:** Supabase-Projekt, GitHub-Branch oder separater GitHub-Pages-Pfad.
- **Produktion:** eigenes Supabase-Projekt und Produktiv-URL.

Für jede Umgebung sind die erlaubte Website-URL, die Supabase-Projekt-ID und der öffentliche Publishable Key festzulegen.

Deployments müssen reproduzierbar sein:

- Datenbankänderungen erfolgen ausschließlich über versionierte SQL-Migrationsdateien.
- Änderungen an Datenbankfunktionen und RLS-Regeln werden in derselben Migration veröffentlicht.
- Vor dem Produktivdeploy wird ein Migrationstest gegen eine Kopie der Produktionsdatenbank durchgeführt.
- Supabase Secrets dürfen nicht ins GitHub-Repository gelangen.
- Jeder Deploymentstand wird über Commit-Hash oder Release-Tag identifiziert.

# 3. Benutzerrollen

Es gibt zwei Benutzergruppen.

## 3.1 Öffentliche Benutzer / Helfer

Helfer benötigen kein Benutzerkonto.

Sie dürfen:

- Veranstaltungen aufrufen.
- Veranstaltungstage ansehen.
- Alle Schichten ansehen.
- Bereits eingetragene Helfer mit Vor- und Nachnamen sehen.
- Freie Plätze erkennen.
- Sich für freie Schichten anmelden.
- Sich über ihren persönlichen Abmeldelink abmelden.

Sie dürfen nicht:

- Andere Helfer löschen.
- Andere Anmeldungen verändern.
- Veranstaltungen bearbeiten.
- Schichten bearbeiten.
- Kapazitäten verändern.
- Auf administrative Funktionen zugreifen.

## 3.2 Administrator

Der Administrator benötigt einen persönlichen Zugang über Supabase Auth.

Es gibt keine öffentliche Registrierung.

Der Administrator darf:

- Veranstaltungen erstellen und bearbeiten.
- Veranstaltungen aktivieren und deaktivieren.
- Veranstaltungstage hinzufügen und bearbeiten.
- Schichten erstellen, bearbeiten und löschen.
- Schichtkapazitäten verändern.
- Anmeldungen einsehen.
- Anmeldungen manuell erstellen.
- Anmeldungen bearbeiten und löschen.
- Veranstaltungen und Schichten für Anmeldungen sperren.
- Anmeldungen exportieren.
- QR-Codes erzeugen und herunterladen.

Die Administratorberechtigung muss serverseitig geprüft werden. Eine bloße Ausblendung von Bedienelementen im Frontend reicht nicht aus.

## 3.3 Verbindliches Statusmodell

Die folgenden Zustände müssen getrennt und eindeutig implementiert werden:

- `status`: `draft`, `published` oder `archived`.
- `active`: Aktivierungszustand der Veranstaltung.
- `registration_open`: Anmeldestatus der Veranstaltung.
- `active` auf Schichtebene: Schicht ist technisch aktiv.
- `registration_open` auf Schichtebene: Anmeldungen sind für die Schicht freigegeben.
- `deleted_at`: Optionaler Soft-Delete-Zeitstempel für Veranstaltungen, Tage und Schichten.

Verbindliche Sichtbarkeits- und Freigaberegeln:

- Eine Veranstaltung ist öffentlich sichtbar, wenn `status = published`, `active = true` und `deleted_at IS NULL`.
- Eine Veranstaltung ist anmeldebereit, wenn sie öffentlich sichtbar und `registration_open = true` ist.
- Gesperrte Schichten und Schichten mit `active = false` bleiben für bestehende Veranstaltungstage sichtbar, sofern die Veranstaltung öffentlich sichtbar ist.
- Eine neue Anmeldung ist nur möglich, wenn die Veranstaltung, der Tag und die Schicht aktiv sind, die jeweilige Anmeldefreigabe gesetzt ist und die Kapazität nicht überschritten ist.
- `draft` und `archived` sind niemals öffentlich zugänglich.
- „Archiviert“ darf bestehende Daten erhalten, neue Anmeldungen aber sperren.
- „Deaktiviert“ darf die Veranstaltung ebenfalls nicht anzeigen.

# 4. Öffentlicher Bereich

## 4.1 Startseite

Die öffentliche Startseite wird über folgenden Aufbau realisiert:

`index.html`

Die Seite muss für Smartphones optimiert sein.

Folgende Inhalte werden dargestellt:

- Veranstaltungsname
- Veranstaltungsbeschreibung
- Veranstaltungstage
- Schichten je Veranstaltungstag
- Uhrzeiten
- Anzahl benötigter Helfer
- Bereits eingetragene Helfer
- Anzahl noch freier Plätze
- Anmeldebutton

Es dürfen nur veröffentlichte und aktive Veranstaltungen angezeigt werden.

Eine Veranstaltung wird über einen URL-Parameter identifiziert.

Beispiel:

`https://USERNAME.github.io/helferliste/?event=nikolausmarkt-2026`

Die URL-Kennung (`slug`) muss eindeutig sein.

## 4.2 Darstellung der Veranstaltungstage

Die Veranstaltungstage werden nach Datum aufsteigend sortiert (frühestes Datum ganz oben).

Jeder Tag enthält eine Liste seiner Schichten.

Beispiel:

**Samstag, 12. Dezember 2026**

| Schicht | Uhrzeit | Belegung |
|---|---|---|
| Aufbau | 08:00–10:00 | 2 / 4 |
| Verkauf Vormittag | 10:00–14:00 | 3 / 4 |
| Verkauf Nachmittag | 14:00–18:00 | 4 / 4 |
| Abbau | 18:00–20:00 | 1 / 3 |

Für jede Schicht müssen folgende Informationen angezeigt werden:

- Schichtname
- Beginn und Ende
- Anzahl benötigter Helfer
- Anzahl angemeldeter Helfer
- Verfügbare Plätze
- Namen der angemeldeten Helfer

Die Belegung wird visuell dargestellt.

Statusfarben:

- Grün: Noch freie Plätze vorhanden.
- Orange: Nur noch wenige Plätze vorhanden.
- Rot: Schicht vollständig belegt.
- Grau: Schicht geschlossen oder nicht aktiv.

Die Farben sollen zusätzlich durch Textinformationen ergänzt werden, damit die Statusanzeige auch ohne Farberkennung verständlich ist.

## 4.3 Anmeldung

Beim Klick auf den Button „Ich helfe mit“ öffnet sich ein Anmeldeformular.

Benötigte Felder:

- Vorname (Pflichtfeld)
- Nachname (Pflichtfeld)

Es werden keine E-Mail-Adresse, Telefonnummer oder Benutzerkontodaten benötigt.

Der Benutzer muss vor dem Absenden auf die Datenschutzhinweise hingewiesen werden.

Nach erfolgreicher Anmeldung wird eine Bestätigung angezeigt.

Beispiel:

„Vielen Dank! Du wurdest erfolgreich für die Schicht Verkauf Vormittag eingetragen.“

Zusätzlich wird der persönliche Abmeldelink angezeigt.

Der Benutzer muss die Möglichkeit erhalten:

- Den Abmeldelink zu kopieren.
- Den Abmeldelink über die native Teilen-Funktion des Smartphones zu teilen.
- Den Abmeldelink erneut anzuzeigen, solange die Bestätigungsansicht geöffnet ist.

Der Abmeldelink muss ausdrücklich als persönlicher und vertraulicher Link gekennzeichnet werden.

## 4.4 Mehrfachanmeldungen

Eine Person darf sich für mehrere unterschiedliche Schichten anmelden.

Eine doppelte Anmeldung derselben Person für dieselbe Schicht soll verhindert werden.

Dazu wird der normalisierte Vor- und Nachname innerhalb einer Schicht verglichen.

Die Normalisierung soll mindestens folgende Punkte berücksichtigen:

- Entfernen führender und nachfolgender Leerzeichen.
- Vereinheitlichen mehrfacher Leerzeichen.
- Groß-/Kleinschreibung ignorieren.

Beispiel:

„Max Mustermann“ und „max mustermann“ sollen innerhalb derselben Schicht als identische Anmeldung erkannt werden.

Die Prüfung muss serverseitig erfolgen.

Es soll keine globale Einschränkung geben, dass eine Person nur eine Schicht übernehmen darf.

## 4.5 Schichtkapazität

Jede Schicht besitzt eine konfigurierbare Kapazität.

Beispiel:

Kapazität: 4 Helfer

Sobald vier Anmeldungen vorliegen, darf keine weitere Anmeldung erfolgen.

Die Prüfung muss serverseitig und atomar erfolgen.

Insbesondere muss verhindert werden, dass bei zwei zeitgleichen Anmeldungen beide Benutzer den letzten freien Platz erhalten.

Die Datenbankfunktion muss deshalb die betreffende Schicht innerhalb einer Transaktion sperren bzw. serialisieren und die Kapazität unmittelbar vor dem Einfügen erneut prüfen.

Wenn kein Platz mehr verfügbar ist, wird eine verständliche Fehlermeldung angezeigt.

Beispiel:

„Leider ist diese Schicht inzwischen vollständig belegt. Bitte wähle eine andere Schicht.“

# 5. Persönlicher Abmeldelink

Die Abmeldefunktion ist ein wesentlicher Bestandteil der Anwendung.

Sie muss vollständig ohne E-Mail-Adresse und ohne Benutzerkonto funktionieren.

## 5.1 Generierung des Abmeldetokens

Bei jeder Anmeldung wird automatisch ein individueller, kryptografisch sicherer Zufallstoken erzeugt.

Vorgaben:

- Mindestens 32 zufällige Bytes.
- Erzeugung über die Web Crypto API (`crypto.getRandomValues()`).
- Darstellung als URL-sicherer String, beispielsweise Base64URL.
- Für jede Anmeldung wird ein neuer Token erzeugt.

Der Token darf nicht aus dem Namen, der Schicht-ID oder anderen vorhersehbaren Informationen abgeleitet werden.

## 5.2 Speicherung

Der vollständige Token darf nicht dauerhaft in der Datenbank gespeichert werden.

Stattdessen wird ein SHA-256-Hash des Tokens gespeichert.

Datenbankfeld:

`cancel_token_hash`

Die Hashberechnung erfolgt über die Web Crypto API (`crypto.subtle.digest`).

Der eigentliche Token bleibt ausschließlich beim Helfer.

Die Datenbankfunktion zur Anmeldung erhält den Hash und speichert ihn zusammen mit der Anmeldung.

Der Token darf nicht in Logs oder Fehlermeldungen geschrieben werden.

## 5.3 Aufbau des Abmeldelinks

Beispiel:

`https://USERNAME.github.io/helferliste/cancel.html#token=RANDOM_TOKEN`

Bevorzugt wird der Token im URL-Fragment übergeben, damit GitHub Pages und der Webserver ihn nicht
als Teil des HTTP-Pfads oder Query-Strings erhalten. Der Link enthält ausschließlich den persönlichen Token.

Es dürfen keine Namen oder sonstigen personenbezogenen Daten in der URL stehen.

## 5.4 Abmeldevorgang

Beim Öffnen des Abmeldelinks wird folgende Seite angezeigt:

`cancel.html`

Ablauf:

1. Token aus dem URL-Parameter lesen.
2. Token lokal auf Gültigkeit und Format prüfen.
3. Hash des Tokens berechnen.
4. Serverseitig die zugehörige Anmeldung ermitteln.
5. Die zugehörige Veranstaltung, den Veranstaltungstag und die Schicht anzeigen.
6. Den Helfer nach Bestätigung fragen, ob die Anmeldung wirklich gelöscht werden soll.
7. Bei Bestätigung die Anmeldung löschen.
8. Die zugehörige Schichtkapazität wird automatisch wieder freigegeben.
9. Eine Erfolgsmeldung anzeigen.

Beispiel:

„Möchtest du deine Anmeldung wirklich zurücknehmen?

Nikolausmarkt 2026  
Samstag, 12.12.2026  
Verkauf Vormittag  
10:00–14:00 Uhr“

Buttons:

- „Anmeldung zurücknehmen“
- „Abbrechen“

Nach erfolgreicher Abmeldung:

„Deine Anmeldung wurde erfolgreich gelöscht. Vielen Dank für deine Rückmeldung!“

## 5.5 Sicherheit des Abmeldevorgangs

Wichtig:

Das Öffnen des Abmeldelinks darf die Anmeldung noch nicht löschen.

Die Löschung erfolgt ausschließlich nach einer ausdrücklichen Bestätigung durch den Benutzer.

Dadurch wird verhindert, dass beispielsweise Link-Vorschauen von Messengern oder automatische Link-Scanner versehentlich Anmeldungen löschen.

Der Token muss serverseitig geprüft werden.

Ein ungültiger Token darf keine Informationen über andere Anmeldungen preisgeben.

Nach der Löschung ist der Token nicht mehr gültig.

Ein bereits verwendeter oder ungültiger Token führt zu einer neutralen Fehlermeldung.

## 5.6 Verlust des Abmeldelinks

Falls ein Helfer seinen persönlichen Abmeldelink verliert, kann er sich nicht selbstständig über seinen Namen abmelden.

In diesem Fall kann der Administrator die Anmeldung manuell löschen.

Es wird keine automatische Wiederherstellung über E-Mail angeboten.

# 6. Administrationsbereich

Der Administrationsbereich wird über folgende Datei bereitgestellt:

`admin.html`

Die Administration muss durch Supabase Auth geschützt werden.

## 6.1 Login

Der Administrator meldet sich mit E-Mail-Adresse und Passwort an.

Anforderungen:

- Keine öffentliche Registrierung.
- Login über Supabase Auth.
- Abmeldung möglich.
- Sitzung über Supabase verwalten.
- Geschützte Bereiche serverseitig absichern.
- Bei fehlender Berechtigung Weiterleitung zur Login-Seite.

## 6.2 Dashboard

Nach erfolgreichem Login wird ein Dashboard angezeigt.

Folgende Kennzahlen sollen dargestellt werden:

- Anzahl Veranstaltungen.
- Anzahl aktiver Veranstaltungen.
- Anzahl Veranstaltungstage.
- Anzahl Schichten.
- Anzahl angemeldeter Helfer.
- Anzahl noch freier Plätze.

Zusätzlich soll eine Übersicht der Veranstaltungen angezeigt werden.

## 6.3 Veranstaltungen verwalten

Der Administrator kann Veranstaltungen erstellen.

Felder:

- Veranstaltungsname
- URL-Kennung (Slug)
- Beschreibung
- Veröffentlichungsstatus
- Anmeldestatus
- Optionales Veranstaltungsdatum bzw. Zeitraum

Mögliche Status:

- Entwurf
- Veröffentlicht
- Archiviert

Eine Veranstaltung kann deaktiviert werden, ohne ihre bisherigen Daten zu löschen.

Der Anmeldestatus muss unabhängig vom Veröffentlichungsstatus steuerbar sein.

## 6.4 Veranstaltungstage verwalten

Jede Veranstaltung kann beliebig viele Veranstaltungstage enthalten.

Felder:

- Datum
- Optionale Bezeichnung
- Sortierung

Beispiele:

- Freitag, 11.12.2026
- Samstag, 12.12.2026
- Sonntag, 13.12.2026

Veranstaltungstage müssen öffentlich und in der Administration nach Datum aufsteigend dargestellt werden.
Die Datumssortierung hat Vorrang vor einer manuellen Sortierreihenfolge.

## 6.5 Schichten verwalten

Jeder Veranstaltungstag kann beliebig viele Schichten enthalten.

Felder:

- Schichtname
- Beginn
- Ende
- Anzahl benötigter Helfer
- Aktiv/Inaktiv
- Anmeldungen geöffnet/geschlossen
- Sortierreihenfolge

Beispiele:

- Aufbau: 08:00–10:00
- Verkauf Vormittag: 10:00–14:00
- Verkauf Nachmittag: 14:00–18:00
- Abbau: 18:00–20:00

Der Administrator kann Schichten jederzeit erstellen, bearbeiten und löschen.

Beim Löschen einer Schicht muss eine Sicherheitsabfrage erfolgen.

Falls bereits Helfer eingetragen sind, muss ausdrücklich darauf hingewiesen werden.

## 6.6 Automatische Schichtgenerierung

Zusätzlich zur manuellen Erstellung soll eine Funktion zum automatischen Generieren von Schichten vorhanden sein.

Eingaben:

- Beginn der ersten Schicht
- Ende der letzten Schicht
- Dauer einer Schicht in Minuten
- Optional eine Pause zwischen den Schichten
- Anzahl benötigter Helfer pro Schicht
- Bezeichnung bzw. Namensschema

Beispiel:

Beginn: 08:00  
Ende: 20:00  
Schichtdauer: 4 Stunden  
Pause: 0 Minuten  
Kapazität: 4 Helfer

Ergebnis:

- 08:00–12:00
- 12:00–16:00
- 16:00–20:00

Die generierten Schichten müssen vor dem Speichern in einer Vorschau angezeigt werden.

Die automatische Generierung darf vorhandene Schichten nicht unbemerkt überschreiben.

## 6.7 Helfer verwalten

Der Administrator kann sämtliche Anmeldungen einsehen.

Darstellung:

| Helfer | Veranstaltungstag | Schicht |
|---|---|---|
| Max Mustermann | 12.12.2026 | Aufbau |
| Anna Müller | 12.12.2026 | Verkauf Vormittag |

Folgende Aktionen müssen möglich sein:

- Anmeldung löschen.
- Namen bearbeiten.
- Anmeldung einer anderen Schicht zuordnen.
- Anmeldung manuell erstellen.

Bei Änderungen muss die Kapazität der Zielschicht erneut geprüft werden.

Bei manuellen Änderungen durch den Administrator muss die Anwendung ebenfalls die Regeln zur Vermeidung von Überbuchungen beachten.

Eine Verschiebung einer Anmeldung ist atomar umzusetzen:

- Quell- und Zielschicht werden in einer deterministischen Reihenfolge gesperrt.
- Die Zielkapazität und Duplikatregel werden innerhalb derselben Transaktion geprüft.
- Die Änderung wird in einem einzigen Commit gespeichert.
- Eine Reduzierung der Kapazität unter die vorhandene Belegung ist nicht erlaubt.

## 6.8 Anmeldungen sperren

Es müssen drei Sperrmöglichkeiten vorhanden sein:

1. Einzelne Schicht sperren.
2. Alle Schichten einer Veranstaltung sperren.
3. Gesamte Veranstaltung deaktivieren.

Gesperrte Schichten bleiben öffentlich sichtbar.

Es darf aber keine neue Anmeldung mehr möglich sein.

Bestehende Helfer bleiben sichtbar.

Abmeldungen über gültige persönliche Abmeldelinks sollen auch nach einer Anmeldesperre weiterhin möglich sein.

## 6.9 CSV-Export

Der Administrator kann sämtliche Anmeldungen einer Veranstaltung als CSV exportieren.

Spalten:

- Veranstaltung
- Datum
- Schicht
- Beginn
- Ende
- Vorname
- Nachname
- Anmeldedatum

Die CSV-Datei muss mit Microsoft Excel kompatibel sein.

Zeichensatz: UTF-8 mit BOM, damit Umlaute korrekt dargestellt werden.

Die Daten sollen nach Datum, Beginn und Nachname sortiert sein.

Es dürfen keine Abmeldetokens oder Token-Hashes exportiert werden.

Der Export muss zusätzlich folgende Regeln beachten:

- Felder werden mit Anführungszeichen geschützt und mit Semikolon getrennt.
- UTF-8-BOM wird am Dateianfang geschrieben.
- Felder, die in Microsoft Excel mit `=`, `+`, `-` oder `@` beginnen, werden durch einen führenden Apostroph
  neutralisiert.
- Das Anmeldedatum wird als ISO-Datum oder lokal lesbares Datum einschließlich Zeitzone ausgegeben.
- Die Exportfunktion darf ausschließlich für berechtigte Administratoren verfügbar sein.
- Die Datei darf keine internen IDs oder technischen Hashes enthalten.

# 7. QR-Code-Verwaltung

Für jede veröffentlichte Veranstaltung kann ein individueller QR-Code erzeugt werden.

Der QR-Code verweist auf die öffentliche Veranstaltungsseite.

Beispiel:

`https://USERNAME.github.io/helferliste/?event=nikolausmarkt-2026`

Anforderungen:

- QR-Code direkt im Administrationsbereich anzeigen.
- QR-Code als PNG herunterladen.
- QR-Code in ausreichender Auflösung erzeugen.
- Ziel-URL zusätzlich als Text anzeigen.
- QR-Code muss auch ausgedruckt gut lesbar sein.

Der QR-Code soll bei Änderungen an den Schichten unverändert bleiben, solange die Veranstaltungskennung gleich bleibt.

# 8. Datenbankstruktur

Die Datenbank wird mit PostgreSQL in Supabase umgesetzt.

Alle Tabellen erhalten UUIDs als Primärschlüssel.

## 8.1 Tabelle `events`

| Feld | Typ | Beschreibung |
|---|---|---|
| id | UUID | Primärschlüssel |
| name | TEXT | Veranstaltungsname |
| slug | TEXT | Eindeutige URL-Kennung |
| description | TEXT | Beschreibung |
| status | TEXT | draft, published, archived |
| active | BOOLEAN | Veranstaltung aktiviert/deaktiviert |
| registration_open | BOOLEAN | Anmeldungen geöffnet |
| created_at | TIMESTAMPTZ | Erstellungsdatum |
| updated_at | TIMESTAMPTZ | Änderungsdatum |
| deleted_at | TIMESTAMPTZ | Optionaler Soft-Delete-Zeitstempel |

## 8.2 Tabelle `event_days`

| Feld | Typ | Beschreibung |
|---|---|---|
| id | UUID | Primärschlüssel |
| event_id | UUID | Zugehörige Veranstaltung |
| date | DATE | Veranstaltungstag |
| label | TEXT | Optionale Tagesbezeichnung |
| sort_order | INTEGER | Sortierung |
| deleted_at | TIMESTAMPTZ | Optionaler Soft-Delete-Zeitstempel |

## 8.3 Tabelle `shifts`

| Feld | Typ | Beschreibung |
|---|---|---|
| id | UUID | Primärschlüssel |
| event_day_id | UUID | Zugehöriger Tag |
| name | TEXT | Schichtname |
| start_time | TIME | Beginn |
| end_time | TIME | Ende |
| capacity | INTEGER | Maximale Helferzahl |
| active | BOOLEAN | Schicht aktiv |
| registration_open | BOOLEAN | Anmeldung geöffnet |
| sort_order | INTEGER | Sortierung |
| deleted_at | TIMESTAMPTZ | Optionaler Soft-Delete-Zeitstempel |

## 8.4 Tabelle `registrations`

| Feld | Typ | Beschreibung |
|---|---|---|
| id | UUID | Primärschlüssel |
| shift_id | UUID | Zugehörige Schicht |
| first_name | TEXT | Vorname |
| last_name | TEXT | Nachname |
| normalized_name | TEXT | Normalisierter Name für Duplikatprüfung |
| cancel_token_hash | TEXT | SHA-256-Hash des Abmeldetokens |
| created_at | TIMESTAMPTZ | Anmeldedatum |

Für `registrations` muss eine serverseitige Eindeutigkeitsregel für `shift_id` und `normalized_name` eingerichtet werden.

Die Datenbank muss außerdem sicherstellen, dass eine Anmeldung nur einer gültigen Schicht zugeordnet werden kann.

Die Namensnormalisierung erfolgt in der Datenbankfunktion und muss mindestens UTF-8-NFC-Normalisierung,
Entfernung führender/nachfolgender und mehrfacher Unicode-Leerzeichen sowie Groß-/Kleinschreibungsvereinheitlichung
beachten. Vorname und Nachname sind jeweils auf eine festgelegte maximale Länge zu begrenzen; Steuerzeichen dürfen
nicht gespeichert werden.

Verbindliche Datenbankregeln:

- `events.slug` ist eindeutig und darf nur Kleinbuchstaben, Ziffern und Bindestriche enthalten.
- `event_days.date` darf je Veranstaltung nur einmal vorkommen.
- `shifts.capacity > 0`.
- `shifts.end_time > shifts.start_time`.
- `sort_order` darf nicht negativ sein.
- Vor- und Nachname dürfen nicht leer sein.
- `cancel_token_hash` ist exakt 64 Zeichen lang und hexadezimal.
- `cancel_token_hash` ist pro Registrierung eindeutig.
- Die Kombination aus `shift_id` und `normalized_name` ist eindeutig.
- Die Foreign Keys für Anmeldungen müssen Löschungen verhindern, wenn dabei Daten verloren gehen könnten.
- Starre Kaskadenlöschung ist für `events`, `event_days`, `shifts` und `registrations` nicht erlaubt.

## 8.5 Tabelle `administrators`

| Feld | Typ | Beschreibung |
|---|---|---|
| user_id | UUID | Supabase Auth User ID |
| created_at | TIMESTAMPTZ | Erstellungsdatum |

Diese Tabelle enthält ausschließlich explizit berechtigte Administratoren.

Zusätzlich ist ein `audit_log` zu führen. Er enthält mindestens:

- Zeitstempel.
- `administrator_user_id`.
- Aktion.
- Betroffene Entität und Entitäts-ID.
- Optional vorherige und neue Werte als redigierte JSON-Daten.

Abmeldetokens, Token-Hashes und vollständige personenbezogene Datensätze dürfen nicht in das Audit-Log geschrieben werden.

## 8.6 Beziehungen

- `events` zu `event_days`: 1:n
- `event_days` zu `shifts`: 1:n
- `shifts` zu `registrations`: 1:n
- `administrators` zu Supabase Auth: 1:1

Beim Löschen einer Veranstaltung müssen die zugehörigen Datensätze kontrolliert behandelt werden. Ein unbeabsichtigtes kaskadierendes Löschen von Anmeldungen soll vermieden werden.

Für Veranstaltungen, Veranstaltungstage und Schichten wird ein Soft Delete mit `deleted_at` verwendet.
Eine Schicht darf nicht gelöscht werden, solange dafür ein Löschkonzept mit bestehenden Anmeldungen nicht
ausdrücklich bestätigt wurde. Die Admin-Funktion muss dabei vorab Anzahl und betroffene Helfer anzeigen.

# 9. Sicherheit und Datenbankzugriff

Sicherheit ist ein zentraler Bestandteil der Anwendung.

## 9.1 Row Level Security

Für alle Tabellen muss Row Level Security aktiviert werden.

Öffentliche Benutzer dürfen keine direkten Schreibzugriffe auf die Tabellen erhalten.

Die öffentliche Anwendung erhält ausschließlich Zugriff auf ausdrücklich freigegebene Datenbankfunktionen.

Für alle als `SECURITY DEFINER` implementierten Funktionen gelten:

- Ein fixer `search_path`, der keine fremden Schemas enthält.
- Keine direkte Ausführungsberechtigung für die Rolle `PUBLIC`.
- Ausführungsberechtigung nur für `anon` und/oder `authenticated`, soweit fachlich erforderlich.
- Explizite Rückgabe neutraler Fehlercodes ohne technische Datenbankdetails.
- Keine Rückgabe von Token-Hashes oder nicht erforderlichen technischen Feldern.

## 9.2 Öffentliche Daten

Öffentlich sichtbar sind:

- Veröffentlichte Veranstaltungen.
- Veranstaltungstage.
- Öffentliche Schichten einschließlich geschlossen gesperrter oder inaktiver Schichten.
- Namen der angemeldeten Helfer.
- Schichtbelegungen.

Nicht öffentlich sichtbar sind:

- Abmeldetoken.
- Abmeldetoken-Hashes.
- Administratorinformationen.
- Interne technische Daten.

Die öffentlichen Lesezugriffe sollen über eine kontrollierte Datenbankfunktion oder eine entsprechend abgesicherte öffentliche View erfolgen.

Es darf keine Möglichkeit geben, über die öffentliche API die Token-Hashes auszulesen.

## 9.3 Datenbankfunktionen

Folgende serverseitige Funktionen sollen implementiert werden:

`get_public_event(slug)`

Liefert die öffentliche Veranstaltungsübersicht inklusive Schichten, Belegungen und Helfernamen.

`register_for_shift(shift_id, first_name, last_name, cancel_token_hash)`

Prüft:

- Existiert die Schicht?
- Ist die Veranstaltung veröffentlicht?
- Ist die Anmeldung geöffnet?
- Ist die Schicht aktiv?
- Ist noch ein Platz verfügbar?
- Existiert bereits eine Anmeldung mit demselben normalisierten Namen?

Bei erfolgreicher Prüfung wird die Anmeldung atomar gespeichert.

`get_cancellation_details(token_hash)`

Liefert ausschließlich die für die Bestätigungsseite notwendigen Angaben zur eigenen Anmeldung.

`cancel_registration(token_hash)`

Löscht ausschließlich die Anmeldung, deren Token-Hash exakt übereinstimmt.

Die Funktion darf keine Anmeldung über Namen oder Schicht-ID löschen.

`admin_*`

Administrative Funktionen für Veranstaltungen, Tage, Schichten und Anmeldungen.

Alle administrativen Funktionen müssen die Administratorberechtigung serverseitig überprüfen.
Die Prüfung erfolgt über `auth.uid()` und einen expliziten Eintrag in `administrators`; eine Frontend-Rolle oder
ein ausgeblendeter Menüpunkt ist keine Berechtigung.

Die öffentlichen und administrativen RPC-Funktionen sollen stabile maschinenlesbare Fehlercodes zurückgeben.
Öffentliche Benutzer erhalten zusätzlich eine verständliche deutsche Übersetzung; technische Datenbankdetails
werden niemals ausgegeben.

Mindestens folgende Fehlercodes sind vorzusehen:

- `EVENT_NOT_FOUND`
- `EVENT_NOT_PUBLISHED`
- `EVENT_NOT_ACTIVE`
- `REGISTRATION_CLOSED`
- `SHIFT_NOT_ACTIVE`
- `SHIFT_FULL`
- `DUPLICATE_REGISTRATION`
- `INVALID_TOKEN`
- `TOKEN_ALREADY_USED`
- `UNAUTHORIZED`
- `RATE_LIMITED`

## 9.4 Datenbanktransaktionen

Die Anmeldung und die Prüfung der Kapazität müssen innerhalb einer atomaren Datenbanktransaktion stattfinden.

Die Schicht muss dabei so gesperrt werden, dass parallele Anmeldungen nicht zu einer Überbuchung führen können.

Eine einfache Prüfung im JavaScript-Frontend reicht nicht aus.

## 9.5 Missbrauchsschutz

Da öffentliche Benutzer ohne Registrierung Anmeldungen erstellen können, sollen zusätzliche Schutzmaßnahmen vorgesehen werden:

- Eingabevalidierung auf Client- und Serverseite.
- Begrenzung der Namenslänge.
- Begrenzung der Anzahl von Anmeldeversuchen, mindestens pro IP und pro Schicht.
- Rate-Limiting über eine Supabase Edge Function, PostgreSQL-basierte Anfragezählung oder eine vergleichbare serverseitige Komponente.
- Honeypot nur als zusätzliche heuristische Prüfung.
- CAPTCHA bei auffälligem Verhalten oder Überschreiten des konfigurierbaren Limits.
- Konkrete Grenzwerte und Sperrzeiträume werden konfigurierbar, aber für Produktion verbindlich festgelegt.
- Ungültige oder überschrittene Anfragen müssen neutrale deutsche Fehlermeldungen liefern.

Keine sicherheitsrelevante Prüfung darf ausschließlich im Browser stattfinden.

# 10. Design und Benutzerfreundlichkeit

Das Design soll modern, übersichtlich und zurückhaltend sein.

Anforderungen:

- Mobile First.
- Gute Bedienbarkeit auf Smartphones.
- Große Schaltflächen.
- Gut lesbare Schrift.
- Klare Statusanzeigen.
- Übersichtliche Schichtkarten.
- Einheitliche Farben und Abstände.
- Responsive Darstellung auf Tablets und Desktop-PCs.
- Barrierearme Bedienung.
- Verständliche Fehlermeldungen.

Die öffentliche Seite soll ohne Login und möglichst ohne unnötige Zwischenschritte nutzbar sein.

Der Administrationsbereich darf eine etwas informationsreichere Oberfläche besitzen.

Es soll keine unnötige Abhängigkeit von externen Tracking- oder Werbediensten geben.

Persistierte Veranstaltungsnamen, Beschreibungen und Nutzereingaben werden standardmäßig als Text behandelt.
HTML wird nicht dynamisch in `innerHTML` eingebaut. Benötigt eine Beschreibung tatsächlich Formatierungen,
muss eine serverseitige oder explizite Frontend-Sanitization mit einer eng begrenzten Whitelist verwendet werden.

Für die QR-Code-Bibliothek und weitere externe JavaScript-Abhängigkeiten werden feste Versionen verwendet.
Eine Content-Security-Policy soll das Laden von Skripten, Formularen und externen Diensten auf das notwendige
Minimum beschränken.

# 11. Projektstruktur

Das GitHub-Repository soll folgendermaßen aufgebaut sein:

```text
helferliste/
│
├── index.html
├── admin.html
├── cancel.html
├── login.html
│
├── css/
│   ├── style.css
│   ├── admin.css
│   └── login.css
│
├── js/
│   ├── config.js
│   ├── supabase.js
│   ├── app.js
│   ├── registration.js
│   ├── cancellation.js
│   ├── admin.js
│   ├── auth.js
│   ├── qr-code.js
│   └── utils.js
│
├── sql/
│   ├── schema.sql
│   ├── policies.sql
│   ├── functions.sql
│   └── seed.sql
├── supabase/
│   └── migrations/
│       └── <zeitstempel>_<beschreibung>.sql
│
├── assets/
│   ├── logo.svg
│   └── favicon.ico
│
├── README.md
└── .gitignore
```

Die Dateien sollen logisch voneinander getrennt sein.

Die Datenbankfunktionen und Sicherheitsrichtlinien sollen vollständig versioniert im GitHub-Repository liegen.
Jede Änderung ist über eine wiederholbare Migration verfügbar. `schema.sql`, `policies.sql` und `functions.sql`
können als dokumentierende Referenz dienen, dürfen aber keinen von den migrationsbasierten Änderungen abweichenden
Zustand beschreiben.

# 12. Fehlerbehandlung

Die Anwendung muss typische Fehlerfälle abfangen.

Beispiele:

- Keine Internetverbindung.
- Supabase nicht erreichbar.
- Veranstaltung nicht gefunden.
- Veranstaltung nicht veröffentlicht.
- Veranstaltung deaktiviert.
- Schicht ausgebucht.
- Schicht geschlossen.
- Doppelte Anmeldung.
- Ungültiger Abmeldelink.
- Bereits verwendeter Abmeldelink.
- Administrator nicht angemeldet.
- Fehlende Berechtigung.

Fehler sollen in verständlicher deutscher Sprache angezeigt werden.

Technische Details dürfen nicht an öffentliche Benutzer ausgegeben werden.

# 13. Datenschutz

Es werden nur die für die Helferorganisation notwendigen personenbezogenen Daten gespeichert.

Erfasste Daten:

- Vorname
- Nachname
- Zugehörige Schicht
- Anmeldedatum
- Hash des persönlichen Abmeldetokens

Es werden keine E-Mail-Adressen oder Telefonnummern erfasst.

Die Datenschutzhinweise müssen erklären:

- Welche Daten gespeichert werden.
- Zu welchem Zweck sie verarbeitet werden.
- Dass die Namen öffentlich für andere Besucher sichtbar sind.
- Wie lange die Daten gespeichert werden.
- Wie eine Abmeldung möglich ist.
- Wer für die Datenverarbeitung verantwortlich ist.

Die Löschfristen müssen vom Veranstalter festgelegt werden.

Abgeschlossene Veranstaltungen sollen archiviert und nach Ablauf der festgelegten Aufbewahrungsfrist gelöscht werden können.

Die Datenschutzerklärung muss zusätzlich enthalten:

- Name und Kontaktdaten des Verantwortlichen.
- Rechtsgrundlage der Verarbeitung.
- Zweck der Organisation von Schichten und der öffentlichen Namensanzeige.
- Supabase-Rechenregion und Hinweise zur Auftragsverarbeitung.
- Konkrete Aufbewahrungsfrist oder klare Verknüpfung mit festgelegten Veranstaltungszeiträumen.
- Abmelde- und Löschmöglichkeiten für Betroffene und Administratoren.
- Hinweis, dass Abmeldelinks persönliche Bearer-Links sind und vertraulich behandelt werden müssen.
- Löschung oder wirksame Anonymisierung nach Ablauf der Aufbewahrungsfrist.

Vor jeder Anmeldung muss ein kurzer Datenschutzhinweis sichtbar sein. Die öffentliche Sichtbarkeit des Namens
muss ausdrücklich bestätigt werden können.

# 14. Testanforderungen

Vor der Veröffentlichung müssen folgende Tests durchgeführt werden.

## Öffentlicher Bereich

- Veranstaltung wird korrekt angezeigt.
- Veranstaltungstage werden korrekt sortiert.
- Schichten werden korrekt angezeigt.
- Helfernamen sind sichtbar.
- Freie Plätze werden korrekt berechnet.
- Anmeldung mit Vor- und Nachname funktioniert.
- Mehrfachanmeldungen für unterschiedliche Schichten funktionieren.
- Doppelte Anmeldung derselben Person für dieselbe Schicht wird verhindert.
- Anmeldung bei ausgebuchter Schicht wird verhindert.

## Abmeldelink

- Für jede Anmeldung wird ein eigener Token erzeugt.
- Der Token ist ausreichend zufällig.
- In der Datenbank wird ausschließlich der Hash gespeichert.
- Der Abmeldelink funktioniert.
- Die richtige Anmeldung wird angezeigt.
- Das Öffnen des Links löscht noch nichts.
- Erst nach Bestätigung wird gelöscht.
- Ein ungültiger Token wird abgewiesen.
- Ein bereits verwendeter Token funktioniert nicht erneut.
- Nach einer Abmeldung wird der Platz wieder freigegeben.
- Ein Messenger-Link-Preview darf keine Anmeldung löschen.

## Administration

- Login funktioniert.
- Nicht angemeldete Benutzer können nicht auf Adminfunktionen zugreifen.
- Nicht berechtigte Benutzer können keine administrativen Daten ändern.
- Veranstaltungen können erstellt werden.
- Tage können hinzugefügt werden.
- Schichten können erstellt und bearbeitet werden.
- Automatische Schichtgenerierung funktioniert.
- Kapazitäten können geändert werden.
- Helfer können bearbeitet und gelöscht werden.
- CSV-Export funktioniert.
- QR-Code wird korrekt generiert.

## Parallelität

Es muss ausdrücklich getestet werden, dass bei einer Schicht mit nur einem freien Platz zwei gleichzeitig eingehende Anmeldungen nicht beide erfolgreich gespeichert werden.

## Sicherheit und Datenmodell

- RLS wird mit Anmeldungen unter der Rolle `anon` und `authenticated` getestet.
- Ohne Administratorberechtigung dürfen keine administrativen RPC-Funktionen ausführbar sein.
- Administratorrechte werden für einen anderen Supabase-Benutzer als den angemeldeten Benutzer abgelehnt.
- Alle RPC-Funktionen mit `SECURITY DEFINER` werden auf festen `search_path` und entzogenes `PUBLIC` geprüft.
- Unicode-Namen, führende/nachfolgende Leerzeichen, Mehrfachleerzeichen und Sonderzeichen werden getestet.
- Eingaben mit überlangen Namen und Steuerzeichen werden abgewiesen.
- Kein Hash oder Klartexttoken darf in öffentlichen Antworten oder Logs erscheinen.
- CSV-Dateien werden auf Excel-Formel-Injection mit Feldern beginnend mit `=`, `+`, `-` und `@` geprüft.
- Persistierte Inhalte werden auf XSS in Öffentlicher Seite und Administration geprüft.
- Der Abmeldelink wird getestet, ohne dass Analytics oder Link-Vorschauen die Anmeldung löschen.
- Referrer und Serverlogs dürfen keine Abmeldetoken enthalten.

## Barrierefreiheit und Betrieb

- Öffentliche und administrative Bedienung werden per Tastatur vollständig getestet.
- Statusfarben werden durch sichtbare Textinformationen ergänzt.
- Tastaturfokus, Kontrast und Beschriftung werden geprüft.
- Die Anwendung wird bei langsamer Verbindung und fehlender Internetverbindung getestet.
- Backup und Restore werden in einer nicht produktiven Umgebung mindestens einmal durchgeführt.
- Nach einem Restore werden RLS, Migration und öffentlich ausführbare RPC-Funktionen geprüft.

# 15. Akzeptanzkriterien

Die Anwendung gilt als fertiggestellt, wenn:

1. Sie über GitHub Pages öffentlich erreichbar ist.
2. Veranstaltungen über individuelle QR-Codes aufgerufen werden können.
3. Mehrere Veranstaltungen parallel verwaltet werden können.
4. Beliebig viele Veranstaltungstage angelegt werden können.
5. Beliebig viele Schichten je Tag angelegt werden können.
6. Schichten manuell und automatisch erstellt werden können.
7. Helfer sich ohne Registrierung anmelden können.
8. Vor- und Nachname für die Anmeldung ausreichen.
9. Alle Helfernamen öffentlich sichtbar sind.
10. Die Kapazität jeder Schicht eingehalten wird.
11. Doppelte Anmeldungen derselben Person innerhalb einer Schicht verhindert werden.
12. Jeder Helfer einen persönlichen Abmeldelink erhält.
13. Der Abmeldelink ohne E-Mail-Adresse funktioniert.
14. Der Abmeldelink nur die zugehörige Anmeldung löschen kann.
15. Die Löschung erst nach ausdrücklicher Bestätigung erfolgt.
16. Administratoren alle Veranstaltungen und Anmeldungen verwalten können.
17. Ein CSV-Export verfügbar ist.
18. Die Anwendung auf Smartphones und Desktop-PCs funktioniert.
19. Alle sicherheitsrelevanten Prüfungen serverseitig erfolgen.
20. Statusmodell, Sichtbarkeit und Sperren verhalten sich gemäß Abschnitt 3.3.
21. Keine Veranstaltungen, Tage oder Schichten werden unbeabsichtigt mit bestehenden Anmeldungen kaskadiert gelöscht.
22. CSV-Export und persistierte Texte sind gegen Excel- beziehungsweise HTML-Injection abgesichert.
23. RLS und administrative RPC-Berechtigungen wurden als negative und positive Tests geprüft.
24. Namensnormalisierung ist Unicode-bereinigt und duplikatbeständig.
25. Datenbankmigrationen sind aus Staging reproduzierbar und wurden gegen einen Produktionsbackup-Klon getestet.

# 16. Entwicklungsreihenfolge

Die Entwicklung soll in folgenden Phasen erfolgen:

**Phase 1 – Projektgrundlage**

- GitHub-Repository erstellen.
- Projektstruktur erstellen.
- GitHub Pages aktivieren.
- Grunddesign entwickeln.
- Supabase-Projekt einrichten.

**Phase 2 – Datenbank**

- Tabellen erstellen.
- Beziehungen definieren.
- Row Level Security einrichten.
- Datenbankfunktionen entwickeln.
- Administratorberechtigungen einrichten.

**Phase 3 – Öffentliche Helferliste**

- Veranstaltungsübersicht.
- Tages- und Schichtdarstellung.
- Helferlisten.
- Kapazitätsanzeige.
- Anmeldefunktion.

**Phase 4 – Abmeldesystem**

- Kryptografische Token-Erzeugung.
- Hash-Speicherung.
- Persönliche Abmeldelinks.
- Bestätigungsseite.
- Sichere Löschfunktion.

**Phase 5 – Administration**

- Login.
- Dashboard.
- Veranstaltungsverwaltung.
- Tagesverwaltung.
- Schichtverwaltung.
- Automatische Schichtgenerierung.
- Helferverwaltung.
- CSV-Export.
- QR-Code-Verwaltung.

**Phase 6 – Qualitätssicherung**

- Funktionstests.
- Sicherheitstests.
- Parallelitätstests.
- Smartphone-Tests.
- Datenschutzprüfung.
- Veröffentlichung.

# 17. Allgemeine Entwicklungsanforderungen

## Ergänzung: Sachspenden

Neben Helferschichten werden pro Veranstaltungstag unabhängige Spendenangebote verwaltet.
Ein Angebot hat eine Bezeichnung, Beschreibung, benötigte Stückzahl und ein Abgabezeitfenster am jeweiligen Tag.
Die Administration bietet ein Eingabefenster zum Anlegen und Bearbeiten sowie eine separate Sperre für Zusagen.

Eine Zusage zählt genau eine Spende und enthält Vorname, Nachname sowie die Beschreibung der gespendeten Sache,
beispielsweise „Apfelkuchen“. Mehrere Zusagen derselben Person für unterschiedliche Kuchen sind erlaubt.
Öffentlich sichtbar sind Bedarf, Zusagenanzahl, Abgabezeitfenster, Spendernamen und Spendenbeschreibungen.
Kapazität und Veranstaltungssperren werden serverseitig geprüft; parallele Zusagen werden pro Angebot serialisiert.
Die benötigte Anzahl darf bei Änderungen nicht unter die bestehende Zusagenanzahl sinken.

Jede Zusage erhält einen eigenen kryptografischen Abmeldelink mit ausschließlich lokal übergebenem Token.
Es wird nur der Token-Hash gespeichert. Abmeldungen erfolgen erst nach Bestätigung und bleiben auch
nach einer Sperre oder einem Soft Delete der Veranstaltung möglich. Bestehende Helfer-Abmeldelinks bleiben gültig.
Administratoren dürfen Zusagen löschen. Angebote mit Zusagen werden nicht gelöscht; sie können gesperrt werden.
Beim Soft Delete einer Veranstaltung bleiben ihre Spendenangebote und Zusagen in der Datenbank erhalten.
Alle neuen Tabellen haben RLS; öffentliche und administrative Zugriffe erfolgen ausschließlich über freigegebene RPCs.

## Allgemeine Grundsätze

Bei der Implementierung sind folgende Grundsätze einzuhalten:

- Sauber strukturierter und kommentierter Code.
- Keine unnötigen Frameworks.
- Keine Zugangsdaten oder geheimen Schlüssel im Frontend.
- Alle Datenbankänderungen müssen nachvollziehbar und versioniert sein.
- Alle Eingaben serverseitig validieren.
- Alle Berechtigungen serverseitig überprüfen.
- Keine Überbuchung ermöglichen.
- Keine Abmeldetokens im Klartext speichern.
- Verständliche deutsche Benutzeroberfläche.
- Einheitliches und responsives Design.
- Keine unvollständigen Platzhalterfunktionen in der fertigen Anwendung.

Die Anwendung soll nach Abschluss aller Entwicklungsphasen vollständig funktionsfähig und ohne manuelle Eingriffe in die Datenbank im normalen Veranstaltungsbetrieb nutzbar sein.
