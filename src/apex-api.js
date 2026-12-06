// -----------------------------------------------------------------------------
// The HTTP client of a Neptune Apex, on its local web server (plain HTTP).
//
// Readings: `GET /cgi-bin/status.json`, served by every Apex (Classic and AOS
// 5) and usually without a login; when the Apex asks for one (401), the
// request is sent again with HTTP Basic authentication, which is then kept.
// An Apex without status.json (404) is read through `GET /rest/status`.
//
// Commands and settings (AOS 5, "REST"): a session opened by
// `POST /rest/login` (`{ login, password, remember_me }`), whose id comes back
// in the `connect.sid` cookie (or the `connect.sid` field of the body) and is
// sent back as a cookie. A refused session (401 / 403, e.g. after a restart of
// the Apex) logs in again once. A 429 pauses the REST calls for the delay the
// Apex asks (Retry-After, 5 minutes when absent). An Apex Classic (no
// /rest/login, or a Basic challenge on it) is driven through the form of its
// status page (`POST /cgi-bin/status.cgi`, Basic authentication).
//
//   - output mode: `PUT /rest/status/outputs/<did>` with
//     `{ did, status: [AUTO|ON|OFF, '', 'OK', ''], type: 'outlet' }` (the Apex
//     takes `outlet` for any output); Classic: `<name>_state=0|1|2` (0 auto,
//     1 off, 2 on);
//   - feed cycle: `PUT /rest/status/feed/<1-4>` with `{ name, active: 1 }`,
//     cancel with `PUT /rest/status/feed/0` and `{ name: 0, active: 0 }`;
//     Classic: `FeedCycle=Feed&FeedSel=<0-3>`, cancel with `FeedSel=5`;
//   - configuration: `GET /rest/config` (temperature scale of the probes).
//
// The facts come from the behavior of the Apex web interface, as described
// by the open source clients itchannel/apex-ha, roblandry/apex-fusion-home-
// assistant and denov/home-assistant-apex-neptune: no code is copied.
// Requests are sent one at a time per Apex (the controller is small).
// -----------------------------------------------------------------------------

const DEFAULT_TIMEOUT_MS = 10000;
const RATE_LIMIT_MS = 5 * 60 * 1000;
const OUTPUT_MODES = { AUTO: 'AUTO', ON: 'ON', OFF: 'OFF' };
const CLASSIC_OUTPUT_STATES = { AUTO: 0, OFF: 1, ON: 2 };
const CLASSIC_FEED_CANCEL = 5;

/**
 * @description An error of the Apex, with a code the app understands.
 */
class ApexError extends Error {
  /**
   * @param {string} message - The message.
   * @param {string} code - unreachable, auth, rate_limited, no_rest, http,
   *   invalid, refused.
   * @param {object} [extra] - Status, retryAfterMs.
   */
  constructor(message, code, extra = {}) {
    super(message);
    this.name = 'ApexError';
    this.code = code;
    Object.assign(this, extra);
  }
}

/**
 * @description The address typed: trimmed, without scheme nor path, port kept.
 * @param {unknown} value - The raw value.
 * @returns {string} `host` or `host:port`, '' when empty.
 * @example
 * cleanAddress('http://apex.local/'); // -> 'apex.local'
 */
