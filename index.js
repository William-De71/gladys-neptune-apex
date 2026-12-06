// -----------------------------------------------------------------------------
// Entry point of the Neptune Apex external integration.
//
// Brings a Neptune Systems Apex aquarium controller into Gladys, on the local
// network:
//   - devices: the controller (probes: temperature, pH, salinity, ORP, the
//     reef chemistry of a Trident, power of the outlets, switches; the feed
//     cycle) and one device per output (energized, auto / on / off);
//   - scene triggers: a feed cycle starts or ends, the Apex raises an alarm,
//     the power came back after a failure, the Apex lost or back;
//   - scene actions: start or cancel a feed cycle, set the mode of an output;
//   - dashboard widgets: the aquarium (probes, feeding, alarms) and the
//     outputs.
//
// This file only wires the SDK client: the handlers are in src/app.js.
//
// Environment variables provided by the Gladys supervisor:
//   GLADYS_HOST_API_URL / GLADYS_INTEGRATION_TOKEN / GLADYS_INTEGRATION_SELECTOR
// The SDK reads them automatically: `new GladysIntegration()` is enough.
// -----------------------------------------------------------------------------

import { readFileSync } from 'node:fs';
import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { createApp } from './src/app.js';

const { version, homepage } = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
);

const gladys = new GladysIntegration();
createApp(gladys, { userAgent: `gladys-neptune-apex/${version} (+${homepage})` });

// --- Startup -----------------------------------------------------------------------
logger.info(`Starting the Neptune Apex integration ${version}...`);
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
