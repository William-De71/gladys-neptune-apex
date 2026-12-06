// -----------------------------------------------------------------------------
// Configuration of the Apex integration.
//
// Fields of the config_schema:
//   - `address`           IP address or name of the Apex (port allowed:
//                         "192.168.1.30:8080");
//   - `username`          login of the Apex (admin by default);
//   - `password`          its password: optional for the readings (most Apex
//                         serve their status without one), needed for the
//                         commands and to read the temperature scale;
//   - `allow_control`     let Gladys change outputs and feed cycles (an
//                         aquarium is alive: off by default);
//   - `refresh_seconds`   how often the status is read (10 to 300 s, 30);
//   - `temperature_unit`  auto (the Apex says it), celsius or fahrenheit;
//   - `language`          language of the texts Gladys does not ask for in a
//                         language (feature names, options): `auto` follows
//                         the last widget request, guessed from the timezone
//                         first.
//
// Internal key, outside the config_schema (stored with setConfig):
//   - `last_language`     language of the last widget request.
// -----------------------------------------------------------------------------

import { isLanguage } from './i18n.js';
import { cleanAddress } from './apex-api.js';

const AUTO_LANGUAGE = 'auto';
const INTERNAL_KEYS = { language: 'last_language' };
const REFRESH = { DEFAULT: 30, MIN: 15, MAX: 300 };
const TEMPERATURE_UNITS = ['auto', 'celsius', 'fahrenheit'];

/**
 * @description Normalize the raw config object from the host API.
 * @param {object} [rawConfig] - The raw config values.
 * @returns {{ address: string, username: string, password: string,
 *   allowControl: boolean, refreshMs: number, temperatureUnit: string,
 *   language: string }} The config.
 */
function normalizeConfig(rawConfig = {}) {
  const config = rawConfig ?? {};
  const refresh = Number(config.refresh_seconds);
  return {
    address: cleanAddress(config.address),
    username: String(config.username ?? '').trim() || 'admin',
    password: String(config.password ?? ''),
    allowControl: config.allow_control === true,
    refreshMs:
      (Number.isFinite(refresh) && refresh >= REFRESH.MIN && refresh <= REFRESH.MAX
        ? Math.round(refresh)
        : REFRESH.DEFAULT) * 1000,
    temperatureUnit: TEMPERATURE_UNITS.includes(config.temperature_unit)
      ? config.temperature_unit
      : 'auto',
    language: isLanguage(config.language) ? config.language : AUTO_LANGUAGE,
  };
}

// Timezones of the countries speaking one of the languages of the
// integration; any other one is English. A guess for the first devices only:
// the first widget shown gives the real language.
const TIMEZONE_LANGUAGES = {
  fr: [
    'Europe/Paris',
    'Europe/Monaco',
    'Europe/Brussels',
    'Europe/Luxembourg',
    'Indian/Reunion',
    'Indian/Mayotte',
    'America/Guadeloupe',
    'America/Martinique',
    'America/Cayenne',
    'America/Miquelon',
    'Pacific/Noumea',
    'Pacific/Tahiti',
    'America/Montreal',
    'Africa/Abidjan',
    'Africa/Dakar',
    'Africa/Casablanca',
    'Africa/Algiers',
    'Africa/Tunis',
  ],
  de: ['Europe/Berlin', 'Europe/Busingen', 'Europe/Vienna', 'Europe/Zurich', 'Europe/Vaduz'],
  es: [
    'Europe/Madrid',
    'Atlantic/Canary',
    'Africa/Ceuta',
    'America/Mexico_City',
    'America/Bogota',
    'America/Lima',
    'America/Santiago',
    'America/Caracas',
    'America/Montevideo',
    'America/Asuncion',
    'America/La_Paz',
    'America/Guayaquil',
    'America/Havana',
    'America/Panama',
    'America/Costa_Rica',
    'America/Guatemala',
    'America/Santo_Domingo',
    'America/Puerto_Rico',
  ],
};

/**
 * @description The language guessed from a timezone, before any widget.
 * @param {string} timezone - IANA timezone of Gladys.
 * @returns {string} en, fr, de or es.
 * @example
 * guessLanguage('Europe/Paris'); // -> 'fr'
 */
function guessLanguage(timezone) {
  const zone = String(timezone ?? '');
  if (zone.startsWith('America/Argentina/')) return 'es';
  const found = Object.entries(TIMEZONE_LANGUAGES).find(([, zones]) => zones.includes(zone));
  return found ? found[0] : 'en';
}

/**
 * @description The stored language of the last widget request.
 * @param {object} [rawConfig] - The raw config values.
 * @param {string|null} fallback - The language when nothing valid is stored.
 * @returns {string|null} The language.
 */
function readLanguage(rawConfig, fallback) {
  const language = (rawConfig ?? {})[INTERNAL_KEYS.language];
  return isLanguage(language) ? language : fallback;
}

/**
 * @description The timezone of Gladys (TZ, set by the supervisor).
 * @returns {string} IANA timezone.
 */
function resolveTimezone() {
  return process.env.TZ || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

export {
  AUTO_LANGUAGE,
  REFRESH,
  TEMPERATURE_UNITS,
  INTERNAL_KEYS,
  normalizeConfig,
  guessLanguage,
  readLanguage,
  resolveTimezone,
};
