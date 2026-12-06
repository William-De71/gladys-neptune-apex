# Gladys Neptune Apex

[English](README.md) · [Français](README.fr.md) · **Deutsch** · [Español](README.es.md)

[![Lizenz: Apache-2.0](https://img.shields.io/badge/Lizenz-Apache--2.0-blue.svg)](LICENSE)
[![Neueste Version](https://img.shields.io/github/v/release/William-De71/gladys-neptune-apex?sort=semver)](https://github.com/William-De71/gladys-neptune-apex/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-neptune-apex/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-neptune-apex/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Neptune Apex für Gladys Assistant](cover.jpg)

Externe Integration von [Gladys Assistant](https://gladysassistant.com) für den Aquariencomputer **Neptune Systems Apex**: seine Sonden, die Riffchemie eines Trident, seine Ausgänge und Fütterungen in Gladys, im lokalen Netzwerk, mit Szenen, die dich vor einem Alarm oder Stromausfall warnen, und Widgets für das Becken.

Benutzerdokumentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Nicht mit Neptune Systems verbunden. Geschrieben nach dem Verhalten der Weboberfläche des Apex, wie es die Open-Source-Clients [itchannel/apex-ha](https://github.com/itchannel/apex-ha), [roblandry/apex-fusion-home-assistant](https://github.com/roblandry/apex-fusion-home-assistant) und [denov/home-assistant-apex-neptune](https://github.com/denov/home-assistant-apex-neptune) beschreiben (kein Code kopiert), und gegen einen erfundenen Apex per HTTP getestet; noch nicht gegen einen echten Apex.

## Funktionen

- **Lokal, ohne Cloud**: Gladys liest `/cgi-bin/status.json` auf dem Apex, wie seine Webseite; Apex Fusion wird nicht genutzt.
- **Der Apex als Gladys-Gerät**: jede Sonde und jeder Sensor, den er meldet (Temperatur, pH, Salinität, ORP, Trident, EB832-Verbrauch, Schalter), und die Fütterungspause (A bis D starten, beenden).
- **Ein Gerät pro Ausgang**: eingeschaltet oder nicht, und sein Modus (Auto, Erzwungen an, Erzwungen aus).
- **Befehle standardmäßig aus**: Ein Aquarium lebt; Ausgänge und Fütterungen brauchen einen Schalter und das Passwort.
- **4 Szenenauslöser**, **3 Szenenaktionen** und **2 Dashboard-Widgets** (unten), eine Taste **Verbindung testen**.
- Vier Sprachen überall: Englisch, Französisch, Deutsch, Spanisch.

## Funktionsweise

![Architektur: Der Container der Integration liest den Apex per HTTP im lokalen Netzwerk und steuert ihn über seine REST-API (Illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "REST /api/integration/v1/* + WebSocket" --> I[Container gladys-neptune-apex]
  I -- "Geräte, geänderte Zustände, Szenenereignisse, Widgets" --> G
  I -- "GET /cgi-bin/status.json (alle 30 s)" --> A[Neptune Apex]
  I -- "POST /rest/login, GET /rest/config, PUT /rest/status/outputs|feed" --> A
  S[(/data/state.json)] -- "zuletzt gemeldeter Stromausfall" --> I
```

Von einer Lesung zu einem Befehl:

```mermaid
sequenceDiagram
  participant U as Benutzer
  participant G as Gladys
  participant I as Integration
  participant A as Apex
  I->>A: GET /cgi-bin/status.json
  A-->>I: Eingänge, Ausgänge, Fütterung, Strom
  I->>G: entdeckte Geräte (Apex + Ausgänge)
  U->>G: Entdecken, Apex und Ausgänge hinzufügen
  I->>G: geänderte Zustände alle 30 s
  A-->>I: SndAlm_I6 AOF → AON
  I->>G: Ereignis alarm_changed (on)
  G->>I: Szenenaktion start_feed B
  I->>A: POST /rest/login, PUT /rest/status/feed/2
  I->>A: GET /cgi-bin/status.json
  I->>G: Fütterungspause = B
```

### Transport

Nur lokal: einfaches HTTP zum Apex in deinem Netzwerk (`status.json`, dann die REST-API für Befehle oder das Statusformular eines Apex Classic). Keine Daten verlassen dein Netzwerk.

## Geräte und Funktionen

| Gerät   | Funktion                    | Kategorie / Typ                             | Einheit      |
| ------- | --------------------------- | ------------------------------------------- | ------------ |
| Apex    | Fütterungspause             | `text` / `select`                           | —            |
| Apex    | Temp                        | `temperature-sensor` / dezimal              | °C oder °F   |
| Apex    | pH                          | `ph-sensor` / dezimal                       | pH           |
| Apex    | ORP                         | `orp-sensor` / dezimal                      | mV           |
| Apex    | Cond, Alk, Ca, Mg, NO3, PO4 | `counter-sensor` / dezimal                  | — (im Namen) |
| Apex    | Amps, pwr, volts (EB832)    | `energy-sensor` / Strom, Leistung, Spannung | A, W, V      |
| Apex    | Schalter                    | `opening-sensor` / binär                    | —            |
| Ausgang | Strom                       | `switch` / binär                            | —            |
| Ausgang | Modus                       | `text` / `select`                           | —            |

Gladys akzeptiert keine Einheit an einem Zähler: Die Einheit der Riffchemie (dKH, ppm) steht im Namen.

## Szenenauslöser, Aktionen und Widgets

![Generierte Illustration der zwei Widgets: das Aquarium mit Sondenkacheln, Fütterung, Alarmen und Fütterungstaste, und die Ausgänge des Apex — kein Screenshot](docs/assets/widgets.de.png)

| Art      | Schlüssel            | Verwendung                                          |
| -------- | -------------------- | --------------------------------------------------- |
| Auslöser | `feed_changed`       | Eine Fütterung beginnt oder endet (A bis D)         |
| Auslöser | `alarm_changed`      | Ein Alarmausgang (SndAlm, SndWrn…) geht an oder aus |
| Auslöser | `power_restored`     | Ein Stromausfall ist vorbei: Beginn, Ende, Minuten  |
| Auslöser | `connection_changed` | 90 s still (verloren) oder zurück                   |
| Aktion   | `start_feed`         | Feed A bis D starten (Befehle erlaubt)              |
| Aktion   | `cancel_feed`        | Die laufende Fütterung beenden                      |
| Aktion   | `set_output_mode`    | Auto, Erzwungen an, Erzwungen aus                   |
| Widget   | `aquarium`           | Sondenkacheln, Fütterung, Alarme, Feed oder Beenden |
| Widget   | `outputs`            | Ausgänge an oder aus, Auto oder erzwungen (Filter)  |

Beispiele: Wenn das Becken über 27 °C steigt → eine Nachricht senden; wenn der Apex einen Alarm auslöst → eine Lampe blinken lassen und `{{triggerEvent.data.output}}` ansagen; wenn du für den Tag gehst → Feed B starten.

## Voraussetzungen

- Gladys Assistant **5.3.0** oder neuer (ältere Instanzen können sie nicht installieren).
- Ein Neptune Apex im selben Netzwerk wie Gladys, mit fester IP-Adresse.

## Installation

- **Aus dem Store**: Integrationen → Neptune Apex → Installieren.
- **Über die Repository-URL**: Integrationen → externe Integration → `https://github.com/William-De71/gladys-neptune-apex`.
- **Entwicklermodus**: `npm start` mit den Variablen von Gladys starten (siehe Entwicklung).

## Konfiguration

| Feld oder Taste   | Standard    | Bedeutung                                                    |
| ----------------- | ----------- | ------------------------------------------------------------ |
| Adresse des Apex  | —           | `192.168.1.30` (`:Port` hinzufügen, falls geändert)          |
| Benutzername      | admin       | Login der Apex-Webseite                                      |
| Passwort          | —           | Nötig für Befehle und die Temperatureinheit                  |
| Befehle erlauben  | nein        | Ausgänge und Fütterungen aus Gladys                          |
| Leseintervall     | 30 s        | 15 bis 300 Sekunden                                          |
| Temperatureinheit | automatisch | Folgt dem Apex oder erzwungen                                |
| Sprache der Texte | automatisch | Namen der Funktionen und ihrer Optionen                      |
| Verbindung testen | —           | Liest den Apex, prüft die Anmeldung, zeigt den Befehlsstatus |

## Verwendung

1. Gib die Adresse des Apex (und sein Passwort für Befehle) ein und drücke **Verbindung testen**.
2. **Entdecken**, dann den Apex und die gewünschten Ausgänge hinzufügen.
3. Die Widgets **Aquarium** und **Apex-Ausgänge** zu einem Dashboard hinzufügen.
4. Szenen schreiben: ein Alarm über einer Temperatur, die Alarme des Apex, ein Stromausfall, eine Fütterung.

## Entwicklung

```bash
npm install
npm test                       # node --test, nur ein erfundener Apex auf 127.0.0.1
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg aus docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<Sprache>.png
```

Lokal liest das SDK `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` und `GLADYS_INTEGRATION_SELECTOR` (von Gladys im Entwicklermodus geliefert), und die Integration liest `TZ` (erste Vermutung der Sprache). `DEBUG=gladys-integration-sdk` zeigt die SDK-Logs.

Die Tests decken den HTTP-Client gegen einen erfundenen Apex auf 127.0.0.1 ab (status.json mit und ohne Basic-Authentifizierung, die REST-Sitzung per Cookie oder im Body, eine abgelaufene Sitzung, ein 429, ein Apex Classic, Fehler), das Modell (beide Statusformen, Ausgänge, Temperatureinheiten), die Geräte (von der Erkennung verlangte Felder, Kategorie/Typ-Paare, Einheiten, Zustände), die Widgets (`validateWidgetContent`), das Manifest, die vier Sprachen, das Release-Skript und die ganze Integration gegen das falsche Gladys des SDK (Zustände, Auslöser, Befehle und ihr Schalter, kein Echo, ein verlorener Apex, ein Neustart). `test/structure.test.js` friert jeden von Nutzern gespeicherten Schlüssel ein.

## Release-Prozess

![Release-Pipeline (Illustration)](docs/assets/release-pipeline.svg)

Jeder Merge auf `main` startet die CI und berechnet dann die Version aus den [Conventional Commits](https://www.conventionalcommits.org/) seit dem letzten Tag: `feat` → Minor, `fix` / `perf` → Patch, `!` oder `BREAKING CHANGE` → Major (ein Minor vor 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` allein veröffentlichen nichts. Der Changelog-Abschnitt wird generiert, der Tag gepusht, das Multi-Architektur-Image gebaut, dann erhält `main` den Release-Commit, das GitHub Release wird erstellt und ein letzter Job prüft das öffentliche Image, den Store-Validator und das Topic.

- Der Titel des Pull Requests wird zum Squash-Commit und dann zur Changelog-Zeile: Schreibe ihn auf Englisch, für den Nutzer (`pr-title.yml` prüft ihn). Bearbeite `CHANGELOG.md` nie von Hand.
- 1.0.0 ist eine Entscheidung: Actions → Release → Run workflow mit `release-as: 1.0.0`. `dry-run` zeigt Version und Notizen, ohne zu veröffentlichen.
- **Geschützter Branch**: Rulesets verlangen einen Pull Request auf `main` und sperren die `v*`-Tags; nur der Maintainer und Deploy Keys kommen durch. Das Release pusht mit dem Deploy Key der Umgebung `release` (Secret `RELEASE_DEPLOY_KEY`, nur `main`): Ein Lauf von einem anderen Branch bekommt ihn nie. `build.yml` und `github-release.yml` starten nicht bei einem Tag: Das Release ruft sie auf, oder starte sie von Hand (Actions → Run workflow, mit `version` für das Image), um ein Release abzuschließen.
- Nach dem ersten Release das `ghcr.io`-Paket öffentlich machen (Package settings → Change visibility), sonst kann Gladys es nicht laden.

## Fehlerbehebung

Siehe [docs/de.md](docs/de.md#fehlerbehebung). Melde Probleme mit den Versionen von Gladys und der Integration, der Firmware des Apex, dem Ergebnis von „Verbindung testen“ und den Logs der Integration.

## Mitwirken

Issues und Pull Requests sind willkommen. Führe `npm run format:check && npm run lint && npm test` aus, bevor du einen Pull Request öffnest, und lass jede externe ID und jeden gespeicherten Schlüssel unverändert (siehe [CLAUDE.md](CLAUDE.md)).

## Sicherheit

Siehe [SECURITY.md](SECURITY.md): Melde Schwachstellen vertraulich. Der Webserver des Apex nutzt einfaches HTTP: Sein Passwort geht im Klartext durch dein Netzwerk, wie bei seiner eigenen Webseite. Lass den Apex im lokalen Netzwerk und öffne seinen Port nie zum Internet. Befehle aus Gladys sind standardmäßig aus.

## Kommende Screenshots

Die Bilder oben sind Illustrationen, keine Screenshots. Echte Screenshots kommen nach `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (Adresse, Passwort, der Befehlsschalter und „Verbindung testen“), `discovery.png` (der gefundene Apex und seine Ausgänge), `device.png` (die Sonden des Apex), `scene.png` (ein Alarm zur Temperatur).

## Lizenz

[Apache License 2.0](LICENSE) — siehe auch [NOTICE](NOTICE). Neptune Systems und Apex sind Marken ihres Inhabers, hier nur genannt, um zu sagen, mit welchem Gerät die Integration funktioniert. Danke an die Dokumentation und das SDK von Gladys.