function cleanAddress(value) {
  return String(value ?? '')
    .trim()
    .replace(/^[a-z]+:\/\//i, '')
    .replace(/\/.*$/, '')
    .toLowerCase();
}

/**
 * @description The base URL of an address.
 * @param {string} address - `host`, `host:port` or `[v6]:port`.
 * @returns {string} The URL.
 */
function baseUrl(address) {
  const bare = address.includes(':') && !address.includes('[') && address.split(':').length > 2;
  return `http://${bare ? `[${address}]` : address}`;
}

/**
 * @description The session id of a login answer: cookie first, then body.
 * @param {Response} response - The answer.
 * @param {unknown} body - The parsed body.
 * @returns {string|null} The session id.
 */
function sessionOf(response, body) {
  const cookies =
    typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie()
      : [response.headers.get('set-cookie') ?? ''];
  for (const cookie of cookies) {
    const match = /(?:^|[;,\s])connect\.sid=([^;]+)/.exec(cookie);
    if (match?.[1]) return match[1];
  }
  const fromBody = body && typeof body === 'object' ? body['connect.sid'] : null;
  return typeof fromBody === 'string' && fromBody ? fromBody : null;
}

/**
 * @description The delay a 429 asks for.
 * @param {Response} response - The answer.
 * @returns {number} Milliseconds.
 */
function retryAfterMs(response) {
  const seconds = Number(response.headers.get('retry-after'));
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 3600) * 1000 : RATE_LIMIT_MS;
}

/**
 * @description Create the client of one Apex.
 * @param {object} options - Options.
 * @param {string} options.address - `host` or `host:port`.
 * @param {string} [options.username] - Login (admin by default).
 * @param {string} [options.password] - Password ('' : readings only).
 * @param {string} [options.userAgent] - User-Agent header.
 * @param {number} [options.timeoutMs] - Timeout of a request.
 * @param {Function} [options.fetch] - fetch (tests).
 * @param {Function} [options.now] - `() => ms` (tests).
 * @returns {object} The client.
 */
