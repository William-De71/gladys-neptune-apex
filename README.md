# Gladys Neptune Apex

**English** · [Français](README.fr.md) · [Deutsch](README.de.md) · [Español](README.es.md)

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/William-De71/gladys-neptune-apex?sort=semver)](https://github.com/William-De71/gladys-neptune-apex/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-neptune-apex/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-neptune-apex/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Neptune Apex for Gladys Assistant](cover.jpg)

[Gladys Assistant](https://gladysassistant.com) external integration for the **Neptune Systems Apex** aquarium controller: its probes, the reef chemistry of a Trident, its outputs and its feed cycles in Gladys, on your local network, with scenes that warn you of an alarm or a power failure and widgets for the tank.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Not affiliated with Neptune Systems. Written after the behavior of the Apex web interface, as documented by the open source clients [itchannel/apex-ha](https://github.com/itchannel/apex-ha), [roblandry/apex-fusion-home-assistant](https://github.com/roblandry/apex-fusion-home-assistant) and [denov/home-assistant-apex-neptune](https://github.com/denov/home-assistant-apex-neptune) (no code copied), and tested against a made-up Apex served over HTTP; not yet against a real Apex.

## Features

- **Local, no cloud**: Gladys reads `/cgi-bin/status.json` on the Apex, like its web page; Apex Fusion is not used.
- **The Apex as a Gladys device**: every probe and sensor it reports (temperature, pH, salinity, ORP, Trident, EB832 power, switches) and the feed cycle (start A to D, cancel).
- **One device per output**: energized or not, and its mode (Auto, Forced on, Forced off).
- **Commands are off by default**: an aquarium is alive; outputs and feed cycles need a switch and the password.
- **4 scene triggers**, **3 scene actions** and **2 dashboard widgets** (below), a **Test the connection** button.
- Four languages everywhere: English, French, German, Spanish.

## How it works

![Architecture: the integration container reads the Apex over HTTP on the local network and drives it over its REST API (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "REST /api/integration/v1/* + WebSocket" --> I[gladys-neptune-apex container]
  I -- "devices, changed states, scene events, widgets" --> G
  I -- "GET /cgi-bin/status.json (every 30 s)" --> A[Neptune Apex]
  I -- "POST /rest/login, GET /rest/config, PUT /rest/status/outputs|feed" --> A
  S[(/data/state.json)] -- "last power failure announced" --> I
```

From a reading to a command:

```mermaid
sequenceDiagram
  participant U as User
  participant G as Gladys
  participant I as Integration
  participant A as Apex
  I->>A: GET /cgi-bin/status.json
  A-->>I: inputs, outputs, feed, power
  I->>G: discovered devices (Apex + outputs)
  U->>G: Discover, add the Apex and its outputs
  I->>G: changed states every 30 s
  A-->>I: SndAlm_I6 AOF → AON
  I->>G: event alarm_changed (on)
  G->>I: scene action start_feed B
  I->>A: POST /rest/login, PUT /rest/status/feed/2
  I->>A: GET /cgi-bin/status.json
  I->>G: Feed cycle = B
```

### Transport

Local only: plain HTTP to the Apex on your network (`status.json`, then the REST API for the commands, or the status form of an Apex Classic). No data leaves your network.

## Devices and features

| Device | Feature                     | Category / type                           | Unit        |
| ------ | --------------------------- | ----------------------------------------- | ----------- |
| Apex   | Feed cycle                  | `text` / `select`                         | —           |
| Apex   | Temp                        | `temperature-sensor` / decimal            | °C or °F    |
| Apex   | pH                          | `ph-sensor` / decimal                     | pH          |
| Apex   | ORP                         | `orp-sensor` / decimal                    | mV          |
| Apex   | Cond, Alk, Ca, Mg, NO3, PO4 | `counter-sensor` / decimal                | — (in name) |
| Apex   | Amps, pwr, volts (EB832)    | `energy-sensor` / current, power, voltage | A, W, V     |
| Apex   | Switches                    | `opening-sensor` / binary                 | —           |
| Output | Power                       | `switch` / binary                         | —           |
| Output | Mode                        | `text` / `select`                         | —           |

Gladys accepts no unit on a counter sensor: the unit of the reef chemistry (dKH, ppm) is in the name.

## Scene triggers, actions and widgets

![Generated illustration of the two widgets: the aquarium with its probe tiles, feeding, alarms and feed button, and the outputs of the Apex — not a screenshot](docs/assets/widgets.en.png)

| Kind    | Key                  | Use                                                  |
| ------- | -------------------- | ---------------------------------------------------- |
| Trigger | `feed_changed`       | A feed cycle starts or ends (A to D)                 |
| Trigger | `alarm_changed`      | An alert output (SndAlm, SndWrn…) turns on or off    |
| Trigger | `power_restored`     | A power failure is over: start, end, minutes         |
| Trigger | `connection_changed` | Silent for 90 s (lost) or back                       |
| Action  | `start_feed`         | Start Feed A to D (commands allowed)                 |
| Action  | `cancel_feed`        | End the running feed cycle                           |
| Action  | `set_output_mode`    | Auto, Forced on, Forced off                          |
| Widget  | `aquarium`           | Probe tiles, feeding, alarms, Feed or Cancel feeding |
| Widget  | `outputs`            | Outputs on or off, auto or forced (filter)           |

Examples: when the tank goes above 27 °C → send a message; when the Apex raises an alarm → flash a light and say `{{triggerEvent.data.output}}`; when you leave for the day → start Feed B.

## Requirements

- Gladys Assistant **5.3.0** or later (older instances cannot install it).
- A Neptune Apex on the same network as Gladys, with a fixed IP address.

## Installation

- **From the store**: Integrations → Neptune Apex → Install.
- **From the repository URL**: Integrations → external integration → `https://github.com/William-De71/gladys-neptune-apex`.
- **Developer mode**: run `npm start` with the variables given by Gladys (see Development).

## Configuration

| Field or button       | Default   | Meaning                                                   |
| --------------------- | --------- | --------------------------------------------------------- |
| Apex address          | —         | `192.168.1.30` (add `:port` if changed)                   |
| User name             | admin     | Login of the Apex web page                                |
| Password              | —         | Needed for commands and the temperature unit              |
| Allow commands        | no        | Outputs and feed cycles from Gladys                       |
| Reading interval      | 30 s      | 15 to 300 seconds                                         |
| Temperature unit      | automatic | Follows the Apex, or forced                               |
| Language of the texts | automatic | Feature names and their options                           |
| Test the connection   | —         | Reads the Apex, tries the login, shows the commands state |

## Usage

1. Type the address of the Apex (and its password for commands), then press **Test the connection**.
2. **Discover**, then add the Apex and the outputs you care about.
3. Add the **Aquarium** and **Apex outputs** widgets to a dashboard.
4. Write your scenes: an alert above a temperature, the alarms of the Apex, a power failure, a feed cycle.

## Development

```bash
npm install
npm test                       # node --test, a made-up Apex on 127.0.0.1 only
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
```

Locally, the SDK reads `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` and `GLADYS_INTEGRATION_SELECTOR` (given by Gladys in developer mode), and the integration reads `TZ` (first guess of the language). `DEBUG=gladys-integration-sdk` shows the SDK logs.

The tests cover the HTTP client against a made-up Apex served on 127.0.0.1 (status.json with and without Basic authentication, the REST session by cookie or body, an expired session, a 429, an Apex Classic, errors), the model (both status shapes, outputs, temperature scales), the devices (fields Discovery requires, category / type pairs, units, states), the widgets (`validateWidgetContent`), the manifest, the four languages, the release script, and the whole integration against the fake Gladys of the SDK (states, triggers, commands and their switch, no echo, a lost Apex, a restart). `test/structure.test.js` freezes every key users store.

## Release process

![Release pipeline (illustration)](docs/assets/release-pipeline.svg)

Every merge on `main` runs the CI, then computes the version from the [Conventional Commits](https://www.conventionalcommits.org/) since the last tag: `feat` → minor, `fix` / `perf` → patch, `!` or `BREAKING CHANGE` → major (a minor below 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` alone publish nothing. The changelog section is generated, the tag pushed, the multi-architecture image built, then `main` receives the release commit, the GitHub Release is created and a last job checks the public image, the store validator and the topic.

- The pull request title becomes the squash commit, then the changelog line: write it in English, for the user (`pr-title.yml` checks it). Never edit `CHANGELOG.md` by hand.
- 1.0.0 is a decision: Actions → Release → Run workflow with `release-as: 1.0.0`. `dry-run` shows the version and the notes without publishing.
- **Protected branch**: rulesets require a pull request on `main` and lock the `v*` tags; only the maintainer and deploy keys get through. The release pushes with the deploy key of the `release` environment (secret `RELEASE_DEPLOY_KEY`, `main` only): a run from another branch never gets it. `build.yml` and `github-release.yml` do not start on a tag: the release calls them, or run them by hand (Actions → Run workflow, with `version` for the image) to finish a release.
- After the first release, make the `ghcr.io` package public (Package settings → Change visibility), or Gladys cannot pull it.

## Troubleshooting

See [docs/en.md](docs/en.md#troubleshooting). Report issues with the versions of Gladys and of the integration, the firmware of the Apex, the result of "Test the connection" and the logs of the integration.

## Contributing

Issues and pull requests are welcome. Run `npm run format:check && npm run lint && npm test` before opening a pull request, and keep every external id and stored key unchanged (see [CLAUDE.md](CLAUDE.md)).

## Security

See [SECURITY.md](SECURITY.md): report vulnerabilities privately. The Apex web server is plain HTTP: its password crosses your network in clear text, as with its own web page. Keep the Apex on your local network and never open its port to the Internet. Commands from Gladys are off by default.

## Screenshots to come

The images above are illustrations, not screenshots. Real screenshots will go in `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (address, password, the commands switch and "Test the connection"), `discovery.png` (the Apex and its outputs found), `device.png` (the probes of the Apex), `scene.png` (an alert on the temperature).

## License

[Apache License 2.0](LICENSE) — see also [NOTICE](NOTICE). Neptune Systems and Apex are trademarks of their owner, named here only to say which controller the integration works with. Thanks to the Gladys documentation and SDK.
