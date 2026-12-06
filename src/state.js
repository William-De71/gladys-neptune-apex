// -----------------------------------------------------------------------------
// What the integration remembers across restarts, in /data/state.json (mode
// 0600, the only writable place of the container):
//   - `powerFailed`: the last power failure of the Apex already announced
//     (Unix time), so a restart of the integration does not announce it again;
//   - `apex`: the Apex last read ({ id, address, name, seenAt }), for the
//     widgets and the Configuration screen before the first reading.
// A missing or unreadable file is an empty state.
// -----------------------------------------------------------------------------

import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const DEFAULT_PATH = '/data/state.json';

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/**
 * @description Create the store.
 * @param {object} [options] - Options.
 * @param {string|null} [options.path] - The file (null: memory only, tests).
 * @param {object} [options.logger] - Logger.
 * @returns {object} The store.
 */
function createState({ path = DEFAULT_PATH, logger = null } = {}) {
  let data = { powerFailed: null, apex: null };
  let dirty = false;

  if (path) {
    try {
      const parsed = JSON.parse(readFileSync(path, 'utf8'));
      data = {
        powerFailed: Number.isFinite(parsed?.powerFailed) ? parsed.powerFailed : null,
        apex: isObject(parsed?.apex) ? parsed.apex : null,
      };
    } catch (err) {
      if (err.code !== 'ENOENT') logger?.warn(`Unreadable ${path}, starting afresh`);
    }
  }

  const set = (key, value) => {
    if (JSON.stringify(data[key]) === JSON.stringify(value)) return;
    data = { ...data, [key]: value };
    dirty = true;
  };

  return {
    /** @returns {number|null} The last power failure announced. */
    powerFailed: () => data.powerFailed,
    /** @param {number|null} value - Unix time. */
    setPowerFailed: (value) => set('powerFailed', value),
    /** @returns {object|null} The Apex last read. */
    apex: () => (data.apex ? { ...data.apex } : null),
    /** @param {object|null} value - `{ id, address, name, seenAt }`. */
    setApex: (value) => set('apex', value),
    /** @description Write the file when something changed (atomically). */
    save() {
      if (!dirty || !path) return;
      try {
        mkdirSync(dirname(path), { recursive: true });
        const temporary = `${path}.tmp`;
        writeFileSync(temporary, JSON.stringify(data), { mode: 0o600 });
        renameSync(temporary, path);
        dirty = false;
      } catch (err) {
        logger?.warn(`Unable to write ${path}: ${err.message}`);
      }
    },
  };
}

export { DEFAULT_PATH, createState };
