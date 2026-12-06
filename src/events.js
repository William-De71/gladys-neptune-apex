// -----------------------------------------------------------------------------
// Scene triggers and actions of the Apex integration.
//
// Triggers (one event per transition between two readings, never in answer
// to a command Gladys sent itself: the feed and the outputs it changes are
// marked for a while, see app.js):
//   - feed_changed        a feed cycle starts or ends (A to D), from the Apex
//                         display, its app or its programs;
//   - alarm_changed       an alert output of the Apex (SndAlm, SndWrn,
//                         EmailAlm…) turns on or off: the Apex raised an
//                         alarm, from its own programs;
//   - power_restored      the Apex reports a new power failure, once the power
//                         is back (failure time, return time, minutes);
//   - connection_changed  the Apex stops answering (lost, after a grace
//                         delay) or answers again (back).
// A probe reading is a state (features of the controller): device-value
// scenes compare it already.
//
// Actions: start a feed cycle, cancel it, set the mode of an output. The
// keys, fields, options, variables and outputs are forever.
// -----------------------------------------------------------------------------

const TRIGGERS = {
  FEED_CHANGED: 'feed_changed',
  ALARM_CHANGED: 'alarm_changed',
  POWER_RESTORED: 'power_restored',
  CONNECTION_CHANGED: 'connection_changed',
};
const SCENE_ACTIONS = {
  START_FEED: 'start_feed',
  CANCEL_FEED: 'cancel_feed',
  SET_OUTPUT_MODE: 'set_output_mode',
};
const FEED_EVENTS = { STARTED: 'started', ENDED: 'ended' };
const ALARM_STATES = { ON: 'on', OFF: 'off' };
const CONNECTION = { LOST: 'lost', BACK: 'back' };

const clip = (value, max) => String(value ?? '').slice(0, max);

/**
 * @description An ISO time from a Unix time of the Apex.
 * @param {number|null} seconds - Unix time.
 * @returns {string} ISO 8601, '' when unknown.
 */
const isoOf = (seconds) =>
  Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000).toISOString() : '';

/**
 * @description The data of power_restored.
 * @param {{failed: number|null, restored: number|null}} power - The status.
 * @returns {object} Flat scalar data.
 */
function powerData(power) {
  const minutes =
    Number.isFinite(power.failed) &&
    Number.isFinite(power.restored) &&
    power.restored >= power.failed
      ? Math.round((power.restored - power.failed) / 6) / 10
      : null;
  return {
    failed_at: isoOf(power.failed),
    restored_at: isoOf(power.restored),
    outage_minutes: minutes,
  };
}

export { TRIGGERS, SCENE_ACTIONS, FEED_EVENTS, ALARM_STATES, CONNECTION, clip, isoOf, powerData };
