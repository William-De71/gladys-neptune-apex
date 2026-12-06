// -----------------------------------------------------------------------------
// The Gladys devices of an Apex, and their states.
//
//   - the controller (`apex:<id>`): one feature per input of the status
//     (probes, sensors of the modules, switches), and the feed cycle (a select:
//     off, A, B, C, D; choosing a letter starts that cycle, "off" cancels it);
//   - one device per output (`output:<id>.<did>`): `power` (energized or not;
//     switching it forces the output ON or OFF by hand) and `mode` (a select:
//     auto, on, off; auto hands it back to its program).
//
// The commands need "Allow commands" in the configuration: the features stay
// writable either way (read_only never resynchronizes on a created device),
// onSetValue refuses them when it is off.
//
// The feature keys, categories, types, units and bounds are forever
// (test/structure.test.js). Gladys accepts no unit on a counter sensor: the
// reef chemistry readings (alkalinity, calcium…) are counter sensors whose
// name gives the unit.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as CATEGORIES,
  DEVICE_FEATURE_TYPES as TYPES,
  DEVICE_FEATURE_UNITS as UNITS,
} from '@gladysassistant/integration-sdk';
import { FEED_CYCLES, scaleOf, outputMeaning, isClosed } from './apex.js';
import { t } from './i18n.js';

const DEVICE_TYPES = { APEX: 'apex', OUTPUT: 'output' };
const FEATURE_KEYS = { FEED: 'feed', POWER: 'power', MODE: 'mode', INPUT_PREFIX: 'input-' };
const FEED_OPTIONS = ['off', ...Object.values(FEED_CYCLES)];
const MODE_OPTIONS = ['auto', 'on', 'off'];
const readOnly = { read_only: true, has_feedback: false };
const writable = { read_only: false, has_feedback: true };

const sensor = (category, type, unit, min, max, suffix = '') => ({
  category,
  type,
  ...(unit ? { unit } : {}),
  min,
  max,
  suffix,
  ...readOnly,
});

// Input type of the Apex (lower case) -> feature.
const INPUT_TYPES = {
  ph: sensor(CATEGORIES.PH_SENSOR, TYPES.PH_SENSOR.DECIMAL, UNITS.PH, 0, 14),
  orp: sensor(CATEGORIES.ORP_SENSOR, TYPES.ORP_SENSOR.DECIMAL, UNITS.MILLI_VOLT, -1000, 2000),
  cond: sensor(CATEGORIES.COUNTER_SENSOR, TYPES.SENSOR.DECIMAL, null, 0, 100000),
  amps: sensor(CATEGORIES.ENERGY_SENSOR, TYPES.ENERGY_SENSOR.CURRENT, UNITS.AMPERE, 0, 100),
  pwr: sensor(CATEGORIES.ENERGY_SENSOR, TYPES.ENERGY_SENSOR.POWER, UNITS.WATT, 0, 20000),
  volts: sensor(CATEGORIES.ENERGY_SENSOR, TYPES.ENERGY_SENSOR.VOLTAGE, UNITS.VOLT, 0, 400),
  alk: sensor(CATEGORIES.COUNTER_SENSOR, TYPES.SENSOR.DECIMAL, null, 0, 50, ' (dKH)'),
  ca: sensor(CATEGORIES.COUNTER_SENSOR, TYPES.SENSOR.DECIMAL, null, 0, 5000, ' (ppm)'),
  mg: sensor(CATEGORIES.COUNTER_SENSOR, TYPES.SENSOR.DECIMAL, null, 0, 5000, ' (ppm)'),
  no3: sensor(CATEGORIES.COUNTER_SENSOR, TYPES.SENSOR.DECIMAL, null, 0, 1000, ' (ppm)'),
  po4: sensor(CATEGORIES.COUNTER_SENSOR, TYPES.SENSOR.DECIMAL, null, 0, 1000, ' (ppm)'),
  digital: sensor(CATEGORIES.OPENING_SENSOR, TYPES.SENSOR.BINARY, null, 0, 1),
};
const OTHER_INPUT = sensor(
  CATEGORIES.COUNTER_SENSOR,
  TYPES.SENSOR.DECIMAL,
  null,
  -1000000,
  1000000,
);

