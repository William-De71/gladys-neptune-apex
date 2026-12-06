// The devices Gladys receives: the rules of the core the fake Gladys does not
// check (min / max / read_only / has_feedback everywhere, known category /
// type / unit, poll), the reading of a status, and the states.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';
import { buildDevices, buildStates, apexName } from '../src/device.js';
import { parseStatus, temperatureScales, scaleOf, outputMeaning, apexId } from '../src/apex.js';
import { makeStatus, makeConfig } from './helpers/apex.js';

const gladys = {
  externalIds: (type, id) => ({
    device: `ext:t:${type}:${id}`,
    feature: (key) => `ext:t:${type}:${id}:${key}`,
  }),
};
const model = (status = makeStatus(), units = {}) => ({
  status: parseStatus({ istat: status }),
  units,
  address: '192.168.1.30',
  readAt: 0,
});

test('the two shapes of the status give the same model', () => {
  const status = makeStatus();
  const fromJson = parseStatus({ istat: status });
  const { hostname, software, hardware, serial, type, date, feed, power, inputs, outputs } = status;
  const fromRest = parseStatus({
    system: { hostname, software, hardware, serial, type, date },
    feed,
    power,
    inputs,
    outputs,
  });
  assert.deepEqual(fromRest, fromJson);
  assert.equal(fromJson.system.id, 'ac5-4f21a');
  assert.equal(apexId({ hostname: 'Reef Tank' }), 'reef-tank');
  assert.equal(fromJson.feed.letter, null);
  assert.deepEqual(parseStatus({ istat: { ...status, feed: { name: 2, active: 240 } } }).feed, {
    cycle: 2,
    letter: 'B',
    remaining: 240,
  });
  assert.throws(() => parseStatus({ hello: 1 }), /neither inputs nor outputs/);
  assert.throws(() => parseStatus(null), /not an object/);
});

test('output states: auto, forced, tables and profiles', () => {
  assert.deepEqual(['AON', 'AOF', 'ON', 'OFF', 'TBL', 'PF1', ''].map(outputMeaning), [
    { on: true, mode: 'auto' },
    { on: false, mode: 'auto' },
    { on: true, mode: 'on' },
    { on: false, mode: 'off' },
    { on: true, mode: 'auto' },
    { on: true, mode: 'auto' },
    { on: null, mode: null },
  ]);
});

test('temperature scale: forced, from the configuration, else from the value', () => {
  const input = { did: 'base_Temp', value: 78.2 };
  assert.equal(scaleOf(input), 'fahrenheit');
  assert.equal(scaleOf({ ...input, value: 25.4 }), 'celsius');
  assert.equal(scaleOf(input, { forced: 'celsius' }), 'celsius');
  assert.equal(scaleOf(input, { scales: temperatureScales(makeConfig('Celsius')) }), 'celsius');
  assert.equal(
    scaleOf({ ...input, value: 25 }, { scales: temperatureScales(makeConfig('Faren')) }),
    'fahrenheit',
  );
  assert.equal(temperatureScales(null).size, 0);
});

