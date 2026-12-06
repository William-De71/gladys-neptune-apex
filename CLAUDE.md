# CLAUDE.md

Project rules for coding assistants (Claude Code reads this file) and for human
contributors.

## What this is

A Gladys Assistant **external integration** for the **Neptune Systems Apex**
aquarium controller: a Node.js service (Node 22+, ESM, no build step) that
runs in its own sandboxed Docker container and talks to Gladys through
[`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js),
its only runtime dependency. It reads the Apex of the user's network over its
local web server (plain HTTP): `GET /cgi-bin/status.json` (Basic
authentication when the Apex asks), else `GET /rest/status`; commands through
the REST session of AOS 5 (`POST /rest/login`, cookie `connect.sid`,
`PUT /rest/status/outputs/<did>` and `/rest/status/feed/<n>`) or the status
form of an Apex Classic (`POST /cgi-bin/status.cgi`). Facts learned from the
open source clients itchannel/apex-ha, roblandry/apex-fusion-home-assistant
and denov/home-assistant-apex-neptune (no code copied); never tested against
a real Apex. Transport: local. No discovery: the user types the address.

## Commands

```bash
npm install
npm test                                  # node --test, the built-in runner
node --test test/app.test.js              # one file
DEBUG=gladys-integration-sdk npm test     # with the SDK debug logs
npm run coverage                          # tests with the coverage of node --test
npm run lint                              # ESLint
npm run format:check                      # Prettier, as the CI runs it
npm run format                            # Prettier, fix in place
npx github:GladysAssistant/integration-store . --skip-image-check   # store checks
scripts/build-cover.sh                    # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh              # docs/assets/widgets.<lang>.png
node .github/scripts/release.mjs next     # the version the next release would get
```

Without an Apex: the made-up Apex of the tests (`test/helpers/apex.js`)
answers like one on 127.0.0.1 (status.json, REST session, outputs, feed
cycles, an Apex Classic).

## Architecture

```
index.js                SDK wiring only (new GladysIntegration + createApp)
src/app.js              every handler, registered before connect(); the
                        reading clock (refresh_seconds), the configuration
                        read every hour (temperature scales), transitions →
                        scene events, commands behind "Allow commands" and
                        the no-echo window, widgets, Test the connection
src/apex-api.js         the HTTP client of one Apex: status.json (Basic auth
                        when asked), /rest/status, the REST session (cookie or
                        body, one new login on 401, 429 pause), outputs, feed
                        cycles, the Classic status form; one request at a time
src/apex.js             the model: both status shapes, inputs, outputs (AON,
                        AOF, ON, OFF, TBL, profiles), feed, power, temperature
                        scales
src/device.js           the Apex device (feed select + one feature per input)
                        and one device per output (power, mode); their states
src/events.js           scene trigger and action keys, power failure data
src/widgets.js          aquarium and outputs widgets
src/state.js            /data/state.json: last power failure announced, last Apex
src/config.js           configuration (address, login, control, interval,
                        temperature unit, language)
src/i18n.js             runtime texts, en / fr / de / es
gladys-assistant-integration.json   manifest
docs/{en,fr,de,es}.md   user documentation, re-hosted by the store
docs/illustrations/     generated widget images (render.sh, gen.mjs, render.js)
test/helpers/apex.js    a made-up Apex served over HTTP on 127.0.0.1
.github/scripts/release.mjs   version, changelog, bump (tested in test/)
```

## Rules

- **An aquarium is alive.** "Allow commands" is off by default; every command
  (feed select, output power and mode, scene actions, widget buttons) goes
  through `controlClient()`, which refuses without it. The features stay
  writable (read_only never resynchronizes on a created device).
- **No echo.** A change Gladys asked for (feed, an output) is not announced
  back for `OWN_COMMAND_MS` (2 min): a scene reacting to a feed and starting
  one would loop. The end of a cycle Gladys started is announced.
- **External ids are forever**, and so is every key users store: the devices
  `ext:<selector>:apex:<serial lower-case, [^a-z0-9._-] → ->` and
  `ext:<selector>:output:<apex id>.<did>`, the feature keys (`feed`,
  `input-<did>`; `power`, `mode`), the select values (`off`, `A`–`D`; `auto`,
  `on`, `off`), feature `category` / `type` / `unit` / `min` / `max` /
  `step`, the keys of `config_schema`, `actions`, the widgets and their
  settings (`feed_cycle`, `filter`), the widget buttons (`feed`,
  `cancel_feed`), the scene triggers (fields, options, variables) and scene
  actions (fields). `test/structure.test.js` compares them to
  `test/fixtures/discovery.baseline.json`: never update the baseline to make a
  test pass without a documented migration.
- **Category / type pairs**: Gladys accepts no unit on a counter sensor: the
  reef chemistry (`alk`, `ca`, `mg`, `no3`, `po4`) and `cond` are counter
  sensors whose name gives the unit; switches are opening sensors (1 closed).
- **`should_poll` stays false**: the integration reads the Apex with its own
  clock (`refresh_seconds`, 15 to 300 s); `publishChangedStates` drops the
  unchanged values; only the states of created devices are sent.
- **Power failures** are announced once: /data keeps the last one; the first
  reading only remembers it.
- **Gladys does not pass DEBUG / LOG_LEVEL to the container**: never tell a
  store user to set them; "Test the connection" is the diagnostic button.
- **The container rootfs is read-only.** Write only under `/data`.
- **Four languages.** Every user-facing text (manifest, runtime messages in
  `src/i18n.js`, `docs/*.md`, README) exists in English, French, German and
  Spanish. `test/i18n.test.js` checks it.
- **Widget budget**: 8 components, 6 tiles, 1 status, 1 button.
- **Widget images.** After any change to the content of a widget, run
  `docs/illustrations/render.sh` again and look at the four PNG files.
- **No copied code.** The protocol facts come from the behavior of the Apex
  web interface, as the open source clients describe it.
- **Versions belong to the Release workflow**: never edit `version` in
  `package.json`, the lockfile or the manifest, nor the `docker_image` tag.
  The version stays below 1.0.0 until the maintainer runs the Release workflow
  with `release-as: 1.0.0`.
- **Changelog.** Never edit CHANGELOG.md by hand, it is generated at the
  release. Write the PR title as the line the user will read.
- **Commits and PR titles** follow Conventional Commits, in English: `feat` ->
  minor, `fix` / `perf` -> patch, `!` or `BREAKING CHANGE:` -> major (minor
  below 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build`
  release nothing.
- **Manifest.** Texts are objects `{ "en", "fr", "de", "es" }`; the catalog
  `description` holds 10 to 100 characters per language; the file stays under
  100 KB. `>=5.3.0`; no `countries`; no permission (plain HTTP to the
  address typed). Transport: `["local"]`.
- **CI smoke test.** `ci.yml` counts the features of an Apex with 3 inputs
  (4) and of an output (2), and their states (6), in the Docker image: update
  it with the features.
- **Forum drafts** (`.github/forum-*.md`) are never committed.
- **Style.** Prettier formats, ESLint catches mistakes. Comments explain why,
  in English. Tests never touch the network (the made-up Apex stays on
  127.0.0.1).
