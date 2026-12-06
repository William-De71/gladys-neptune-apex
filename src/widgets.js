// -----------------------------------------------------------------------------
// Dashboard widgets, built from the last reading (no request to the Apex
// while building):
//
//   - aquarium: up to six probe tiles (temperature, pH, salinity, ORP, then
//               the reef chemistry of a Trident), the feed cycle, the alarms
//               raised by the Apex and the last reading; with "Allow
//               commands", a button that starts the feed cycle of the setting
//               (or cancels the running one);
//   - outputs:  the outputs (outlets, pumps, lights…), energized or not and
//               whether their program runs them (auto) or a hand forced them
//               (on / off); setting `filter`: all, forced by hand, or
//               energized.
//
// The content stays within the budget of the core (8 components, 6 tiles, 2
// texts, 1 status, 4 buttons) and every text exists in the four languages
// (test/widgets.test.js runs validateWidgetContent on them).
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { FEED_CYCLES, outputMeaning, isAlarmOutput, scaleOf } from './apex.js';
import { apexName } from './device.js';
import { t, ago } from './i18n.js';

const WIDGETS = { AQUARIUM: 'aquarium', OUTPUTS: 'outputs' };
const WIDGET_ACTIONS = { FEED: 'feed', CANCEL_FEED: 'cancel_feed' };
const OUTPUT_FILTERS = ['all', 'manual', 'on'];
const TTL = { AQUARIUM: 30, OUTPUTS: 30 };
const MAX_TILES = 6;
const MAX_ROWS = 10;

// Probe types shown as tiles, in this order (the first input of each type).
const TILE_TYPES = [
  { type: 'temp', icon: 'thermometer', digits: 1 },
  { type: 'ph', icon: 'droplet', digits: 2, unit: 'pH' },
  { type: 'cond', icon: 'droplet', digits: 1 },
  { type: 'orp', icon: 'zap', digits: 0, unit: 'mV' },
  { type: 'alk', icon: 'activity', digits: 2, unit: 'dKH' },
  { type: 'ca', icon: 'activity', digits: 0, unit: 'ppm' },
  { type: 'mg', icon: 'activity', digits: 0, unit: 'ppm' },
  { type: 'no3', icon: 'activity', digits: 1, unit: 'ppm' },
  { type: 'po4', icon: 'activity', digits: 2, unit: 'ppm' },
];

/**
 * @description A text-only content.
 * @param {string} text - The text.
 * @param {number} [ttl] - Its lifetime, in seconds.
 * @returns {object} The content.
 */
const messageContent = (text, ttl = 30) => ({
  ttl_seconds: ttl,
  components: [{ type: 'text', variant: 'body', text }],
});

/**
 * @description The feed cycle of a widget setting (A by default).
 * @param {object} [settings] - The settings.
 * @returns {number} 1 to 4.
 */
function feedCycleOf(settings) {
  const letter = String(settings?.feed_cycle ?? 'A').toUpperCase();
  const found = Object.entries(FEED_CYCLES).find(([, value]) => value === letter);
  return found ? Number(found[0]) : 1;
}

/**
 * @description The output filter of a widget setting.
 * @param {object} [settings] - The settings.
 * @returns {string} all, manual or on.
 */
const filterOf = (settings) =>
  OUTPUT_FILTERS.includes(settings?.filter) ? settings.filter : 'all';

/**
 * @description The probe tiles.
 * @param {object} model - The Apex.
 * @returns {object[]} Value components.
 */
function probeTiles(model) {
  const tiles = [];
  for (const spec of TILE_TYPES) {
    if (tiles.length >= MAX_TILES) break;
    const input = model.status.inputs.find(
      (candidate) => candidate.type.toLowerCase() === spec.type && candidate.value !== null,
    );
    if (!input) continue;
    let unit = spec.unit;
    if (spec.type === 'temp') unit = scaleOf(input, model.units) === 'fahrenheit' ? '°F' : '°C';
    tiles.push({
      type: 'value',
      label: input.name.slice(0, 24),
      value: Math.round(input.value * 10 ** spec.digits) / 10 ** spec.digits,
      ...(unit ? { unit } : {}),
      icon: spec.icon,
      color: WIDGET_COLORS.PRIMARY,
    });
  }
  return tiles;
}

/**
 * @description The aquarium widget.
 * @param {object} options - Options.
 * @param {object|null} options.model - The Apex (null before the first reading).
 * @param {boolean} options.connected - The last reading worked.
 * @param {boolean} options.allowControl - Commands allowed.
 * @param {object} [options.settings] - `{ feed_cycle }`.
 * @param {string} options.language - The language.
 * @param {number} options.now - Now, in ms.
 * @returns {object} The content.
 */
