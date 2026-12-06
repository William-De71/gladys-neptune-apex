// -----------------------------------------------------------------------------
// The Neptune Apex integration: every handler, registered on a Gladys client.
//
//   - readings: the status of the Apex (status.json, else /rest/status) every
//     `refresh_seconds` (30 s by default), by the integration's own clock
//     (should_poll stays false); with a password, its configuration every
//     hour (temperature scale of the probes);
//   - devices: the controller (inputs, feed cycle) and one device per output
//     (power, mode); the states of the created devices only, through
//     publishChangedStates;
//   - scene triggers on the transitions between two readings (events.js),
//     never echoing a command Gladys just sent;
//   - commands (outputs, feed cycles) need "Allow commands": off by default,
//     the Apex keeps living things alive.
//
// Transport: local (the Apex of the network, plain HTTP). index.js only
// creates the SDK client; the tests drive this module with the fake Gladys of
// the SDK and a made-up Apex served on 127.0.0.1.
// -----------------------------------------------------------------------------

import { logger as sdkLogger } from '@gladysassistant/integration-sdk';
import {
  normalizeConfig,
  readLanguage,
  guessLanguage,
  resolveTimezone,
  INTERNAL_KEYS,
  AUTO_LANGUAGE,
} from './config.js';
import { createApexClient, ApexError, OUTPUT_MODES } from './apex-api.js';
import {
  FEED_CYCLES,
  parseStatus,
  temperatureScales,
  outputMeaning,
  isAlarmOutput,
} from './apex.js';
import {
  FEATURE_KEYS,
  FEED_OPTIONS,
  MODE_OPTIONS,
  idsOf,
  apexName,
  buildDevices,
  buildStates,
} from './device.js';
import {
  TRIGGERS,
  SCENE_ACTIONS,
  FEED_EVENTS,
  ALARM_STATES,
  CONNECTION,
  clip,
  powerData,
} from './events.js';
import { WIDGETS, WIDGET_ACTIONS, buildAquariumWidget, buildOutputsWidget } from './widgets.js';
import { createState, DEFAULT_PATH } from './state.js';
import { t, all, isLanguage } from './i18n.js';

const ACTIONS = { TEST: 'test_connection' };
// The configuration (temperature scales) changes rarely.
const CONFIG_READ_MS = 60 * 60 * 1000;
// A silent Apex is "lost" after this long (and at least three readings).
const LOST_GRACE_MS = 90 * 1000;
// A change Gladys asked for is not announced back for this long.
const OWN_COMMAND_MS = 2 * 60 * 1000;
// After a command, read the Apex again this soon (it applies it at once).
const AFTER_COMMAND_MS = 1500;
// requestWidgetRefresh: at most once every 10 s per widget.
const WIDGET_REFRESH_GAP_MS = 10 * 1000;
// publishChangedStates also re-sends an unchanged value this old.
const HEARTBEAT_MS = 30 * 60 * 1000;

const MODE_TO_APEX = { auto: OUTPUT_MODES.AUTO, on: OUTPUT_MODES.ON, off: OUTPUT_MODES.OFF };
const deviceOf = (featureId) => featureId.slice(0, featureId.lastIndexOf(':'));

/**
 * @description An error a user reads: refused because of the configuration.
 */
class ControlOffError extends Error {
  constructor() {
    super('Commands from Gladys are off ("Allow commands" in the configuration)');
    this.name = 'ControlOffError';
  }
}

/**
 * @description Register every handler of the integration on a Gladys client.
 * @param {object} gladys - A GladysIntegration (or the fake Gladys of the SDK).
 * @param {object} [options] - Options.
 * @param {Function} [options.createClient] - `(options) => client` (tests).
 * @param {string} [options.userAgent] - User-Agent of the requests.
 * @param {Function} [options.now] - `() => ms` (tests).
 * @param {Function} [options.sleep] - `(ms) => Promise` (tests).
 * @param {string|null} [options.statePath] - File of the state (null: memory).
 * @param {boolean} [options.clock] - Start the reading clock (false in tests).
 * @param {string} [options.timezone] - IANA timezone (language guess).
 * @param {object} [options.logger] - Logger.
 * @returns {object} Handles for the tests.
 */
