// A made-up Neptune Apex for the tests: a real HTTP server on 127.0.0.1 that
// answers like the web server of an Apex (status.json, the REST session,
// outputs, feed cycles, the Classic status form). The values are invented
// (a reef tank with a Trident and an EB832); the shapes follow the Apex as
// described in src/apex-api.js. No network beyond 127.0.0.1.

import { createServer } from 'node:http';

const SERIAL = 'AC5:4F21A';
const POWER = { failed: 1764900000, restored: 1764900420 };

/**
 * @description A fresh status (the `istat` of status.json).
 * @returns {object} The status.
 */
function makeStatus() {
  return {
    hostname: 'reef',
    software: '5.12_8C25',
    hardware: '1.0',
    serial: SERIAL,
    type: 'AC5',
    timezone: '1.00',
    date: 1796457600,
    feed: { name: 0, active: 0 },
    power: { ...POWER },
    inputs: [
      { did: 'base_Temp', type: 'Temp', name: 'Tmp', value: 25.6 },
      { did: 'base_pH', type: 'pH', name: 'pH', value: 8.12 },
      { did: 'base_Cond', type: 'Cond', name: 'Salt', value: 35.1 },
      { did: 'base_ORP', type: 'ORP', name: 'ORP', value: 382 },
      { did: 'base_I1', type: 'digital', name: 'Leak', value: 0 },
      { did: 'base_I2', type: 'digital', name: 'Float', value: 200 },
      { did: '3_0', type: 'Amps', name: 'Amp_3', value: 1.24 },
      { did: '3_1W', type: 'pwr', name: 'Return_3_1W', value: 38 },
      { did: '5_0', type: 'alk', name: 'Alkx5', value: 8.41 },
      { did: '5_1', type: 'ca', name: 'Cax5', value: 431 },
      { did: '5_2', type: 'mg', name: 'Mgx5', value: 1320 },
    ],
    outputs: [
      {
        status: ['AON', '', 'OK', ''],
        name: 'Return_3_1',
        gid: '',
        type: 'outlet',
        ID: 8,
        did: '3_1',
      },
      {
        status: ['AOF', '', 'OK', ''],
        name: 'Heater_3_2',
        gid: '',
        type: 'outlet',
        ID: 9,
        did: '3_2',
      },
      {
        status: ['ON', '', 'OK', ''],
        name: 'Skimmer_3_3',
        gid: '',
        type: 'outlet',
        ID: 10,
        did: '3_3',
      },
      {
        status: ['TBL', '', 'OK', ''],
        name: 'Light_3_4',
        gid: '',
        type: 'outlet',
        ID: 11,
        did: '3_4',
      },
      {
        status: ['PF1', '', 'OK', ''],
        name: 'VarSpd1_I1',
        gid: '',
        type: 'variable',
        ID: 0,
        did: 'base_Var1',
      },
      {
        status: ['AOF', '', 'OK', ''],
        name: 'SndAlm_I6',
        gid: '',
        type: 'alert',
        ID: 4,
        did: 'base_Alarm',
      },
    ],
  };
}

/**
 * @description The /rest/config of the made-up Apex (the probes part).
 * @param {string} range - "Faren" or "Celsius".
 * @returns {object} The config.
 */
const makeConfig = (range = 'Celsius') => ({
  iconf: [
    { did: 'base_Temp', type: 'Temp', name: 'Tmp', extra: { range } },
    { did: 'base_pH', type: 'pH', name: 'pH', extra: {} },
  ],
  nconf: { user: 'admin', password: 'secret-of-the-apex' },
});

/**
 * @description Start a made-up Apex.
 * @param {object} [options] - Options.
 * @param {boolean} [options.classic] - An Apex Classic (no /rest).
 * @param {boolean} [options.basic] - status.json asks for Basic auth.
 * @param {boolean} [options.noStatusJson] - 404 on status.json (REST only).
 * @param {string} [options.password] - The password of the Apex.
 * @param {boolean} [options.sessionInBody] - The session id in the body only.
 * @returns {Promise<object>} `{ address, status, config, requests, close,
 *   setFail(code|null), expireSession(), rateLimit(seconds) }`.
 */