function buildAquariumWidget({ model, connected, allowControl, settings, language, now }) {
  if (!model) return messageContent(t('widgetNoApex', language));
  const components = [];
  if (!connected)
    components.push({ type: 'text', variant: 'body', text: t('widgetOffline', language) });
  const tiles = probeTiles(model);
  components.push(...tiles);
  const rows = [];
  const { feed } = model.status;
  rows.push(
    feed.cycle
      ? {
          label: t('rowFeed', language),
          value: (feed.remaining
            ? t('feedRunningFor', language, {
                cycle: feed.letter,
                minutes: Math.max(1, Math.ceil(feed.remaining / 60)),
              })
            : t('feedRunning', language, { cycle: feed.letter })
          ).slice(0, 40),
          icon: 'clock',
          color: WIDGET_COLORS.WARNING,
        }
      : {
          label: t('rowFeed', language),
          value: t('feedNone', language),
          color: WIDGET_COLORS.NEUTRAL,
        },
  );
  const alarms = model.status.outputs.filter(
    (output) => isAlarmOutput(output) && outputMeaning(output.state).on,
  );
  rows.push(
    alarms.length > 0
      ? {
          label: t('rowAlarm', language),
          value: alarms
            .map((output) => output.name)
            .join(', ')
            .slice(0, 40),
          icon: 'alert-triangle',
          color: WIDGET_COLORS.DANGER,
        }
      : {
          label: t('rowAlarm', language),
          value: t('alarmNone', language),
          color: WIDGET_COLORS.SUCCESS,
        },
  );
  rows.push({
    label: apexName(model.status.system).slice(0, 30),
    value: (connected ? ago(model.readAt, now, language) : t('apexUnreachable', language)).slice(
      0,
      40,
    ),
    color: connected ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.DANGER,
  });
  components.push({ type: 'status', items: rows });
  if (tiles.length === 0) {
    components.push({ type: 'text', variant: 'caption', text: t('widgetNoProbe', language) });
  }
  if (allowControl && connected) {
    if (feed.cycle) {
      components.push({
        type: 'button',
        label: t('buttonCancelFeed', language),
        icon: 'x',
        style: 'danger',
        action: { key: WIDGET_ACTIONS.CANCEL_FEED },
      });
    } else {
      const cycle = feedCycleOf(settings);
      components.push({
        type: 'button',
        label: t('buttonFeed', language, { cycle: FEED_CYCLES[cycle] }),
        icon: 'play',
        style: 'primary',
        action: { key: WIDGET_ACTIONS.FEED, params: { cycle } },
      });
    }
  }
  return { ttl_seconds: TTL.AQUARIUM, components };
}

/**
 * @description The outputs widget.
 * @param {object} options - Options.
 * @param {object|null} options.model - The Apex.
 * @param {boolean} options.connected - The last reading worked.
 * @param {object} [options.settings] - `{ filter }`.
 * @param {string} options.language - The language.
 * @returns {object} The content.
 */
function buildOutputsWidget({ model, connected, settings, language }) {
  if (!model) return messageContent(t('widgetNoApex', language));
  const filter = filterOf(settings);
  const outputs = model.status.outputs
    .map((output) => ({ output, meaning: outputMeaning(output.state) }))
    .filter(({ meaning }) => meaning.mode !== null)
    .filter(({ meaning }) =>
      filter === 'manual' ? meaning.mode !== 'auto' : filter === 'on' ? meaning.on : true,
    );
  const components = [];
  if (!connected)
    components.push({ type: 'text', variant: 'body', text: t('widgetOffline', language) });
  if (outputs.length === 0) {
    components.push({ type: 'text', variant: 'body', text: t(`noOutputs_${filter}`, language) });
    return { ttl_seconds: TTL.OUTPUTS, components };
  }
  components.push({
    type: 'status',
    items: outputs.slice(0, MAX_ROWS).map(({ output, meaning }) => ({
      label: output.name.slice(0, 30),
      value: t(`output_${meaning.on ? 'on' : 'off'}_${meaning.mode}`, language).slice(0, 40),
      color:
        meaning.mode !== 'auto'
          ? WIDGET_COLORS.WARNING
          : meaning.on
            ? WIDGET_COLORS.SUCCESS
            : WIDGET_COLORS.NEUTRAL,
    })),
  });
  if (outputs.length > MAX_ROWS) {
    components.push({
      type: 'text',
      variant: 'caption',
      text: t('moreOutputs', language, { count: outputs.length - MAX_ROWS }),
    });
  }
  return { ttl_seconds: TTL.OUTPUTS, components };
}

export {
  WIDGETS,
  WIDGET_ACTIONS,
  OUTPUT_FILTERS,
  TTL,
  feedCycleOf,
  filterOf,
  buildAquariumWidget,
  buildOutputsWidget,
};
