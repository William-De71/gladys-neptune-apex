// The whole integration against the fake Gladys of the SDK and a made-up Apex
// on 127.0.0.1 (test/helpers/apex.js): devices, states, the triggers (feed,
// alarm, power, connection), the commands and their switch, the widgets and
// their buttons, the Configuration screen.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createApp, LOST_GRACE_MS, OWN_COMMAND_MS } from '../src/app.js';
import { LANGUAGES } from '../src/i18n.js';
import { startFakeApex, POWER } from './helpers/apex.js';

const T0 = Date.parse('2026-12-06T09:00:00Z');
const APEX = 'ext:test-integration:apex:ac5-4f21a';
const OUT = (did) => `ext:test-integration:output:ac5-4f21a.${did}`;

async function start(t, { config = {}, apexOptions = {}, created = true, statePath = null } = {}) {
  const apex = await startFakeApex(apexOptions);
  t.after(() => apex.close());
  const clock = { now: T0 };
  const gladys = createFakeGladys({
    config: { address: apex.address, language: 'en', ...config },
  });
  const app = createApp(gladys, {
    now: () => clock.now,
    sleep: async () => {},
    statePath,
    clock: false,
    timezone: 'Europe/Paris',
  });
  await gladys.connect();
  await app.idle();
  if (created) {
    for (const device of gladys.fake.discoveredDevices) await gladys.fake.deviceCreated(device);
    await app.idle();
  }
  const read = async (ms = 30000) => {
    clock.now += ms;
    await app.read();
    await app.idle();
  };
  const events = (key) => gladys.fake.sceneEvents.filter((e) => e.key === key).map((e) => e.data);
  const device = (id) => gladys.fake.discoveredDevices.find((d) => d.external_id === id);
  const feature = (id, key) => device(id).features.find((f) => f.external_id.endsWith(`:${key}`));
  return { gladys, app, apex, clock, read, events, device, feature };
}

test('reads the Apex: devices offered, states of the created ones, status shown', async (t) => {
  const { gladys, device } = await start(t);
  assert.equal(gladys.fake.discoveredDevices.length, 7);
  assert.equal(device(APEX).name, 'Apex reef');
  assert.equal(gladys.fake.lastState(`${APEX}:input-base_Temp`), 25.6);
  assert.equal(gladys.fake.lastState(`${APEX}:feed`), 'off');
  assert.equal(gladys.fake.lastState(`${OUT('3_3')}:mode`), 'on');
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.match(gladys.fake.connectionStatus.message.fr, /Apex reef lu : 11 mesures, 6 sorties/);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'the first reading fires nothing');
});

test('no state for devices the user did not create', async (t) => {
  const { gladys } = await start(t, { created: false });
  assert.equal(gladys.fake.states.length, 0);
});

test('feed cycles, alarms and power failures seen between two readings', async (t) => {
  const { apex, read, events } = await start(t);
  apex.status.feed = { name: 1, active: 300 };
  await read();
  apex.status.feed = { name: 0, active: 0 };
  apex.status.outputs[5].status[0] = 'AON';
  await read();
  apex.status.outputs[5].status[0] = 'AOF';
  apex.status.power = { failed: POWER.failed + 86400, restored: POWER.failed + 86400 + 600 };
  await read();
  await read();
  assert.deepEqual(
    events('feed_changed').map((e) => [e.event, e.cycle, e.apex]),
    [
      ['started', 'A', 'Apex reef'],
      ['ended', 'A', 'Apex reef'],
    ],
  );
  assert.deepEqual(
    events('alarm_changed').map((e) => [e.state, e.output]),
    [
      ['on', 'SndAlm_I6'],
      ['off', 'SndAlm_I6'],
    ],
  );
  assert.deepEqual(events('power_restored'), [
    {
      apex: 'Apex reef',
      failed_at: new Date((POWER.failed + 86400) * 1000).toISOString(),
      restored_at: new Date((POWER.failed + 87000) * 1000).toISOString(),
      outage_minutes: 10,
    },
  ]);
});

