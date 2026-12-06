import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

import { TRIGGERS, SCENE_ACTIONS, CONNECTION, FEED_EVENTS, ALARM_STATES } from '../src/events.js';
import { ACTIONS } from '../src/app.js';
import { WIDGETS, WIDGET_ACTIONS, OUTPUT_FILTERS } from '../src/widgets.js';
import { MODE_OPTIONS } from '../src/device.js';
import { AUTO_LANGUAGE, REFRESH, TEMPERATURE_UNITS } from '../src/config.js';
import { FEED_CYCLES } from '../src/apex.js';
import { LANGUAGES } from '../src/i18n.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const manifest = read('../gladys-assistant-integration.json');
const pkg = read('../package.json');
const byKey = (list) => new Map(list.map((entry) => [entry.key, entry]));
const values = (field) => field.options.map((option) => option.value);
const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const REPO = 'William-De71/gladys-neptune-apex';
const CYCLES = Object.values(FEED_CYCLES);

test('a device integration, in lockstep with package.json, at 0.x until 1.0.0 is decided', () => {
  assert.equal(manifest.type, 'device');
  assert.equal(manifest.name, 'Neptune Apex');
  assert.equal(manifest.version, pkg.version);
  assert.match(pkg.version, /^0\./);
  assert.equal(manifest.docker_image, `ghcr.io/william-de71/gladys-neptune-apex:${pkg.version}`);
  assert.equal(manifest.cover_image, `https://raw.githubusercontent.com/${REPO}/main/cover.jpg`);
  assert.equal(pkg.license, 'Apache-2.0');
  assert.equal(pkg.name, 'gladys-neptune-apex');
  assert.deepEqual(Object.keys(pkg.dependencies), ['@gladysassistant/integration-sdk']);
});