test('every feature: known category, type and unit, bounds and flags', () => {
  const devices = buildDevices(gladys, model(), 'fr');
  assert.equal(devices.length, 1 + makeStatus().outputs.length);
  const categories = Object.values(DEVICE_FEATURE_CATEGORIES);
  const types = Object.values(DEVICE_FEATURE_TYPES).flatMap((group) => Object.values(group));
  const units = Object.values(DEVICE_FEATURE_UNITS);
  for (const device of devices) {
    assert.equal(device.should_poll, false);
    assert.equal(device.poll_frequency, undefined);
    assert.ok(device.name.length > 0 && device.name.length <= 60, device.name);
    for (const feature of device.features) {
      assert.ok(categories.includes(feature.category), feature.category);
      assert.ok(types.includes(feature.type), `${feature.category}/${feature.type}`);
      if (feature.unit) assert.ok(units.includes(feature.unit), feature.unit);
      for (const key of ['min', 'max', 'read_only', 'has_feedback'])
        assert.notEqual(feature[key], undefined, `${feature.external_id}.${key}`);
      assert.ok(feature.min <= feature.max, feature.external_id);
      assert.equal(feature.suffix, undefined);
      // Gladys accepts no unit on a counter sensor: the name gives it.
      if (feature.category === 'counter-sensor') assert.equal(feature.unit, undefined);
      assert.ok(feature.name.length <= 100);
    }
  }
  const [apex, ...outputs] = devices;
  assert.equal(apex.name, 'Apex reef');
  assert.equal(apex.external_id, 'ext:t:apex:ac5-4f21a');
  const byKey = new Map(apex.features.map((f) => [f.external_id.split(':').at(-1), f]));
  assert.deepEqual(
    [...byKey.keys()],
    [
      'feed',
      'input-base_Temp',
      'input-base_pH',
      'input-base_Cond',
      'input-base_ORP',
      'input-base_I1',
      'input-base_I2',
      'input-3_0',
      'input-3_1W',
      'input-5_0',
      'input-5_1',
      'input-5_2',
    ],
  );
  assert.equal(byKey.get('feed').read_only, false);
  assert.deepEqual(
    byKey.get('feed').supported_options.map((o) => o.value),
    ['off', 'A', 'B', 'C', 'D'],
  );
  assert.equal(byKey.get('feed').name, 'Apex reef – Cycle de nourrissage');
  assert.equal(byKey.get('input-base_Temp').unit, 'celsius');
  assert.equal(byKey.get('input-base_pH').category, 'ph-sensor');
  assert.equal(byKey.get('input-base_ORP').unit, 'millivolt');
  assert.equal(byKey.get('input-base_I1').category, 'opening-sensor');
  assert.equal(byKey.get('input-5_0').name, 'Apex reef – Alkx5 (dKH)');
  assert.equal(byKey.get('input-3_0').unit, 'ampere');
  assert.ok(Object.values(byKey.get('input-3_1W')).includes('watt'));
  assert.equal(outputs[0].external_id, 'ext:t:output:ac5-4f21a.3_1');
  assert.equal(outputs[0].name, 'Return_3_1');
  assert.deepEqual(
    outputs[0].features.map((f) => [f.external_id.split(':').at(-1), f.read_only]),
    [
      ['power', false],
      ['mode', false],
    ],
  );
  assert.equal(apexName({ hostname: 'apex' }), 'Neptune Apex');
});

test('Fahrenheit probes become Fahrenheit features', () => {
  const status = makeStatus();
  status.inputs[0].value = 78.4;
  const [apex] = buildDevices(gladys, model(status), 'en');
  assert.equal(apex.features[1].unit, 'fahrenheit');
  assert.equal(apex.features[1].max, 250);
});

test('states: rounded readings, switches as 0 / 1, outputs as power + mode', () => {
  const states = Object.fromEntries(
    buildStates(gladys, model()).map((s) => [
      s.device_feature_external_id.replace('ext:t:', ''),
      s.text ?? s.state,
    ]),
  );
  assert.equal(states['apex:ac5-4f21a:feed'], 'off');
  assert.equal(states['apex:ac5-4f21a:input-base_pH'], 8.12);
  assert.equal(states['apex:ac5-4f21a:input-base_ORP'], 382);
  assert.equal(states['apex:ac5-4f21a:input-base_I1'], 0);
  assert.equal(states['apex:ac5-4f21a:input-base_I2'], 1);
  assert.equal(states['output:ac5-4f21a.3_1:power'], 1);
  assert.equal(states['output:ac5-4f21a.3_1:mode'], 'auto');
  assert.equal(states['output:ac5-4f21a.3_3:mode'], 'on');
  assert.equal(states['output:ac5-4f21a.3_2:power'], 0);
  assert.equal(states['output:ac5-4f21a.base_Var1:power'], 1);
  assert.equal(Object.keys(states).length, 1 + 11 + 2 * 6);
});