async function startFakeApex({
  classic = false,
  basic = false,
  noStatusJson = false,
  password = '1234',
  sessionInBody = false,
} = {}) {
  const status = makeStatus();
  let config = makeConfig();
  const requests = [];
  const sessions = new Set();
  let fail = null;
  let rateLimitSeconds = 0;
  let counter = 0;
  const basicOk = (req) =>
    req.headers.authorization === `Basic ${Buffer.from(`admin:${password}`).toString('base64')}`;
  const cookieOk = (req) => {
    const match = /connect\.sid=([^;]+)/.exec(req.headers.cookie ?? '');
    return Boolean(match && sessions.has(match[1]));
  };
  const send = (res, code, body, headers = {}) => {
    res.writeHead(code, { 'Content-Type': 'application/json', ...headers });
    res.end(body === undefined ? '' : JSON.stringify(body));
  };

  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      const path = req.url.split('?')[0];
      requests.push({ method: req.method, path, body: raw, headers: req.headers });
      if (fail) return send(res, fail, { error: 'boom' });
      if (path === '/cgi-bin/status.json' && req.method === 'GET') {
        if (noStatusJson) return send(res, 404, undefined);
        if ((basic || classic) && !basicOk(req)) {
          return send(res, 401, undefined, { 'WWW-Authenticate': 'Basic realm="Apex"' });
        }
        return send(res, 200, { istat: status });
      }
      if (path === '/cgi-bin/status.cgi' && req.method === 'POST') {
        if (!basicOk(req)) return send(res, 401, undefined, { 'WWW-Authenticate': 'Basic' });
        const form = new URLSearchParams(raw);
        if (form.get('FeedCycle') === 'Feed') {
          const sel = Number(form.get('FeedSel'));
          status.feed = sel === 5 ? { name: 0, active: 0 } : { name: sel + 1, active: 120 };
        }
        for (const [key, value] of form) {
          const name = key.replace(/_state$/, '');
          const output = status.outputs.find((o) => o.name === name);
          if (output && key.endsWith('_state')) {
            output.status[0] = { 0: 'AON', 1: 'OFF', 2: 'ON' }[value];
          }
        }
        res.writeHead(302, { Location: '/' });
        return res.end();
      }
      if (path.startsWith('/rest/')) {
        if (classic) {
          if (path === '/rest/login') {
            return send(res, 401, undefined, { 'WWW-Authenticate': 'Basic realm="Apex"' });
          }
          return send(res, 404, undefined);
        }
        if (path === '/rest/login' && req.method === 'POST') {
          if (rateLimitSeconds) {
            return send(res, 429, {}, { 'Retry-After': String(rateLimitSeconds) });
          }
          const body = JSON.parse(raw || '{}');
          if (body.login !== 'admin' || body.password !== password) return send(res, 401, {});
          counter += 1;
          const sid = `s${counter}`;
          sessions.add(sid);
          return sessionInBody
            ? send(res, 200, { 'connect.sid': sid })
            : send(res, 200, {}, { 'Set-Cookie': `connect.sid=${sid}; Path=/; HttpOnly` });
        }
        if (!cookieOk(req)) return send(res, 401, {});
        if (path === '/rest/status' && req.method === 'GET') {
          const { hostname, software, hardware, serial, type, feed, power, inputs, outputs } =
            status;
          return send(res, 200, {
            system: { hostname, software, hardware, serial, type },
            feed,
            power,
            inputs,
            outputs,
          });
        }
        if (path === '/rest/config' && req.method === 'GET') return send(res, 200, config);
        const outputMatch = /^\/rest\/status\/outputs\/(.+)$/.exec(path);
        if (outputMatch && req.method === 'PUT') {
          const output = status.outputs.find((o) => o.did === decodeURIComponent(outputMatch[1]));
          if (!output) return send(res, 200, { errorCode: 5, errorMessage: 'Unknown output' });
          const body = JSON.parse(raw);
          output.status[0] = { AUTO: 'AON', ON: 'ON', OFF: 'OFF' }[body.status[0]];
          return send(res, 200, { ...output, errorCode: 0, errorMessage: '' });
        }
        const feedMatch = /^\/rest\/status\/feed\/(\d)$/.exec(path);
        if (feedMatch && req.method === 'PUT') {
          const body = JSON.parse(raw);
          status.feed = body.name ? { name: body.name, active: 180 } : { name: 0, active: 0 };
          return send(res, 200, { ...status.feed, errorCode: 0, errorMessage: '' });
        }
        return send(res, 404, {});
      }
      return send(res, 404, undefined);
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    address: `127.0.0.1:${port}`,
    status,
    get config() {
      return config;
    },
    setConfig(value) {
      config = value;
    },
    requests,
    sessions,
    setFail(code) {
      fail = code;
    },
    expireSession() {
      sessions.clear();
    },
    rateLimit(seconds) {
      rateLimitSeconds = seconds;
    },
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections?.();
        server.close(resolve);
      }),
  };
}

export { SERIAL, POWER, makeStatus, makeConfig, startFakeApex };
