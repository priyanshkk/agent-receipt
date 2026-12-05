'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const core = require('../lib/core');
const { renderHtml } = require('../lib/render');

const sample = [
  { ts: '2026-12-05T09:00:01Z', actor: 'agent', tool: 'Read', target: 'src/a.js', status: 'ok', detail: 'read 10 lines' },
  { ts: '2026-12-05T09:00:04Z', actor: 'agent', tool: 'Edit', target: 'src/a.js', status: 'ok', detail: '+2 lines' }
];

test('canonical is deterministic across key order', function () {
  assert.equal(core.canonical({ b: 1, a: { d: 2, c: 3 } }), core.canonical({ a: { c: 3, d: 2 }, b: 1 }));
});

test('hash chain is deterministic and starts at genesis', function () {
  const a = core.hashChain(sample);
  const b = core.hashChain(sample);
  assert.deepEqual(a, b);
  assert.equal(a.chain[0].prev, core.GENESIS);
  assert.match(a.rootHash, /^[a-f0-9]{64}$/);
});

test('verifyChain accepts valid and rejects tampered events', function () {
  const { chain, rootHash } = core.hashChain(sample);
  assert.equal(core.verifyChain(sample, chain, rootHash), true);
  const tampered = sample.map(function (e) { return Object.assign({}, e); });
  tampered[1].detail = 'silently changed';
  assert.equal(core.verifyChain(tampered, chain, rootHash), false);
});

test('parseTrace reports the bad line', function () {
  assert.throws(function () { core.parseTrace('{"tool":"Read"}\nnot json'); }, /line 2/);
  assert.throws(function () { core.parseTrace('{"actor":"x"}'); }, /tool/);
});

test('manifest hash changes when an event changes', function () {
  const one = core.buildManifest(sample, { title: 'T', date: '2026-12-05T09:00:04Z' });
  const two = core.buildManifest(sample.map(function (e, i) {
    const c = Object.assign({}, e);
    if (i === 1) c.detail = 'different';
    return c;
  }), { title: 'T', date: '2026-12-05T09:00:04Z' });
  assert.notEqual(one.manifestHash, two.manifestHash);
  assert.equal(core.manifestHash(one), one.manifestHash);
});

test('stats counts events, tools and issues', function () {
  const s = core.stats(sample.concat([{ ts: '2026-12-05T09:00:09Z', actor: 'agent', tool: 'Bash', status: 'error' }]));
  assert.equal(s.events, 3);
  assert.equal(s.tools, 3);
  assert.equal(s.error, 1);
  assert.equal(s.ok, 2);
});

test('renderHtml escapes injected markup and embeds the manifest hash', function () {
  const evil = sample.map(function (e) { return Object.assign({}, e); });
  evil[0].detail = '<img src=x onerror=alert(1)>';
  const manifest = core.buildManifest(evil, { title: 'XSS <test>', date: '2026-12-05T09:00:04Z' });
  const html = renderHtml(manifest);
  assert.ok(html.indexOf('data-manifest-hash="' + manifest.manifestHash + '"') !== -1);
  assert.ok(html.indexOf('<img src=x onerror=alert(1)>') === -1);
  assert.ok(html.indexOf('&lt;img src=x onerror=alert(1)&gt;') !== -1);
  assert.ok(html.indexOf('&lt;test&gt;') !== -1);
});

test('CLI demo builds a receipt that verifies', function () {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-receipt-'));
  const cli = path.join(__dirname, '..', 'bin', 'receipt.js');
  execFileSync(process.execPath, [cli, 'demo', '--out', dir, '--quiet']);
  const manifest = path.join(dir, 'receipt.json');
  const html = path.join(dir, 'receipt.html');
  assert.ok(fs.existsSync(manifest));
  assert.ok(fs.existsSync(html));
  const out = execFileSync(process.execPath, [cli, 'verify', '--manifest', manifest, '--html', html, '--json'], { encoding: 'utf8' });
  assert.equal(JSON.parse(out).ok, true);
});