function createApp(
  gladys,
  {
    createClient = createApexClient,
    userAgent = 'gladys-neptune-apex',
    now = () => Date.now(),
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    statePath = DEFAULT_PATH,
    clock = true,
    timezone = resolveTimezone(),
    logger = sdkLogger,
  } = {},
) {
  const state = createState({ path: statePath, logger });
  let config = normalizeConfig({});
  let language = null;
  let client = null;
  let clientSignature = null;
  // The last reading: { status, units, address, readAt, source }.
  let model = null;
  let connection = { ok: false, error: null, code: null, failingSince: null, lostFired: false };
  let scales = new Map();
  let configReadAt = -Infinity;
  let lastDiscovery = null;
  let lastStatus = null;
  let reading = null;
  let timer = null;
  const ownChanges = new Map();
  const pending = new Set();
  const widgetRefreshedAt = new Map();

  const textLanguage = () =>
    config.language !== AUTO_LANGUAGE ? config.language : (language ?? guessLanguage(timezone));
  const createdIds = () => new Set((gladys.devices ?? []).map((device) => device.external_id));

  /**
   * @description Keep a promise for `idle()` (tests), and log its failure.
   * @param {Promise<unknown>} promise - The work.
   * @param {string} what - What it does.
   */
  function track(promise, what) {
    const tracked = Promise.resolve(promise)
      .catch((err) => logger.warn(`${what} failed: ${err?.message ?? err}`))
      .finally(() => pending.delete(tracked));
    pending.add(tracked);
  }

  /**
   * @description The client of the Apex of the configuration (created again
   *   when the address or the credentials change).
   * @returns {object|null} The client, null without an address.
   */
  function clientOf() {
    if (!config.address) return null;
    const signature = JSON.stringify([config.address, config.username, config.password]);
    if (!client || signature !== clientSignature) {
      client = createClient({
        address: config.address,
        username: config.username,
        password: config.password,
        userAgent,
      });
      clientSignature = signature;
    }
    return client;
  }

  // --- Publishing ---------------------------------------------------------------

  /** @description Offer the devices on the Discovery screen. */
  async function publishDiscovery({ force = false } = {}) {
    if (!gladys.connected || !model) return;
    const devices = buildDevices(gladys, model, textLanguage());
    const signature = JSON.stringify(devices);
    if (!force && signature === lastDiscovery) return;
    try {
      await gladys.publishDiscoveredDevices(devices);
      lastDiscovery = signature;
    } catch (err) {
      logger.error('Unable to publish the discovered devices', err);
    }
  }

  /** @description Publish the changed states of the created devices. */
  async function publishStates() {
    if (!gladys.connected || !model) return;
    const created = createdIds();
    const states = buildStates(gladys, model).filter((s) =>
      created.has(deviceOf(s.device_feature_external_id)),
    );
    if (states.length === 0) return;
    try {
      await gladys.publishChangedStates(states, { heartbeat: HEARTBEAT_MS });
    } catch (err) {
      logger.error('Unable to publish the states', err);
    }
  }

  /** @description Ask Gladys to fetch the widgets again (10 s apart at least). */
  function refreshWidgets() {
    if (!gladys.connected) return;
    Object.values(WIDGETS).forEach((key) => {
      const last = widgetRefreshedAt.get(key) ?? -Infinity;
      if (now() - last < WIDGET_REFRESH_GAP_MS) return;
      widgetRefreshedAt.set(key, now());
      try {
        gladys.requestWidgetRefresh(key);
      } catch (err) {
        logger.warn(`Unable to refresh the widget ${key}: ${err.message}`);
      }
    });
  }

  /** @description Show the state in the Configuration screen. */
  async function reportStatus() {
    let status;
    if (!config.address) {
      status = { connected: false, message: all('statusNoAddress') };
    } else if (connection.ok && model) {
      status = {
        connected: true,
        message: all('statusOk', {
          apex: apexName(model.status.system),
          inputs: model.status.inputs.length,
          outputs: model.status.outputs.length,
        }),
      };
    } else if (connection.code === 'auth') {
      status = { connected: false, message: all('statusAuth', { address: config.address }) };
    } else if (connection.error) {
      status = {
        connected: false,
        message: all('statusUnreachable', {
          address: config.address,
          error: clip(connection.error, 80),
        }),
      };
    } else {
      status = { connected: false, message: all('statusConnecting', { address: config.address }) };
    }
    const signature = JSON.stringify(status);
    if (!gladys.connected || signature === lastStatus) return;
    lastStatus = signature;
    try {
      await gladys.setConnectionStatus(status.connected, status.message);
    } catch (err) {
      lastStatus = null;
      logger.error('Unable to report the status', err);
    }
  }

  /**
   * @description Fire a scene event; a refusal is logged.
   * @param {string} key - The trigger.
   * @param {object} data - Its data (the Apex added).
   */
  async function fire(key, data = {}) {
    if (!gladys.connected) return;
    const apex = model ? apexName(model.status.system) : '';
    try {
      await gladys.publishSceneEvent(key, { apex: clip(apex, 100), ...data });
    } catch (err) {
      logger.warn(`Scene event ${key} refused: ${err.message}`);
    }
  }

  // --- Commands Gladys sent (no echo) -------------------------------------------

  /**
   * @description Remember a change Gladys asked for.
   * @param {string} what - `feed` or `output:<did>`.
   */
  function markOwn(what) {
    ownChanges.set(what, now() + OWN_COMMAND_MS);
  }

  /**
   * @description Whether a change was asked by Gladys a moment ago.
   * @param {string} what - `feed` or `output:<did>`.
   * @returns {boolean} Own.
   */
  function isOwn(what) {
    const until = ownChanges.get(what);
    if (until === undefined) return false;
    if (now() > until) {
      ownChanges.delete(what);
      return false;
    }
    return true;
  }

  // --- Transitions ----------------------------------------------------------------

  /**
   * @description The scene events between two readings.
   * @param {object|null} before - The previous status.
   * @param {object} after - The new status.
   */
  async function compare(before, after) {
    if (before) {
      const was = before.feed.cycle;
      const is = after.feed.cycle;
      if (was !== is) {
        if (was && !isOwn('feed')) {
          await fire(TRIGGERS.FEED_CHANGED, { event: FEED_EVENTS.ENDED, cycle: FEED_CYCLES[was] });
        }
        if (is && !isOwn('feed')) {
          await fire(TRIGGERS.FEED_CHANGED, { event: FEED_EVENTS.STARTED, cycle: FEED_CYCLES[is] });
        }
      }
      const previous = new Map(before.outputs.map((output) => [output.did, output]));
      for (const output of after.outputs.filter(isAlarmOutput)) {
        const old = previous.get(output.did);
        if (!old) continue;
        const wasOn = outputMeaning(old.state).on;
        const isOn = outputMeaning(output.state).on;
        if (wasOn === null || isOn === null || wasOn === isOn) continue;
        if (isOwn(`output:${output.did}`)) continue;
        await fire(TRIGGERS.ALARM_CHANGED, {
          state: isOn ? ALARM_STATES.ON : ALARM_STATES.OFF,
          output: clip(output.name, 100),
        });
      }
    }
    // A power failure is announced once, when the Apex reports a new one that
    // is over; the first reading only remembers the last one.
    const { failed, restored } = after.power;
    if (Number.isFinite(failed) && failed > 0) {
      const known = state.powerFailed();
      if (known === null) {
        state.setPowerFailed(failed);
      } else if (failed > known && Number.isFinite(restored) && restored >= failed) {
        state.setPowerFailed(failed);
        await fire(TRIGGERS.POWER_RESTORED, powerData(after.power));
      }
    }
  }

  // --- Readings ---------------------------------------------------------------------

  /**
   * @description Read the Apex (one reading at a time).
   * @returns {Promise<void>} Done.
   */
  function read() {
    if (reading) return reading;
    reading = (async () => {
      const apex = clientOf();
      if (!apex) {
        await reportStatus();
        return;
      }
      try {
        const { source, body } = await apex.readStatus();
        const status = parseStatus(body);
        if (config.password && now() - configReadAt >= CONFIG_READ_MS) {
          configReadAt = now();
          try {
            scales = temperatureScales(await apex.readConfig());
          } catch (err) {
            logger.warn(`Unable to read the configuration of the Apex: ${err.message}`);
          }
        }
        const before = model?.status ?? null;
        const wasLost = connection.lostFired;
        model = {
          status,
          units: { forced: config.temperatureUnit, scales },
          address: config.address,
          readAt: now(),
          source,
        };
        connection = { ok: true, error: null, code: null, failingSince: null, lostFired: false };
        state.setApex({
          id: status.system.id,
          address: config.address,
          name: apexName(status.system),
          seenAt: now(),
        });
        if (wasLost) await fire(TRIGGERS.CONNECTION_CHANGED, { state: CONNECTION.BACK, error: '' });
        await compare(before, status);
        state.save();
        await publishDiscovery();
        await publishStates();
        if (JSON.stringify(before) !== JSON.stringify(status)) refreshWidgets();
      } catch (err) {
        const message = err?.message ?? String(err);
        if (connection.ok || connection.error !== message) {
          logger.warn(`Reading the Apex at ${config.address} failed: ${message}`);
        }
        const failingSince = connection.failingSince ?? now();
        connection = {
          ok: false,
          error: message,
          code: err instanceof ApexError ? err.code : null,
          failingSince,
          lostFired: connection.lostFired,
        };
        const grace = Math.max(LOST_GRACE_MS, 3 * config.refreshMs);
        if (model && !connection.lostFired && now() - failingSince >= grace) {
          connection.lostFired = true;
          await fire(TRIGGERS.CONNECTION_CHANGED, {
            state: CONNECTION.LOST,
            error: clip(message, 300),
          });
          refreshWidgets();
        }
      }
      await reportStatus();
    })().finally(() => {
      reading = null;
    });
    return reading;
  }

  /** @description Read again a moment after a command, to show its effect. */
  function readSoon() {
    track(
      sleep(AFTER_COMMAND_MS).then(() => read()),
      'Reading after a command',
    );
  }

  // --- Commands ---------------------------------------------------------------------

  /**
   * @description The client, when commands are allowed.
   * @returns {object} The client.
   */
  function controlClient() {
    if (!config.allowControl) throw new ControlOffError();
    const apex = clientOf();
    if (!apex) throw new Error('No Apex address in the configuration');
    return apex;
  }

  /**
   * @description Start a feed cycle, or cancel the running one.
   * @param {number} cycle - 1 to 4, 0 to cancel.
   */
  async function setFeed(cycle) {
    const apex = controlClient();
    markOwn('feed');
    if (cycle === 0) {
      logger.info('Cancelling the feed cycle');
      await apex.cancelFeed();
    } else {
      logger.info(`Starting feed ${FEED_CYCLES[cycle]}`);
      await apex.startFeed(cycle);
    }
    readSoon();
  }

  /**
   * @description The output of a device or a did.
   * @param {string} deviceId - The device external id.
   * @param {object} [device] - The Gladys device (params).
   * @returns {{did: string, name: string}} The output.
   */
  function outputOf(deviceId, device) {
    if (model) {
      const ids = idsOf(gladys);
      const found = model.status.outputs.find(
        (output) => ids.output(model.status.system.id, output.key).device === deviceId,
      );
      if (found) return found;
    }
    const param = (name) => (device?.params ?? []).find((p) => p.name === name)?.value;
    const did = param('APEX_OUTPUT_DID');
    if (did) return { did, name: param('APEX_OUTPUT_NAME') ?? did };
    throw new Error(`Unknown Apex output: ${deviceId}`);
  }

  /**
   * @description Set the mode of an output.
   * @param {{did: string, name: string}} output - The output.
   * @param {string} mode - auto, on or off.
   */
  async function setOutput(output, mode) {
    const apex = controlClient();
    if (!MODE_TO_APEX[mode]) throw new Error(`Unknown output mode: ${mode}`);
    markOwn(`output:${output.did}`);
    logger.info(`Output ${output.name} -> ${MODE_TO_APEX[mode]}`);
    await apex.setOutput(output, MODE_TO_APEX[mode]);
    readSoon();
  }

  // --- Scene actions ----------------------------------------------------------------

  gladys.onSceneAction(SCENE_ACTIONS.START_FEED, async (fields = {}) => {
    const letter = String(fields.cycle ?? 'A').toUpperCase();
    const cycle = Number(Object.keys(FEED_CYCLES).find((key) => FEED_CYCLES[key] === letter));
    if (!cycle) throw new Error(`Unknown feed cycle: ${fields.cycle}`);
    await setFeed(cycle);
  });
  gladys.onSceneAction(SCENE_ACTIONS.CANCEL_FEED, async () => {
    await setFeed(0);
  });
  gladys.onSceneAction(SCENE_ACTIONS.SET_OUTPUT_MODE, async (fields = {}) => {
    const deviceId = String(fields.device ?? '');
    const device = (gladys.devices ?? []).find((d) => d.external_id === deviceId);
    await setOutput(outputOf(deviceId, device), String(fields.mode ?? ''));
  });

  // --- Configuration button -----------------------------------------------------

  gladys.onAction(ACTIONS.TEST, async () => {
    const apex = clientOf();
    if (!apex) return all('statusNoAddress');
    const lines = [];
    try {
      const { source, body } = await apex.readStatus();
      const status = parseStatus(body);
      lines.push((lang) =>
        t('testRead', lang, {
          address: config.address,
          source,
          apex: apexName(status.system),
          software: status.system.software || '?',
          inputs: status.inputs.length,
          outputs: status.outputs.length,
        }),
      );
    } catch (err) {
      lines.push((lang) =>
        t('statusUnreachable', lang, { address: config.address, error: clip(err.message, 120) }),
      );
    }
    if (config.password) {
      try {
        await apex.readConfig();
        lines.push((lang) => t('testLoginOk', lang, { kind: apex.kind() ?? 'REST' }));
      } catch (err) {
        lines.push((lang) => t('testLoginFailed', lang, { error: clip(err.message, 120) }));
      }
    } else {
      lines.push((lang) => t('testNoPassword', lang));
    }
    lines.push((lang) =>
      t('testControl', lang, { state: t(config.allowControl ? 'allowed' : 'forbidden', lang) }),
    );
    track(read(), 'Reading');
    return all((lang) => lines.map((line) => line(lang)).join('\n'));
  });

  // --- Widgets ------------------------------------------------------------------

  /**
   * @description Remember the language of a widget request.
   * @param {string} lang - The language.
   */
  function rememberLanguage(lang) {
    if (!isLanguage(lang) || lang === language) return;
    const before = textLanguage();
    language = lang;
    gladys
      .setConfig({ [INTERNAL_KEYS.language]: lang })
      .catch((err) => logger.warn(`Unable to store the language: ${err.message}`));
    if (textLanguage() !== before) track(publishDiscovery(), 'Discovery');
  }

  gladys.onWidgetGet(WIDGETS.AQUARIUM, async ({ language: lang, settings } = {}) => {
    rememberLanguage(lang);
    return buildAquariumWidget({
      model,
      connected: connection.ok,
      allowControl: config.allowControl,
      settings,
      language: isLanguage(lang) ? lang : textLanguage(),
      now: now(),
    });
  });

  gladys.onWidgetGet(WIDGETS.OUTPUTS, async ({ language: lang, settings } = {}) => {
    rememberLanguage(lang);
    return buildOutputsWidget({
      model,
      connected: connection.ok,
      settings,
      language: isLanguage(lang) ? lang : textLanguage(),
    });
  });

  /**
   * @description The buttons of the aquarium widget.
   * @param {string} actionKey - The button.
   * @param {object} [params] - `{ cycle }`, as the content declared it.
   * @returns {Promise<object>} The toast.
   */
  async function widgetAction(actionKey, params = {}) {
    try {
      switch (actionKey) {
        case WIDGET_ACTIONS.FEED: {
          const cycle = Number(params.cycle);
          if (!FEED_CYCLES[cycle]) throw new Error(`Unknown feed cycle: ${params.cycle}`);
          await setFeed(cycle);
          refreshWidgets();
          return all('toastFeed', { cycle: FEED_CYCLES[cycle] });
        }
        case WIDGET_ACTIONS.CANCEL_FEED:
          await setFeed(0);
          refreshWidgets();
          return all('toastCancelFeed');
        default:
          throw new Error(`Unknown button ${actionKey}`);
      }
    } catch (err) {
      if (String(err.message).startsWith('Unknown button')) throw err;
      logger.warn(`Widget action ${actionKey} failed: ${err.message}`);
      if (err instanceof ControlOffError) return all('toastControlOff');
      return all((lang) => t('toastFailed', lang, { error: err.message.slice(0, 120) }));
    }
  }
  gladys.onWidgetAction(WIDGETS.AQUARIUM, widgetAction);

  // --- Devices and configuration --------------------------------------------------

  gladys.onSetValue(async (device, feature, value) => {
    const id = String(feature?.external_id ?? '');
    const key = id.slice(id.lastIndexOf(':') + 1);
    if (key === FEATURE_KEYS.FEED) {
      const option = String(value);
      if (!FEED_OPTIONS.includes(option)) throw new Error(`Unknown feed cycle: ${option}`);
      const cycle =
        option === 'off'
          ? 0
          : Number(Object.keys(FEED_CYCLES).find((k) => FEED_CYCLES[k] === option));
      await setFeed(cycle);
      return;
    }
    if (key === FEATURE_KEYS.POWER) {
      await setOutput(outputOf(device.external_id, device), Number(value) >= 1 ? 'on' : 'off');
      return;
    }
    if (key === FEATURE_KEYS.MODE) {
      const mode = String(value);
      if (!MODE_OPTIONS.includes(mode)) throw new Error(`Unknown output mode: ${mode}`);
      await setOutput(outputOf(device.external_id, device), mode);
      return;
    }
    throw new Error(`Read-only feature: ${id}`);
  });

  gladys.onScanRequest(async () => {
    await read();
    await publishDiscovery({ force: true });
  });

  gladys.onDeviceCreated(async () => {
    // States sent before the device existed were dropped by Gladys;
    // publishChangedStates forgot them: publish them again.
    await publishStates();
    refreshWidgets();
  });

  gladys.onDeviceUpdated(async () => {
    await publishStates();
  });

  /** @description (Re)start the reading clock at the configured period. */
  function startClock() {
    if (!clock) return;
    if (timer !== null) clearInterval(timer);
    timer = setInterval(() => track(read(), 'Reading'), config.refreshMs);
    timer.unref?.();
  }

  /**
   * @description Apply a configuration (start-up and changes).
   * @param {object} raw - The raw configuration.
   * @param {boolean} startup - At start-up.
   */
  async function applyConfig(raw, startup) {
    const previous = { ...config, language: textLanguage() };
    config = normalizeConfig(raw);
    language = readLanguage(raw, language);
    const moved =
      previous.address !== config.address ||
      previous.username !== config.username ||
      previous.password !== config.password;
    if (moved) {
      configReadAt = -Infinity;
      scales = new Map();
      connection = { ok: false, error: null, code: null, failingSince: null, lostFired: false };
      if (previous.address !== config.address) model = null;
    }
    if (startup || previous.refreshMs !== config.refreshMs) startClock();
    if (model) {
      model.units = { forced: config.temperatureUnit, scales };
      await publishDiscovery({ force: startup || textLanguage() !== previous.language });
    }
    if (startup || moved) {
      await read();
    } else {
      await reportStatus();
    }
    refreshWidgets();
  }

  gladys.onConfigUpdated(async (raw) => {
    await applyConfig(raw, false);
  });

  gladys.on('connected', async () => {
    lastStatus = null;
    lastDiscovery = null;
    await applyConfig(gladys.config ?? {}, true);
  });

  const stop = () => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };

  gladys.handleShutdown(async (signal) => {
    logger.info(`Received ${signal} -> graceful shutdown`);
    stop();
    state.save();
  });

  return {
    read,
    stop,
    state,
    model: () => model,
    connection: () => ({ ...connection }),
    idle: async () => {
      while (pending.size > 0 || reading) {
        await Promise.all([...pending, reading]);
      }
    },
  };
}

export {
  ACTIONS,
  CONFIG_READ_MS,
  LOST_GRACE_MS,
  OWN_COMMAND_MS,
  AFTER_COMMAND_MS,
  TRIGGERS,
  createApp,
};