test('a power failure is announced once, even after a restart', async (t) => {
  const statePath = join(mkdtempSync(join(tmpdir(), 'apex-')), 'state.json');
  const first = await start(t, { statePath });
  first.apex.status.power = { failed: POWER.failed + 100, restored: POWER.failed + 200 };
  await first.read();
  assert.equal(first.events('power_restored').length, 1);
  first.app.stop();
  const second = await start(t, { statePath });
  second.apex.status.power = { failed: POWER.failed + 100, restored: POWER.failed + 200 };
  await second.read();
  assert.equal(second.events('power_restored').length, 0);
});

test('commands are refused until allowed', async (t) => {
  const { gladys, apex, device, feature } = await start(t, { config: { password: '1234' } });
  const ack = await gladys.fake.setValue(device(OUT('3_1')), feature(OUT('3_1'), 'power'), 0);
  assert.equal(ack.success, false);
  assert.match(ack.error, /Allow commands/);
  assert.equal((await gladys.fake.sceneAction('start_feed', { cycle: 'A' })).success, false);
  const toast = await gladys.fake.widgetAction('aquarium', 'feed', { cycle: 1 });
  assert.match(toast.data.message.fr, /Autoriser les commandes/);
  assert.equal(
    apex.requests.filter((r) => r.method === 'PUT' || r.path.endsWith('.cgi')).length,
    0,
    'nothing sent',
  );
});

test('outputs and feed cycles from devices, scenes and the widget, without echo', async (t) => {
  const { gladys, apex, device, feature, read, events, clock } = await start(t, {
    config: { password: '1234', allow_control: true },
  });
  let ack = await gladys.fake.setValue(device(OUT('3_1')), feature(OUT('3_1'), 'power'), 0);
  assert.equal(ack.success, true, ack.error);
  assert.equal(apex.status.outputs[0].status[0], 'OFF');
  await read(0);
  assert.equal(gladys.fake.lastState(`${OUT('3_1')}:mode`), 'off');
  ack = await gladys.fake.setValue(device(OUT('3_1')), feature(OUT('3_1'), 'mode'), 'auto');
  assert.equal(ack.success, true);
  assert.equal(apex.status.outputs[0].status[0], 'AON');
  ack = await gladys.fake.setValue(device(APEX), feature(APEX, 'feed'), 'C');
  assert.equal(ack.success, true);
  assert.equal(apex.status.feed.name, 3);
  await read(0);
  assert.equal(gladys.fake.lastState(`${APEX}:feed`), 'C');
  assert.equal(events('feed_changed').length, 0, 'a cycle Gladys started is not announced');
  assert.equal((await gladys.fake.sceneAction('cancel_feed', {})).success, true);
  assert.equal(apex.status.feed.name, 0);
  assert.equal(
    (await gladys.fake.sceneAction('set_output_mode', { device: OUT('3_2'), mode: 'on' })).success,
    true,
  );
  assert.equal(apex.status.outputs[1].status[0], 'ON');
  assert.equal((await gladys.fake.sceneAction('start_feed', { cycle: 'B' })).success, true);
  assert.equal(apex.status.feed.name, 2);
  const toast = await gladys.fake.widgetAction('aquarium', 'cancel_feed', {});
  assert.match(toast.data.message.en, /Feeding stopped/);
  assert.equal(
    (await gladys.fake.sceneAction('set_output_mode', { device: OUT('3_2'), mode: 'blink' }))
      .success,
    false,
  );
  // Once the window is over, a change by someone else is announced again
  // (the end of the cycle Gladys started included).
  clock.now += OWN_COMMAND_MS + 1000;
  apex.status.feed = { name: 4, active: 60 };
  await read();
  assert.deepEqual(
    events('feed_changed').map((e) => [e.event, e.cycle]),
    [
      ['ended', 'B'],
      ['started', 'D'],
    ],
  );
});

test('an Apex that stops answering: lost after the grace delay, then back', async (t) => {
  const { gladys, apex, read, events, app } = await start(t);
  apex.setFail(500);
  await read();
  assert.equal(app.connection().ok, false);
  assert.match(
    gladys.fake.connectionStatus.message.en,
    /does not answer: The Apex answered HTTP 500/,
  );
  await read(LOST_GRACE_MS);
  await read();
  assert.deepEqual(
    events('connection_changed').map((e) => e.state),
    ['lost'],
  );
  apex.setFail(null);
  await read();
  assert.deepEqual(
    events('connection_changed').map((e) => e.state),
    ['lost', 'back'],
  );
  assert.equal(gladys.fake.connectionStatus.connected, true);
});

