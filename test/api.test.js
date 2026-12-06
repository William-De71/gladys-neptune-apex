// The real HTTP client against a made-up Apex on 127.0.0.1
// (test/helpers/apex.js): readings with and without a password, the REST
// session (cookie or body, expired, 429), the commands, an Apex Classic.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApexClient, cleanAddress, ApexError } from '../src/apex-api.js';
import { startFakeApex } from './helpers/apex.js';

test('cleanAddress keeps the host and the port, drops the scheme and the path', () => {
  assert.equal(cleanAddress(' http://Apex.local/home '), 'apex.local');
  assert.equal(cleanAddress('192.168.1.30:8080'), '192.168.1.30:8080');
  assert.equal(cleanAddress(undefined), '');
});

test('status.json without a password, then REST commands with one', async (t) => {
  const apex = await startFakeApex();
  t.after(() => apex.close());
  const reader = createApexClient({ address: apex.address });
  const { source, body } = await reader.readStatus();
  assert.equal(source, 'status.json');
  assert.equal(body.istat.serial, 'AC5:4F21A');
  assert.equal(apex.requests[0].headers.authorization, undefined, 'no credentials sent');
  await assert.rejects(reader.startFeed(1), (err) => err.code === 'auth');

  const client = createApexClient({ address: apex.address, password: '1234' });
  await client.startFeed(2);
  assert.deepEqual(apex.status.feed, { name: 2, active: 180 });
  await client.setOutput({ did: '3_3', name: 'Skimmer_3_3' }, 'AUTO');
  assert.equal(apex.status.outputs[2].status[0], 'AON');
  await client.cancelFeed();
  assert.deepEqual(apex.status.feed, { name: 0, active: 0 });
  assert.equal(apex.requests.filter((r) => r.path === '/rest/login').length, 1, 'one session');
  const put = apex.requests.find((r) => r.path === '/rest/status/outputs/3_3');
  assert.deepEqual(JSON.parse(put.body), {
    did: '3_3',
    status: ['AUTO', '', 'OK', ''],
    type: 'outlet',
  });
  assert.equal(client.kind(), 'rest');
  const config = await client.readConfig();
  assert.equal(config.iconf[0].extra.range, 'Celsius');
});

test('an expired session logs in again once; a wrong password is an auth error', async (t) => {
  const apex = await startFakeApex({ sessionInBody: true });
  t.after(() => apex.close());
  const client = createApexClient({ address: apex.address, password: '1234' });
  await client.readConfig();
  apex.expireSession();
  await client.setOutput({ did: '3_2', name: 'Heater_3_2' }, 'ON');
  assert.equal(apex.status.outputs[1].status[0], 'ON');
  assert.equal(apex.requests.filter((r) => r.path === '/rest/login').length, 2);

  const wrong = createApexClient({ address: apex.address, password: 'nope' });
  await assert.rejects(
    wrong.readConfig(),
    (err) => err instanceof ApexError && err.code === 'auth',
  );
  await assert.rejects(
    client.setOutput({ did: '3_2', name: 'Heater_3_2' }, 'BLINK'),
    /Unknown output mode/,
  );
  await assert.rejects(client.startFeed(7), /1 to 4/);
  await assert.rejects(
    client.setOutput({ did: 'nope', name: 'nope' }, 'ON'),
    (err) => err.code === 'refused',
  );
});

test('a 429 pauses the logins for the delay asked', async (t) => {
  const apex = await startFakeApex();
  t.after(() => apex.close());
  let now = 0;
  const client = createApexClient({ address: apex.address, password: '1234', now: () => now });
  apex.rateLimit(120);
  await assert.rejects(client.startFeed(1), (err) => err.code === 'rate_limited');
  apex.rateLimit(0);
  const logins = apex.requests.length;
  await assert.rejects(client.startFeed(1), (err) => err.code === 'rate_limited');
  assert.equal(apex.requests.length, logins, 'nothing sent while paused');
  now += 121000;
  await client.startFeed(1);
  assert.equal(apex.status.feed.name, 1);
});

test('status.json behind Basic auth: sent again with the credentials, then kept', async (t) => {
  const apex = await startFakeApex({ basic: true });
  t.after(() => apex.close());
  await assert.rejects(
    createApexClient({ address: apex.address }).readStatus(),
    (err) => err.code === 'auth',
  );
  const client = createApexClient({ address: apex.address, password: '1234' });
  await client.readStatus();
  await client.readStatus();
  const reads = apex.requests.filter((r) => r.path === '/cgi-bin/status.json');
  assert.deepEqual(
    reads.slice(-3).map((r) => Boolean(r.headers.authorization)),
    [false, true, true],
  );
});

test('an Apex without status.json is read through /rest/status', async (t) => {
  const apex = await startFakeApex({ noStatusJson: true });
  t.after(() => apex.close());
  const client = createApexClient({ address: apex.address, password: '1234' });
  const { source, body } = await client.readStatus();
  assert.equal(source, 'rest');
  assert.equal(body.system.serial, 'AC5:4F21A');
});

test('an Apex Classic: commands through the status form, no configuration', async (t) => {
  const apex = await startFakeApex({ classic: true });
  t.after(() => apex.close());
  const client = createApexClient({ address: apex.address, password: '1234' });
  await client.readStatus();
  await client.setOutput({ did: '3_2', name: 'Heater_3_2' }, 'ON');
  assert.equal(apex.status.outputs[1].status[0], 'ON');
  await client.startFeed(3);
  assert.equal(apex.status.feed.name, 3);
  await client.cancelFeed();
  assert.equal(apex.status.feed.name, 0);
  assert.equal(client.kind(), 'classic');
  assert.equal(await client.readConfig(), null);
  const form = apex.requests.find((r) => r.path === '/cgi-bin/status.cgi');
  assert.equal(form.body, 'Heater_3_2_state=2&noResponse=1');
});

test('an Apex that does not answer, or answers garbage', async (t) => {
  const apex = await startFakeApex();
  t.after(() => apex.close());
  apex.setFail(500);
  const client = createApexClient({ address: apex.address });
  await assert.rejects(client.readStatus(), (err) => err.code === 'http' && err.status === 500);
  await apex.close();
  await assert.rejects(
    createApexClient({ address: apex.address, timeoutMs: 2000 }).readStatus(),
    (err) => err.code === 'unreachable',
  );
});