function createApexClient({
  address,
  username = 'admin',
  password = '',
  userAgent = 'gladys-neptune-apex',
  timeoutMs = DEFAULT_TIMEOUT_MS,
  fetch: fetchImpl = globalThis.fetch,
  now = () => Date.now(),
}) {
  const base = baseUrl(cleanAddress(address));
  const login = String(username || 'admin');
  const secret = String(password ?? '');
  const basic = `Basic ${Buffer.from(`${login}:${secret}`).toString('base64')}`;
  let basicNeeded = false;
  let session = null;
  // null: unknown yet; true: AOS 5 REST; false: Classic (status.cgi).
  let rest = null;
  let pausedUntil = 0;
  let queue = Promise.resolve();

  /**
   * @description One request, timed out, mapped to ApexError when unreachable.
   * @param {string} path - The path.
   * @param {object} [init] - fetch options.
   * @returns {Promise<Response>} The answer.
   */
  async function request(path, init = {}) {
    try {
      return await fetchImpl(`${base}${path}`, {
        ...init,
        headers: { 'User-Agent': userAgent, Accept: 'application/json, */*', ...init.headers },
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'manual',
      });
    } catch (err) {
      const reason = err?.cause?.code ?? err?.name ?? err?.message;
      throw new ApexError(`The Apex does not answer (${reason})`, 'unreachable', { cause: err });
    }
  }

  /**
   * @description The JSON of an answer.
   * @param {Response} response - The answer.
   * @returns {Promise<unknown>} The body.
   */
  async function json(response) {
    const textBody = await response.text();
    if (!textBody.trim()) return {};
    try {
      return JSON.parse(textBody);
    } catch {
      throw new ApexError('The Apex sent something that is not JSON', 'invalid');
    }
  }

  /**
   * @description Run a job after the previous ones (one request at a time).
   * @param {Function} job - `() => Promise`.
   * @returns {Promise<unknown>} Its result.
   */
  function serial(job) {
    const run = queue.then(job, job);
    queue = run.catch(() => {});
    return run;
  }

  // --- Readings -----------------------------------------------------------------

  /**
   * @description GET status.json, with Basic authentication when asked.
   * @returns {Promise<object|null>} The body, null when there is no status.json.
   */
  async function readStatusJson() {
    const path = `/cgi-bin/status.json?_=${Math.floor(now() / 1000)}`;
    let response = await request(path, basicNeeded ? { headers: { Authorization: basic } } : {});
    if (response.status === 401 && !basicNeeded) {
      await response.body?.cancel();
      if (!secret) {
        throw new ApexError('The Apex asks for a password to read its status', 'auth', {
          status: 401,
        });
      }
      basicNeeded = true;
      response = await request(path, { headers: { Authorization: basic } });
    }
    if (response.status === 404) {
      await response.body?.cancel();
      return null;
    }
    if (response.status === 401 || response.status === 403) {
      await response.body?.cancel();
      throw new ApexError('The Apex refused the user name or the password', 'auth', {
        status: response.status,
      });
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new ApexError(`The Apex answered HTTP ${response.status}`, 'http', {
        status: response.status,
      });
    }
    return json(response);
  }

  /**
   * @description The status of the Apex.
   * @returns {Promise<{source: string, body: object}>} The raw status and where
   *   it comes from (status.json or rest).
   */
  function readStatus() {
    return serial(async () => {
      const body = await readStatusJson();
      if (body) return { source: 'status.json', body };
      return { source: 'rest', body: await restRequest('GET', '/rest/status') };
    });
  }

  // --- REST session -------------------------------------------------------------

  /** @description Open a session (POST /rest/login). */
  async function openSession() {
    if (now() < pausedUntil) {
      throw new ApexError('The Apex asked to wait before logging in again', 'rate_limited', {
        retryAfterMs: pausedUntil - now(),
      });
    }
    const response = await request('/rest/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login, password: secret, remember_me: false }),
    });
    if (response.status === 404) {
      await response.body?.cancel();
      rest = false;
      throw new ApexError('This Apex has no REST API (Apex Classic)', 'no_rest', { status: 404 });
    }
    if (response.status === 401 || response.status === 403) {
      const challenge = String(response.headers.get('www-authenticate') ?? '').toLowerCase();
      await response.body?.cancel();
      if (challenge.startsWith('basic')) {
        rest = false;
        throw new ApexError('This Apex has no REST API (Apex Classic)', 'no_rest', {
          status: response.status,
        });
      }
      throw new ApexError('The Apex refused the user name or the password', 'auth', {
        status: response.status,
      });
    }
    if (response.status === 429) {
      const wait = retryAfterMs(response);
      await response.body?.cancel();
      pausedUntil = now() + wait;
      throw new ApexError('The Apex asked to wait before logging in again', 'rate_limited', {
        retryAfterMs: wait,
      });
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new ApexError(`The Apex answered HTTP ${response.status} to the login`, 'http', {
        status: response.status,
      });
    }
    const body = await json(response).catch(() => ({}));
    const id = sessionOf(response, body);
    if (!id) throw new ApexError('The Apex opened no session', 'auth');
    rest = true;
    session = id;
  }

  /**
   * @description One REST request with the session; logs in again once.
   * @param {string} method - GET or PUT.
   * @param {string} path - The path.
   * @param {object} [payload] - The JSON body.
   * @returns {Promise<object>} The answer.
   */
  async function restRequest(method, path, payload) {
    if (!secret) {
      throw new ApexError('A password is needed to send commands to the Apex', 'auth');
    }
    if (rest === false) throw new ApexError('This Apex has no REST API', 'no_rest');
    if (!session) await openSession();
    const send = () =>
      request(path, {
        method,
        headers: {
          Cookie: `connect.sid=${session}`,
          ...(payload ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(payload ? { body: JSON.stringify(payload) } : {}),
      });
    let response = await send();
    if (response.status === 401 || response.status === 403) {
      await response.body?.cancel();
      session = null;
      await openSession();
      response = await send();
    }
    if (response.status === 401 || response.status === 403) {
      await response.body?.cancel();
      session = null;
      throw new ApexError('The Apex refused the request after a new login', 'auth', {
        status: response.status,
      });
    }
    if (response.status === 429) {
      const wait = retryAfterMs(response);
      await response.body?.cancel();
      pausedUntil = now() + wait;
      throw new ApexError('The Apex asked to wait', 'rate_limited', { retryAfterMs: wait });
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new ApexError(`The Apex answered HTTP ${response.status}`, 'http', {
        status: response.status,
      });
    }
    const body = await json(response);
    if (body && typeof body === 'object' && body.errorCode) {
      throw new ApexError(
        `The Apex refused: ${String(body.errorMessage || body.errorCode).slice(0, 120)}`,
        'refused',
      );
    }
    return body && typeof body === 'object' ? body : {};
  }

  /**
   * @description Post the form of the Classic status page.
   * @param {string} form - The urlencoded body.
   */
  async function classicPost(form) {
    if (!secret) {
      throw new ApexError('A password is needed to send commands to the Apex', 'auth');
    }
    const response = await request('/cgi-bin/status.cgi', {
      method: 'POST',
      headers: { Authorization: basic, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form,
    });
    await response.body?.cancel();
    if (response.status === 401 || response.status === 403) {
      throw new ApexError('The Apex refused the user name or the password', 'auth', {
        status: response.status,
      });
    }
    if (!response.ok && response.status !== 302 && response.status !== 303) {
      throw new ApexError(`The Apex answered HTTP ${response.status}`, 'http', {
        status: response.status,
      });
    }
  }

  /**
   * @description Run a command through REST, or the Classic form.
   * @param {Function} viaRest - `() => Promise` (REST).
   * @param {string} form - The Classic form.
   * @returns {Promise<void>} Done.
   */
  function command(viaRest, form) {
    return serial(async () => {
      if (rest !== false) {
        try {
          await viaRest();
          return;
        } catch (err) {
          if (!(err instanceof ApexError) || err.code !== 'no_rest') throw err;
        }
      }
      await classicPost(form);
    });
  }

  return {
    readStatus,
    /**
     * @description The configuration (REST only), null on an Apex Classic.
     * @returns {Promise<object|null>} /rest/config.
     */
    readConfig() {
      return serial(async () => {
        try {
          return await restRequest('GET', '/rest/config');
        } catch (err) {
          if (err instanceof ApexError && err.code === 'no_rest') return null;
          throw err;
        }
      });
    },
    /**
     * @description Set the mode of an output.
     * @param {{did: string, name: string}} output - The output.
     * @param {string} mode - AUTO, ON or OFF.
     * @returns {Promise<void>} Done.
     */
    setOutput(output, mode) {
      if (!Object.values(OUTPUT_MODES).includes(mode)) {
        return Promise.reject(new Error(`Unknown output mode ${mode}`));
      }
      return command(
        () =>
          restRequest('PUT', `/rest/status/outputs/${encodeURIComponent(output.did)}`, {
            did: output.did,
            status: [mode, '', 'OK', ''],
            type: 'outlet',
          }),
        `${encodeURIComponent(output.name)}_state=${CLASSIC_OUTPUT_STATES[mode]}&noResponse=1`,
      );
    },
    /**
     * @description Start a feed cycle.
     * @param {number} cycle - 1 to 4 (A to D).
     * @returns {Promise<void>} Done.
     */
    startFeed(cycle) {
      if (![1, 2, 3, 4].includes(cycle)) {
        return Promise.reject(new Error(`A feed cycle is 1 to 4, not ${cycle}`));
      }
      return command(
        () => restRequest('PUT', `/rest/status/feed/${cycle}`, { name: cycle, active: 1 }),
        `FeedCycle=Feed&FeedSel=${cycle - 1}&noResponse=1`,
      );
    },
    /** @returns {Promise<void>} Cancel the running feed cycle. */
    cancelFeed() {
      return command(
        () => restRequest('PUT', '/rest/status/feed/0', { name: 0, active: 0 }),
        `FeedCycle=Feed&FeedSel=${CLASSIC_FEED_CANCEL}&noResponse=1`,
      );
    },
    /** @returns {string|null} 'rest', 'classic' or null (not known yet). */
    kind: () => (rest === null ? null : rest ? 'rest' : 'classic'),
    /** @returns {string} The base URL. */
    url: () => base,
  };
}

export { ApexError, OUTPUT_MODES, DEFAULT_TIMEOUT_MS, cleanAddress, createApexClient };