/**
 * @description The feature of an input.
 * @param {object} input - The input (apex.js).
 * @param {object} [units] - `{ forced, scales }` for the temperatures.
 * @returns {object} category, type, unit, min, max, suffix, read_only…
 */
function inputFeature(input, units = {}) {
  const type = input.type.toLowerCase();
  if (type === 'temp') {
    const fahrenheit = scaleOf(input, units) === 'fahrenheit';
    return sensor(
      CATEGORIES.TEMPERATURE_SENSOR,
      TYPES.SENSOR.DECIMAL,
      fahrenheit ? UNITS.FAHRENHEIT : UNITS.CELSIUS,
      fahrenheit ? 0 : -20,
      fahrenheit ? 250 : 120,
    );
  }
  return INPUT_TYPES[type] ?? OTHER_INPUT;
}

/**
 * @description The external ids.
 * @param {object} gladys - The SDK client (externalIds).
 * @returns {{apex: Function, output: Function}} `apex(id)`, `output(id, key)`.
 */
const idsOf = (gladys) => ({
  apex: (id) => gladys.externalIds(DEVICE_TYPES.APEX, id),
  output: (id, key) => gladys.externalIds(DEVICE_TYPES.OUTPUT, `${id}.${key}`),
});

/**
 * @description The name of an Apex as Gladys shows it.
 * @param {object} system - The system of the status.
 * @returns {string} The name.
 */
function apexName(system) {
  const host = String(system?.hostname ?? '').trim();
  return host && host.toLowerCase() !== 'apex' ? `Apex ${host}`.slice(0, 60) : 'Neptune Apex';
}

/**
 * @description The options of a select, in a language.
 * @param {string[]} values - The values.
 * @param {string} prefix - The text key prefix.
 * @param {string} language - The language.
 * @returns {Array<object>} supported_options.
 */
const optionsOf = (values, prefix, language) =>
  values.map((value, order) => ({
    value,
    label: t(`${prefix}${value}`, language),
    sort_order: order,
  }));

/**
 * @description The controller device.
 * @param {object} gladys - The SDK client.
 * @param {object} model - `{ status, units, address }` (app.js).
 * @param {string} [language] - The language of the names.
 * @returns {object} The device.
 */
function buildApexDevice(gladys, model, language = 'en') {
  const { system, inputs } = model.status;
  const ids = idsOf(gladys).apex(system.id);
  const name = apexName(system);
  const features = [
    {
      category: CATEGORIES.TEXT,
      type: TYPES.TEXT.SELECT,
      min: 0,
      max: 0,
      ...writable,
      keep_history: false,
      supported_options: optionsOf(FEED_OPTIONS, 'feed_', language),
      name: `${name} – ${t('feature_feed', language)}`.slice(0, 100),
      external_id: ids.feature(FEATURE_KEYS.FEED),
    },
  ];
  for (const input of inputs) {
    const { suffix, ...fields } = inputFeature(input, model.units);
    features.push({
      ...fields,
      name: `${name} – ${input.name}${suffix}`.slice(0, 100),
      external_id: ids.feature(`${FEATURE_KEYS.INPUT_PREFIX}${input.key}`),
    });
  }
  return {
    name,
    external_id: ids.device,
    model: `Neptune Apex${system.type ? ` ${system.type}` : ''}`.slice(0, 60),
    should_poll: false,
    params: [
      { name: 'APEX_ADDRESS', value: model.address },
      { name: 'APEX_SERIAL', value: system.serial || '' },
    ],
    features,
  };
}

/**
 * @description The device of an output.
 * @param {object} gladys - The SDK client.
 * @param {object} model - The Apex (app.js).
 * @param {object} output - The output (apex.js).
 * @param {string} [language] - The language of the names.
 * @returns {object} The device.
 */