test('local transport, no permission: plain HTTP to the address typed', () => {
  assert.deepEqual(manifest.transports, ['local']);
  for (const key of ['location', 'network_wake', 'containers', 'webhooks', 'network_discovery'])
    assert.equal(manifest[key], undefined, key);
  assert.doesNotMatch(source('../src/app.js'), /publishTransports|GLADYS_PREFER_LOCAL|scanNetwork/);
  // Only the HTTP client talks to the network.
  for (const file of ['app', 'device', 'events', 'widgets', 'apex', 'state', 'config', 'i18n']) {
    assert.doesNotMatch(source(`../src/${file}.js`), /fetch\(|node:https?|node:net/, file);
  }
});

test('Gladys 5.3.0, appliances and environment shelves, keywords; no countries', () => {
  assert.equal(manifest.gladys_version, '>=5.3.0');
  assert.deepEqual(manifest.categories, ['appliances', 'environment']);
  const keywords = manifest.keywords.map((keyword) => keyword.trim().toLowerCase());
  assert.ok(keywords.length >= 1 && keywords.length <= 10);
  keywords.forEach((keyword) => assert.ok(keyword.length >= 2 && keyword.length <= 30, keyword));
  assert.equal(new Set(keywords).size, keywords.length);
  assert.equal(manifest.countries, undefined);
});

test('commands are off by default, and explained', () => {
  const config = byKey(manifest.config_schema);
  assert.deepEqual(
    [config.get('allow_control').type, config.get('allow_control').default],
    ['boolean', false],
  );
  assert.match(config.get('control_section').description.en, /only reads it until you allow/);
  assert.match(source('../src/app.js'), /class ControlOffError/);
  assert.match(byKey(manifest.scene_actions).get('start_feed').description.en, /must be allowed/);
});

test('declares exactly the scene triggers, actions and widgets the code handles', () => {
  const app = source('../src/app.js');
  assert.deepEqual(
    manifest.scene_triggers.map((t) => t.key),
    Object.values(TRIGGERS),
  );
  assert.deepEqual(
    manifest.scene_actions.map((a) => a.key),
    Object.values(SCENE_ACTIONS),
  );
  assert.deepEqual(
    manifest.widgets.map((w) => w.key),
    Object.values(WIDGETS),
  );
  for (const key of Object.keys(WIDGETS))
    assert.match(app, new RegExp(`onWidgetGet\\(WIDGETS\\.${key}`), key);
  assert.match(app, /gladys\.onWidgetAction\(WIDGETS\.AQUARIUM, widgetAction\)/);
  assert.deepEqual(Object.values(WIDGET_ACTIONS), ['feed', 'cancel_feed']);
  for (const key of Object.keys(SCENE_ACTIONS))
    assert.match(app, new RegExp(`SCENE_ACTIONS\\.${key}`), key);
  assert.deepEqual(
    manifest.actions.map((a) => a.key),
    Object.values(ACTIONS),
  );
  for (const key of Object.keys(ACTIONS))
    assert.match(app, new RegExp(`onAction\\(ACTIONS\\.${key}`), key);
  for (const trigger of manifest.scene_triggers) {
    const variables = trigger.variables.map((v) => v.key);
    assert.equal(variables.at(-1), 'apex', trigger.key);
    for (const field of trigger.fields) {
      assert.ok(variables.includes(field.key), `${trigger.key}.${field.key}`);
      assert.ok(!field.required, `${trigger.key}: empty = every one`);
    }
  }
  const triggers = byKey(manifest.scene_triggers);
  const field = (trigger, key) => byKey(triggers.get(trigger).fields).get(key);
  assert.deepEqual(values(field('connection_changed', 'state')), Object.values(CONNECTION));
  assert.deepEqual(values(field('feed_changed', 'event')), Object.values(FEED_EVENTS));
  assert.deepEqual(values(field('feed_changed', 'cycle')), CYCLES);
  assert.deepEqual(values(field('alarm_changed', 'state')), Object.values(ALARM_STATES));
});

test('the scene actions, the widgets and the configuration mirror the code', () => {
  const actions = byKey(manifest.scene_actions);
  assert.deepEqual(values(actions.get('start_feed').fields[0]), CYCLES);
  assert.equal(actions.get('start_feed').fields[0].default, 'A');
  assert.deepEqual(actions.get('cancel_feed').fields, []);
  const [device, mode] = actions.get('set_output_mode').fields;
  assert.deepEqual([device.key, device.source, device.required], ['device', 'devices', true]);
  assert.deepEqual(values(mode), MODE_OPTIONS);
  for (const action of manifest.scene_actions) assert.equal(action.outputs, undefined);
  const config = byKey(manifest.config_schema);
  assert.equal(config.get('address').required, true);
  assert.equal(config.get('password').type, 'secret');
  assert.equal(config.get('username').default, 'admin');
  assert.deepEqual(
    [config.get('refresh_seconds').min, config.get('refresh_seconds').max],
    [REFRESH.MIN, REFRESH.MAX],
  );
  assert.equal(config.get('refresh_seconds').default, REFRESH.DEFAULT);
  assert.deepEqual(values(config.get('temperature_unit')), TEMPERATURE_UNITS);
  assert.deepEqual(values(config.get('language')), [AUTO_LANGUAGE, ...LANGUAGES]);
  assert.ok(config.get('intro').links.every((link) => link.url.startsWith('https://')));
  const widgets = byKey(manifest.widgets);
  assert.deepEqual(values(widgets.get('aquarium').settings[0]), CYCLES);
  assert.deepEqual(values(widgets.get('outputs').settings[0]), OUTPUT_FILTERS);
});

test('limits of the store: counts, timeouts, sizes', () => {
  assert.ok(manifest.widgets.length >= 1 && manifest.widgets.length <= 5);
  for (const trigger of manifest.scene_triggers) {
    assert.ok((trigger.fields ?? []).length <= 10 && trigger.variables.length <= 20, trigger.key);
  }
  for (const action of [...manifest.scene_actions, ...manifest.actions]) {
    assert.ok(action.timeout_seconds >= 5 && action.timeout_seconds <= 120, action.key);
  }
  for (const widget of manifest.widgets) assert.ok((widget.action_timeout_seconds ?? 0) <= 120);
  const size = statSync(new URL('../gladys-assistant-integration.json', import.meta.url)).size;
  assert.ok(size < 100 * 1024, `${size} bytes`);
  const cover = readFileSync(new URL('../cover.jpg', import.meta.url));
  assert.ok(cover.length < 150 * 1024, `cover.jpg: ${cover.length} bytes`);
  assert.equal(cover.readUInt16BE(0), 0xffd8, 'cover.jpg is a JPEG');
});
