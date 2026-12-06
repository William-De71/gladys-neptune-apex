# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions
follow [Semantic Versioning](https://semver.org/). This file is generated at
each release from the Conventional Commits: do not edit it by hand.

## [0.1.0] - 2026-12-06

### Added

- Neptune Apex aquarium controllers on your local network: read every 30 s over `/cgi-bin/status.json` (Basic authentication when the Apex asks for it), with no cloud; a "Test the connection" button.
- The Apex as a Gladys device: every probe and sensor it reports (temperature in its own unit, pH, ORP, salinity, Trident alkalinity, calcium, magnesium, nitrate and phosphate, EB832 current and power, switches) and the feed cycle, to start Feed A to D or cancel it.
- One device per output: energized or not, and its mode (Auto, Forced on, Forced off), over the REST API of the Apex or the status form of an Apex Classic.
- Commands are off by default: "Allow commands" in the configuration, with the password of the Apex.
- Scene triggers: feed cycle started or ended, alarm of the Apex raised or cleared, power back after a failure (start, end, minutes), connection lost or back.
- Scene actions: start a feed cycle, cancel it, set the mode of an output.
- Dashboard widgets: the aquarium (probe tiles, feeding, alarms, a feed button) and the outputs of the Apex (all, forced by hand, or on).
- English, French, German and Spanish everywhere: settings, devices, widgets, scenes and documentation.

[0.1.0]: https://github.com/William-De71/gladys-neptune-apex/releases/tag/v0.1.0
