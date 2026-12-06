// -----------------------------------------------------------------------------
// The model of an Apex, from its status (status.json `istat`, or /rest/status)
// and, when a password is given, its configuration (/rest/config).
//
// The two status shapes carry the same lists:
//   - status.json: `{ istat: { hostname, software, hardware, serial, type,
//     timezone, date, feed, power, inputs, outputs } }`;
//   - /rest/status: `{ system: { hostname, software, hardware, serial, type,
//     … }, feed, power, inputs, outputs, modules, nstat }`.
// An input is `{ did, type, name, value }` (a probe, a sensor of a module, a
// switch: 0 open, 200 or 1 closed); an output is `{ did, name, type, gid,
// ID, status: [state, intensity, 'OK', …] }` whose state is AON / AOF (auto,
// on / off), ON / OFF (forced by hand), TBL (auto, following a table) or the
// name of a profile (variable outputs, e.g. PF1). `feed` is
// `{ name: 0-4, active }`: name 1-4 is the feed cycle A-D running, `active`
// the seconds left when the Apex gives them. `power` is
// `{ failed, restored }`, two Unix times.
//
// Temperatures follow the scale of the Apex: its configuration says it per
// probe (iconf `extra.range` "Faren"), else the reading decides (above 45 is
// Fahrenheit: no aquarium is at 45 °C, none at 45 °F either).
// -----------------------------------------------------------------------------

const FEED_CYCLES = { 1: 'A', 2: 'B', 3: 'C', 4: 'D' };
const FAHRENHEIT_ABOVE = 45;

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const number = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(String(value).trim());
  return Number.isFinite(parsed) ? parsed : null;
};
const text = (value, max = 80) =>
  String(value ?? '')
    .trim()
    .slice(0, max);

/**
 * @description The id of an Apex, from its serial (else its hostname), usable
 *   in an external id.
 * @param {object} system - hostname, serial.
 * @returns {string} The id, lower case, [a-z0-9._-].
 * @example
 * apexId({ serial: 'AC5:12345' }); // -> 'ac5-12345'
 */
function apexId(system) {
  const raw = text(system.serial) || text(system.hostname) || 'apex';
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

/**
 * @description A did as a key of an external id.
 * @param {string} did - The did of the Apex (base_Temp, 2_1…).
 * @returns {string} [A-Za-z0-9._-].
 */
const didKey = (did) => text(did, 60).replace(/[^A-Za-z0-9._-]+/g, '-');

/**
 * @description The normalized status.
 * @param {object} raw - The body of status.json or /rest/status.
 * @returns {object} `{ system, inputs, outputs, feed, power }`.
 */
function parseStatus(raw) {
  if (!isObject(raw)) throw new Error('The status of the Apex is not an object');
  const root = isObject(raw.istat) ? raw.istat : raw;
  const system = isObject(root.system) ? { ...root, ...root.system } : root;
  if (!Array.isArray(root.inputs) && !Array.isArray(root.outputs)) {
    throw new Error('The status of the Apex has neither inputs nor outputs');
  }
  const inputs = (Array.isArray(root.inputs) ? root.inputs : [])
    .filter((input) => isObject(input) && text(input.did))
    .map((input) => ({
      did: text(input.did, 60),
      key: didKey(input.did),
      type: text(input.type, 30),
      name: text(input.name, 40) || text(input.did, 40),
      value: number(input.value),
    }));
  const outputs = (Array.isArray(root.outputs) ? root.outputs : [])
    .filter((output) => isObject(output) && text(output.did))
    .map((output) => {
      const status = Array.isArray(output.status) ? output.status : [];
      return {
        did: text(output.did, 60),
        key: didKey(output.did),
        type: text(output.type, 30),
        name: text(output.name, 40) || text(output.did, 40),
        id: number(output.ID ?? output.id),
        state: text(status[0], 20).toUpperCase(),
        intensity: number(status[1]),
        health: text(status[2], 20),
      };
    });
  const feedRaw = isObject(root.feed) ? root.feed : {};
  const cycle = number(feedRaw.name);
  const running = FEED_CYCLES[cycle] ? cycle : 0;
  const active = number(feedRaw.active);
  const power = isObject(root.power) ? root.power : {};
  return {
    system: {
      id: apexId(system),
      hostname: text(system.hostname, 40),
      serial: text(system.serial, 40),
      type: text(system.type, 20),
      software: text(system.software, 30),
      hardware: text(system.hardware, 30),
      date: number(system.date),
    },
    inputs,
    outputs,
    feed: {
      cycle: running,
      letter: FEED_CYCLES[running] ?? null,
      // Seconds left: only when the Apex gives a count (1 is a flag).
      remaining: running && active !== null && active > 1 ? Math.round(active) : null,
    },
    power: { failed: number(power.failed), restored: number(power.restored) },
  };
}

/**
 * @description The temperature scale of each probe, from /rest/config.
 * @param {object|null} config - /rest/config.
 * @returns {Map<string, string>} did -> 'fahrenheit' | 'celsius'.
 */
function temperatureScales(config) {
  const scales = new Map();
  const list = Array.isArray(config?.iconf) ? config.iconf : [];
  for (const input of list) {
    if (!isObject(input) || !input.did) continue;
    if (String(input.type ?? '').toLowerCase() !== 'temp') continue;
    const range = String(input.extra?.range ?? '').toLowerCase();
    if (!range) continue;
    scales.set(String(input.did), range.startsWith('f') ? 'fahrenheit' : 'celsius');
  }
  return scales;
}

/**
 * @description The scale of a temperature input.
 * @param {object} input - The input.
 * @param {object} options - Options.
 * @param {string} options.forced - auto, celsius or fahrenheit (configuration).
 * @param {Map<string, string>} options.scales - From the configuration.
 * @returns {string} celsius or fahrenheit.
 */
function scaleOf(input, { forced = 'auto', scales = new Map() } = {}) {
  if (forced === 'celsius' || forced === 'fahrenheit') return forced;
  if (scales.has(input.did)) return scales.get(input.did);
  return input.value !== null && input.value > FAHRENHEIT_ABOVE ? 'fahrenheit' : 'celsius';
}

/**
 * @description The meaning of an output state.
 * @param {string} state - AON, AOF, ON, OFF, TBL, PF1…
 * @returns {{on: boolean|null, mode: string|null}} Energized, and auto / on /
 *   off (null when the Apex said nothing).
 */
function outputMeaning(state) {
  const token = String(state ?? '').toUpperCase();
  if (!token) return { on: null, mode: null };
  if (token === 'ON') return { on: true, mode: 'on' };
  if (token === 'OFF') return { on: false, mode: 'off' };
  if (token === 'AOF') return { on: false, mode: 'auto' };
  // AON, TBL (a table) and the profiles of a variable output (PF1…): the
  // program runs it.
  return { on: true, mode: 'auto' };
}

/**
 * @description Whether a digital input is closed (0 open, 200 or 1 closed).
 * @param {number|null} value - The reading.
 * @returns {boolean|null} Closed.
 */
const isClosed = (value) => (value === null ? null : value > 0);

/**
 * @description The outputs that are alarms (the alert outputs of the Apex:
 *   SndAlm, SndWrn, EmailAlm…).
 * @param {object} output - The output.
 * @returns {boolean} Is an alarm.
 */
const isAlarmOutput = (output) => output.type.toLowerCase() === 'alert';

export {
  FEED_CYCLES,
  FAHRENHEIT_ABOVE,
  apexId,
  didKey,
  parseStatus,
  temperatureScales,
  scaleOf,
  outputMeaning,
  isClosed,
  isAlarmOutput,
};