function buildOutputDevice(gladys, model, output, language = 'en') {
  const ids = idsOf(gladys).output(model.status.system.id, output.key);
  return {
    name: output.name.slice(0, 60),
    external_id: ids.device,
    model: `Apex ${t('outputModel', language)}${output.type ? ` (${output.type})` : ''}`.slice(
      0,
      60,
    ),
    should_poll: false,
    params: [
      { name: 'APEX_ADDRESS', value: model.address },
      { name: 'APEX_OUTPUT_DID', value: output.did },
      { name: 'APEX_OUTPUT_NAME', value: output.name },
    ],
    features: [
      {
        category: CATEGORIES.SWITCH,
        type: TYPES.SWITCH.BINARY,
        min: 0,
        max: 1,
        ...writable,
        name: `${output.name} – ${t('feature_power', language)}`.slice(0, 100),
        external_id: ids.feature(FEATURE_KEYS.POWER),
      },
      {
        category: CATEGORIES.TEXT,
        type: TYPES.TEXT.SELECT,
        min: 0,
        max: 0,
        ...writable,
        keep_history: false,
        supported_options: optionsOf(MODE_OPTIONS, 'mode_', language),
        name: `${output.name} – ${t('feature_mode', language)}`.slice(0, 100),
        external_id: ids.feature(FEATURE_KEYS.MODE),
      },
    ],
  };
}

/**
 * @description Every device of an Apex.
 * @param {object} gladys - The SDK client.
 * @param {object} model - The Apex.
 * @param {string} [language] - The language.
 * @returns {object[]} The devices.
 */
function buildDevices(gladys, model, language = 'en') {
  return [
    buildApexDevice(gladys, model, language),
    ...model.status.outputs.map((output) => buildOutputDevice(gladys, model, output, language)),
  ];
}

/**
 * @description The rounding of an input reading.
 * @param {number} value - The reading.
 * @param {string} type - The input type (lower case).
 * @returns {number} Rounded.
 */
function roundReading(value, type) {
  const digits = type === 'ph' ? 2 : type === 'orp' || type === 'pwr' ? 0 : 2;
  return Math.round(value * 10 ** digits) / 10 ** digits;
}

/**
 * @description The states of every device of an Apex (null values left out).
 * @param {object} gladys - The SDK client.
 * @param {object} model - The Apex.
 * @returns {Array<object>} The states.
 */
function buildStates(gladys, model) {
  const { system, inputs, outputs, feed } = model.status;
  const ids = idsOf(gladys);
  const apex = ids.apex(system.id);
  const states = [
    { device_feature_external_id: apex.feature(FEATURE_KEYS.FEED), text: feed.letter ?? 'off' },
  ];
  for (const input of inputs) {
    if (input.value === null) continue;
    const type = input.type.toLowerCase();
    const id = apex.feature(`${FEATURE_KEYS.INPUT_PREFIX}${input.key}`);
    const value =
      type === 'digital' ? (isClosed(input.value) ? 1 : 0) : roundReading(input.value, type);
    states.push({ device_feature_external_id: id, state: value });
  }
  for (const output of outputs) {
    const meaning = outputMeaning(output.state);
    if (meaning.mode === null) continue;
    const out = ids.output(system.id, output.key);
    states.push({
      device_feature_external_id: out.feature(FEATURE_KEYS.POWER),
      state: meaning.on ? 1 : 0,
    });
    states.push({ device_feature_external_id: out.feature(FEATURE_KEYS.MODE), text: meaning.mode });
  }
  return states;
}

export {
  DEVICE_TYPES,
  FEATURE_KEYS,
  FEED_OPTIONS,
  MODE_OPTIONS,
  INPUT_TYPES,
  inputFeature,
  idsOf,
  apexName,
  buildApexDevice,
  buildOutputDevice,
  buildDevices,
  buildStates,
};
