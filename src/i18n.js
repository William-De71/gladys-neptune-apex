// -----------------------------------------------------------------------------
// Texts of the integration, in English, French, German and Spanish (English
// fallback).
//
// The manifest carries its own labels; these are the texts the code writes at
// runtime: feature names and options, widget contents, toasts, messages of
// the Configuration screen. Vocabulary of the Gladys interface (appareil /
// Gerät / dispositivo) and of reef keepers (cycle de nourrissage /
// Fütterungspause / ciclo de alimentación, sonde / Sonde / sonda, prise /
// Steckdose / toma). The Apex labels (Feed A, AUTO, SndAlm…) stay as the Apex
// shows them.
// -----------------------------------------------------------------------------

const LANGUAGES = ['en', 'fr', 'de', 'es'];

const TEXTS = {
  // Feature names and options.
  feature_feed: {
    en: 'Feed cycle',
    fr: 'Cycle de nourrissage',
    de: 'Fütterungspause',
    es: 'Ciclo de alimentación',
  },
  feature_power: { en: 'Power', fr: 'Alimentation', de: 'Strom', es: 'Alimentación' },
  feature_mode: { en: 'Mode', fr: 'Mode', de: 'Modus', es: 'Modo' },
  outputModel: { en: 'output', fr: 'sortie', de: 'Ausgang', es: 'salida' },
  feed_off: { en: 'No feed', fr: 'Aucun', de: 'Keine', es: 'Ninguno' },
  feed_A: { en: 'Feed A', fr: 'Feed A', de: 'Feed A', es: 'Feed A' },
  feed_B: { en: 'Feed B', fr: 'Feed B', de: 'Feed B', es: 'Feed B' },
  feed_C: { en: 'Feed C', fr: 'Feed C', de: 'Feed C', es: 'Feed C' },
  feed_D: { en: 'Feed D', fr: 'Feed D', de: 'Feed D', es: 'Feed D' },
  mode_auto: {
    en: 'Auto (program)',
    fr: 'Auto (programme)',
    de: 'Auto (Programm)',
    es: 'Auto (programa)',
  },
  mode_on: { en: 'Forced on', fr: 'Forcée allumée', de: 'Erzwungen an', es: 'Forzada encendida' },
  mode_off: { en: 'Forced off', fr: 'Forcée éteinte', de: 'Erzwungen aus', es: 'Forzada apagada' },

  // Widgets.
  widgetNoApex: {
    en: 'No Apex read yet. Type its address in the configuration of the integration.',
    fr: 'Aucun Apex lu pour l’instant. Saisissez son adresse dans la configuration de l’intégration.',
    de: 'Noch kein Apex gelesen. Gib seine Adresse in der Konfiguration der Integration ein.',
    es: 'Todavía no se ha leído ningún Apex. Escriba su dirección en la configuración de la integración.',
  },
  widgetOffline: {
    en: 'The Apex does not answer: these are its last readings.',
    fr: 'L’Apex ne répond pas : voici ses dernières mesures.',
    de: 'Der Apex antwortet nicht: Das sind seine letzten Messwerte.',
    es: 'El Apex no responde: estas son sus últimas medidas.',
  },
  widgetNoProbe: {
    en: 'No probe reading on this Apex.',
    fr: 'Aucune mesure de sonde sur cet Apex.',
    de: 'Keine Sondenmesswerte auf diesem Apex.',
    es: 'Ninguna medida de sonda en este Apex.',
  },
  rowFeed: { en: 'Feeding', fr: 'Nourrissage', de: 'Fütterung', es: 'Alimentación' },
  rowAlarm: { en: 'Alarms', fr: 'Alarmes', de: 'Alarme', es: 'Alarmas' },
  feedNone: { en: 'None', fr: 'Aucun', de: 'Keine', es: 'Ninguno' },
  feedRunning: {
    en: 'Feed {cycle} running',
    fr: 'Feed {cycle} en cours',
    de: 'Feed {cycle} läuft',
    es: 'Feed {cycle} en curso',
  },
  feedRunningFor: {
    en: 'Feed {cycle}, {minutes} min left',
    fr: 'Feed {cycle}, encore {minutes} min',
    de: 'Feed {cycle}, noch {minutes} Min.',
    es: 'Feed {cycle}, quedan {minutes} min',
  },
  alarmNone: { en: 'None', fr: 'Aucune', de: 'Keine', es: 'Ninguna' },
  apexUnreachable: {
    en: 'Unreachable',
    fr: 'Injoignable',
    de: 'Nicht erreichbar',
    es: 'Inaccesible',
  },
  buttonFeed: { en: 'Feed {cycle}', fr: 'Feed {cycle}', de: 'Feed {cycle}', es: 'Feed {cycle}' },
  buttonCancelFeed: {
    en: 'Cancel feeding',
    fr: 'Arrêter le nourrissage',
    de: 'Fütterung beenden',
    es: 'Cancelar alimentación',
  },
  output_on_auto: {
    en: 'On · auto',
    fr: 'Allumée · auto',
    de: 'An · Auto',
    es: 'Encendida · auto',
  },
  output_off_auto: {
    en: 'Off · auto',
    fr: 'Éteinte · auto',
    de: 'Aus · Auto',
    es: 'Apagada · auto',
  },
  output_on_on: {
    en: 'On · forced',
    fr: 'Allumée · forcée',
    de: 'An · erzwungen',
    es: 'Encendida · forzada',
  },
  output_off_off: {
    en: 'Off · forced',
    fr: 'Éteinte · forcée',
    de: 'Aus · erzwungen',
    es: 'Apagada · forzada',
  },
  noOutputs_all: {
    en: 'This Apex has no output.',
    fr: 'Cet Apex n’a aucune sortie.',
    de: 'Dieser Apex hat keinen Ausgang.',
    es: 'Este Apex no tiene ninguna salida.',
  },
  noOutputs_manual: {
    en: 'Every output follows its program.',
    fr: 'Toutes les sorties suivent leur programme.',
    de: 'Alle Ausgänge folgen ihrem Programm.',
    es: 'Todas las salidas siguen su programa.',
  },
  noOutputs_on: {
    en: 'No output is on.',
    fr: 'Aucune sortie n’est allumée.',
    de: 'Kein Ausgang ist an.',
    es: 'Ninguna salida está encendida.',
  },
  moreOutputs: {
    en: '{count} more outputs not shown.',
    fr: '{count} autres sorties non affichées.',
    de: '{count} weitere Ausgänge nicht angezeigt.',
    es: '{count} salidas más no mostradas.',
  },

  // Toasts.
  toastFeed: {
    en: 'Feed {cycle} started on the Apex.',
    fr: 'Feed {cycle} lancé sur l’Apex.',
    de: 'Feed {cycle} auf dem Apex gestartet.',
    es: 'Feed {cycle} iniciado en el Apex.',
  },
  toastCancelFeed: {
    en: 'Feeding stopped on the Apex.',
    fr: 'Nourrissage arrêté sur l’Apex.',
    de: 'Fütterung auf dem Apex beendet.',
    es: 'Alimentación detenida en el Apex.',
  },
  toastControlOff: {
    en: 'Commands are off: turn on "Allow commands" in the configuration.',
    fr: 'Les commandes sont désactivées : activez « Autoriser les commandes » dans la configuration.',
    de: 'Befehle sind aus: Aktiviere „Befehle erlauben“ in der Konfiguration.',
    es: 'Las órdenes están desactivadas: active «Permitir órdenes» en la configuración.',
  },
  toastFailed: {
    en: 'The Apex refused: {error}',
    fr: 'L’Apex a refusé : {error}',
    de: 'Der Apex hat abgelehnt: {error}',
    es: 'El Apex se negó: {error}',
  },

  // Configuration screen.
  statusNoAddress: {
    en: 'Type the address of the Apex in the configuration.',
    fr: 'Saisissez l’adresse de l’Apex dans la configuration.',
    de: 'Gib die Adresse des Apex in der Konfiguration ein.',
    es: 'Escriba la dirección del Apex en la configuración.',
  },
  statusOk: {
    en: '{apex} read: {inputs} readings, {outputs} outputs.',
    fr: '{apex} lu : {inputs} mesures, {outputs} sorties.',
    de: '{apex} gelesen: {inputs} Messwerte, {outputs} Ausgänge.',
    es: '{apex} leído: {inputs} medidas, {outputs} salidas.',
  },
  statusConnecting: {
    en: 'Reading the Apex at {address}…',
    fr: 'Lecture de l’Apex à {address}…',
    de: 'Lese den Apex unter {address}…',
    es: 'Leyendo el Apex en {address}…',
  },
  statusUnreachable: {
    en: 'The Apex at {address} does not answer: {error}',
    fr: 'L’Apex à {address} ne répond pas : {error}',
    de: 'Der Apex unter {address} antwortet nicht: {error}',
    es: 'El Apex en {address} no responde: {error}',
  },
  statusAuth: {
    en: 'The Apex at {address} refused the user name or the password.',
    fr: 'L’Apex à {address} a refusé l’identifiant ou le mot de passe.',
    de: 'Der Apex unter {address} hat Benutzername oder Passwort abgelehnt.',
    es: 'El Apex en {address} rechazó el usuario o la contraseña.',
  },
  testRead: {
    en: 'Status read at {address} ({source}): {apex}, firmware {software}, {inputs} readings, {outputs} outputs.',
    fr: 'Statut lu à {address} ({source}) : {apex}, firmware {software}, {inputs} mesures, {outputs} sorties.',
    de: 'Status gelesen unter {address} ({source}): {apex}, Firmware {software}, {inputs} Messwerte, {outputs} Ausgänge.',
    es: 'Estado leído en {address} ({source}): {apex}, firmware {software}, {inputs} medidas, {outputs} salidas.',
  },
  testLoginOk: {
    en: 'Login accepted ({kind}): commands possible.',
    fr: 'Connexion acceptée ({kind}) : commandes possibles.',
    de: 'Anmeldung angenommen ({kind}): Befehle möglich.',
    es: 'Inicio de sesión aceptado ({kind}): órdenes posibles.',
  },
  testLoginFailed: {
    en: 'Login refused: {error}',
    fr: 'Connexion refusée : {error}',
    de: 'Anmeldung abgelehnt: {error}',
    es: 'Inicio de sesión rechazado: {error}',
  },
  testNoPassword: {
    en: 'No password: readings only, no commands.',
    fr: 'Pas de mot de passe : mesures seulement, sans commandes.',
    de: 'Kein Passwort: nur Messwerte, keine Befehle.',
    es: 'Sin contraseña: solo medidas, sin órdenes.',
  },
  testControl: {
    en: 'Commands from Gladys: {state}.',
    fr: 'Commandes depuis Gladys : {state}.',
    de: 'Befehle aus Gladys: {state}.',
    es: 'Órdenes desde Gladys: {state}.',
  },
  allowed: { en: 'allowed', fr: 'autorisées', de: 'erlaubt', es: 'permitidas' },
  forbidden: {
    en: 'off ("Allow commands")',
    fr: 'désactivées (« Autoriser les commandes »)',
    de: 'aus („Befehle erlauben“)',
    es: 'desactivadas («Permitir órdenes»)',
  },

  // Times.
  never: { en: 'never', fr: 'jamais', de: 'nie', es: 'nunca' },
  justNow: { en: 'just now', fr: "à l'instant", de: 'gerade eben', es: 'ahora mismo' },
  minutesAgo: { en: '{n} min ago', fr: 'il y a {n} min', de: 'vor {n} Min.', es: 'hace {n} min' },
  hoursAgo: { en: '{n} h ago', fr: 'il y a {n} h', de: 'vor {n} Std.', es: 'hace {n} h' },
  daysAgo: { en: '{n} d ago', fr: 'il y a {n} j', de: 'vor {n} T.', es: 'hace {n} d' },
};

