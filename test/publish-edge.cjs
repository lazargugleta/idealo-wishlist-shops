'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const publish = require('../scripts/publish-edge.cjs');
const credentials = {EDGE_CLIENT_ID:'client', EDGE_API_KEY:'fake'};
const zip = Buffer.from('mock package');
const accepted = new Response(null, {status:202, headers:{location:'op-1'}});
const noDelay = () => {};

test('publish only after the Edge package succeeds, then check submission status', async () => {
  const results = [accepted, Response.json({status:'InProgress'}), Response.json({status:'Succeeded'}),
    accepted, Response.json({status:'Succeeded'})];
  const calls = [];
  await publish(zip, credentials, async (url, options) => {
    assert.equal(new URL(url).origin, 'https://api.addons.microsoftedge.microsoft.com');
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers.Authorization, 'ApiKey fake');
    assert.equal(options.headers['X-ClientID'], 'client');
    if (!calls.length) assert.equal(options.body, zip);
    calls.push([options.method || 'GET',url.split('/submissions')[1]]);
    return results.shift();
  }, noDelay);
  assert.deepEqual(calls, [
    ['POST','/draft/package'], ['GET','/draft/package/operations/op-1'],
    ['GET','/draft/package/operations/op-1'], ['POST',''], ['GET','/operations/op-1']
  ]);
});

test('missing credentials, failed uploads and rejected submissions stop the workflow', async () => {
  await assert.rejects(publish(zip, {}, assert.fail, noDelay), /credentials/);
  const failed = () => Response.json({status:'Failed', errorCode:'Rejected'});
  for (const [responses, error] of [
    [[new Response(null, {status:401})], /401/],
    [[new Response(null, {status:202})], /operation ID/],
    [[accepted, failed()], /Rejected/],
    [[accepted, Response.json({status:'Succeeded'}), accepted, failed()], /Rejected/]
  ]) {
    await assert.rejects(publish(zip, credentials, () => responses.shift(), noDelay), error);
    assert.equal(responses.length, 0);
  }
});