test('widgets: valid in every language, with and without commands', async (t) => {
  const { gladys, apex, read } = await start(t, {
    config: { password: '1234', allow_control: true },
  });
  apex.status.outputs[5].status[0] = 'AON';
  apex.status.feed = { name: 2, active: 240 };
  await read();
  for (const language of LANGUAGES) {
    for (const [key, settings] of [
      ['aquarium', {}],
      ['aquarium', { feed_cycle: 'C' }],
      ['outputs', {}],
      ['outputs', { filter: 'manual' }],
      ['outputs', { filter: 'on' }],
    ]) {
      const ack = await gladys.fake.widgetGet(key, { language, settings });
      assert.equal(ack.success, true, ack.error);
      assert.deepEqual(validateWidgetContent(ack.data.content), [], `${key} ${language}`);
    }
  }
  const aquarium = (await gladys.fake.widgetGet('aquarium', { language: 'fr' })).data.content;
  const tiles = aquarium.components.filter((c) => c.type === 'value');
  assert.deepEqual(
    tiles.map((c) => [c.label, c.value, c.unit]),
    [
      ['Tmp', 25.6, '°C'],
      ['pH', 8.12, 'pH'],
      ['Salt', 35.1, undefined],
      ['ORP', 382, 'mV'],
      ['Alkx5', 8.41, 'dKH'],
      ['Cax5', 431, 'ppm'],
    ],
  );
  const status = aquarium.components.find((c) => c.type === 'status').items;
  assert.equal(status[0].value, 'Feed B, encore 4 min');
  assert.equal(status[1].value, 'SndAlm_I6');
  assert.equal(aquarium.components.at(-1).action.key, 'cancel_feed');
  const manual = (await gladys.fake.widgetGet('outputs', { settings: { filter: 'manual' } })).data
    .content;
  assert.deepEqual(
    manual.components[0].items.map((i) => i.label),
    ['Skimmer_3_3'],
  );
  gladys.fake.config.allow_control = false;
  await gladys.fake.configUpdated({ ...gladys.fake.config, allow_control: false });
  const readOnly = (await gladys.fake.widgetGet('aquarium')).data.content;
  assert.equal(
    readOnly.components.some((c) => c.type === 'button'),
    false,
  );
});

test('widgets before the first reading, and without an address', async (t) => {
  const gladys = createFakeGladys({ config: {} });
  const app = createApp(gladys, { statePath: null, clock: false });
  await gladys.connect();
  await app.idle();
  assert.match(gladys.fake.connectionStatus.message.en, /Type the address/);
  const content = (await gladys.fake.widgetGet('aquarium')).data.content;
  assert.deepEqual(validateWidgetContent(content), []);
  assert.match(content.components[0].text, /No Apex read yet/);
  const test1 = await gladys.fake.action('test_connection');
  assert.match(test1.data.message.en, /Type the address/);
  t.after(() => app.stop());
});

test('Test the connection: the reading, the login and the commands switch', async (t) => {
  const { gladys } = await start(t, { config: { password: '1234' } });
  const ack = await gladys.fake.action('test_connection');
  assert.equal(ack.success, true, ack.error);
  const lines = ack.data.message.en.split('\n');
  assert.match(
    lines[0],
    /^Status read at 127\.0\.0\.1:\d+ \(status\.json\): Apex reef, firmware 5\.12_8C25/,
  );
  assert.equal(lines[1], 'Login accepted (rest): commands possible.');
  assert.match(lines[2], /off \("Allow commands"\)/);
  const wrong = await start(t, { config: { password: 'nope' } });
  const refused = await wrong.gladys.fake.action('test_connection');
  assert.match(refused.data.message.fr, /Connexion refusée/);
});

test('the temperature scale of the Apex configuration is read with the password', async (t) => {
  const { device } = await start(t, {
    config: { password: '1234' },
    apexOptions: {},
  });
  assert.equal(
    device(APEX).features.find((f) => f.external_id.endsWith('input-base_Temp')).unit,
    'celsius',
  );
  const forced = await start(t, { config: { temperature_unit: 'fahrenheit' } });
  assert.equal(
    forced.device(APEX).features.find((f) => f.external_id.endsWith('input-base_Temp')).unit,
    'fahrenheit',
  );
});