/**
 * @description Whether a value is one of the languages of the integration.
 * @param {unknown} language - The value.
 * @returns {boolean} A language.
 */
const isLanguage = (language) => LANGUAGES.includes(language);

/**
 * @description A text in a language (English fallback), with its
 * substitutions.
 * @param {string} key - The TEXTS key.
 * @param {string} language - The language.
 * @param {object} [values] - The substitutions.
 * @returns {string} The text.
 * @example
 * t('minutesAgo', 'fr', { n: 3 }); // -> 'il y a 3 min'
 */
function t(key, language, values = {}) {
  const entry = TEXTS[key];
  if (!entry) return key;
  const template = entry[language] ?? entry.en;
  return template.replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ''));
}

/**
 * @description The text in every language, for a multi-language message.
 * @param {string|Function} key - The TEXTS key, or `(language) => string`.
 * @param {object} [values] - The substitutions.
 * @returns {{ en: string, fr: string, de: string, es: string }} The message.
 */
function all(key, values = {}) {
  return Object.fromEntries(
    LANGUAGES.map((language) => [
      language,
      typeof key === 'function' ? key(language) : t(key, language, values),
    ]),
  );
}

const locale = (language) => (isLanguage(language) ? language : 'en');

/**
 * @description A number written in a language ("20,5", "20.5").
 * @param {number} n - The number.
 * @param {string} language - The language.
 * @param {number} [digits] - The fraction digits at most.
 * @returns {string} The text.
 */
const formatNumber = (n, language, digits = 1) =>
  new Intl.NumberFormat(locale(language), { maximumFractionDigits: digits }).format(n);

/**
 * @description How long ago an instant was: "just now", "12 min ago".
 * @param {number|null} at - The instant, in ms (null: never).
 * @param {number} now - Now, in ms.
 * @param {string} language - The language.
 * @returns {string} The text.
 */
function ago(at, now, language) {
  if (!at) return t('never', language);
  const minutes = Math.floor((now - at) / 60000);
  if (minutes < 1) return t('justNow', language);
  if (minutes < 60) return t('minutesAgo', language, { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return t('hoursAgo', language, { n: hours });
  return t('daysAgo', language, { n: Math.floor(hours / 24) });
}

export { LANGUAGES, TEXTS, isLanguage, t, all, formatNumber, ago };
