#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const core = require('../lib/core');
const { renderHtml } = require('../lib/render');

const VERSION = require('../package.json').version;

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--version' || a === '-v') out.version = true;
    else if (a === '--quiet' || a === '-q') out.quiet = true;
    else if (a === '--json') out.json = true;
    else if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) out[key] = true;
      else { out[key] = next; i++; }
    } else out._.push(a);
  }
  return out;
}

function log(opts, message) {
  if (!opts.quiet) console.log(message);
}

function fail(message) {
  console.error('agent-receipt: ' + message);
  process.exit(1);
}

function writeFile(file, content) {
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  fs.writeFileSync(file, content, 'utf8');
}

function demoEvents() {
  return [
    { ts: '2026-12-05T09:00:01.120Z', actor: 'claude-code', tool: 'Read', target: 'src/server.js', status: 'ok', detail: 'read 214 lines' },
    { ts: '2026-12-05T09:00:03.480Z', actor: 'claude-code', tool: 'Grep', target: 'process.env', status: 'ok', detail: '7 matches in 3 files' },
    { ts: '2026-12-05T09:00:07.010Z', actor: 'claude-code', tool: 'Edit', target: 'src/server.js', status: 'ok', detail: '+18 −4 lines' },
    { ts: '2026-12-05T09:00:09.640Z', actor: 'claude-code', tool: 'Bash', target: 'npm test', status: 'warn', detail: 'exit 0, 2 skipped tests' },
    { ts: '2026-12-05T09:00:12.900Z', actor: 'claude-code', tool: 'Bash', target: 'git diff --stat', status: 'ok', detail: '3 files changed' },
    { ts: '2026-12-05T09:00:15.350Z', actor: 'reviewer', tool: 'Read', target: 'tests/server.test.js', status: 'info', detail: 'review pass requested' },
    { ts: '2026-12-05T09:00:18.020Z', actor: 'claude-code', tool: 'Edit', target: 'tests/server.test.js', status: 'ok', detail: '+12 −0 lines' },
    { ts: '2026-12-05T09:00:20.770Z', actor: 'claude-code', tool: 'Bash', target: 'npm test', status: 'error', detail: '1 failing assertion; retried', retry: 1 },
    { ts: '2026-12-05T09:00:25.410Z', actor: 'claude-code', tool: 'Edit', target: 'src/server.js', status: 'ok', detail: 'fixed null guard' },
    { ts: '2026-12-05T09:00:28.990Z', actor: 'claude-code', tool: 'Bash', target: 'npm test', status: 'ok', detail: '24 passing' }
  ];
}

function build(opts) {
  const input = opts.input || opts.i;
  if (!input) fail('build needs --input <trace.jsonl> (or run "agent-receipt demo")');
  const outHtml = opts.out || opts.o || 'receipt.html';
  const outManifest = opts.manifest || 'receipt.json';
  const text = fs.readFileSync(input, 'utf8');
  const events = core.parseTrace(text);
  const manifest = core.buildManifest(events, { title: opts.title, date: opts.date, source: path.basename(input) });
  writeFile(outHtml, renderHtml(manifest));
  writeFile(outManifest, JSON.stringify(manifest, null, 2) + '\n');
  if (opts.json) {
    console.log(JSON.stringify({ ok: true, events: events.length, rootHash: manifest.rootHash, manifestHash: manifest.manifestHash, html: outHtml, manifest: outManifest }, null, 2));
  } else {
    log(opts, '✓ receipt built');
    log(opts, '  events    ' + events.length);
    log(opts, '  root      ' + manifest.rootHash);
    log(opts, '  html      ' + outHtml);
    log(opts, '  manifest  ' + outManifest);
    log(opts, '  verify    node bin/receipt.js verify --manifest ' + outManifest + ' --html ' + outHtml);
  }
  return { manifest, outHtml, outManifest };
}

function verify(opts) {
  const file = opts.manifest || opts.m;
  if (!file) fail('verify needs --manifest <receipt.json>');
  let manifest;
  try { manifest = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (err) { fail('cannot read manifest: ' + err.message); }

  const problems = [];
  if (manifest.format !== 'agent-receipt/1') problems.push('unknown format: ' + manifest.format);
  if (!Array.isArray(manifest.events) || !manifest.events.length) problems.push('events missing');
  if (!Array.isArray(manifest.chain)) problems.push('chain missing');
  if (problems.length) fail(problems.join('; '));

  const chainOk = core.verifyChain(manifest.events, manifest.chain, manifest.rootHash);
  if (!chainOk) problems.push('event hash chain does not match');

  const recomputedManifestHash = core.manifestHash(manifest);
  if (recomputedManifestHash !== manifest.manifestHash) problems.push('manifest hash does not match');

  if (opts.html) {
    const html = fs.readFileSync(opts.html, 'utf8');
    const match = html.match(/data-manifest-hash="([a-f0-9]{64})"/i);
    if (!match) problems.push('html has no embedded manifest hash');
    else if (match[1].toLowerCase() !== recomputedManifestHash) problems.push('html embedded hash does not match manifest');
  }

  const result = { ok: problems.length === 0, events: manifest.events.length, rootHash: manifest.rootHash, manifestHash: recomputedManifestHash, problems: problems };
  if (opts.json) console.log(JSON.stringify(result, null, 2));
  else {
    log(opts, problems.length ? '✗ verification failed' : '✓ verification passed');
    log(opts, '  events    ' + result.events);
    log(opts, '  root      ' + result.rootHash);
    log(opts, '  manifest  ' + result.manifestHash);
    if (problems.length) problems.forEach(function (p) { console.error('  - ' + p); });
  }
  if (problems.length) process.exit(1);
}

function demo(opts) {
  const dir = opts.out || opts.o || 'agent-receipt-demo';
  const events = demoEvents();
  const manifest = core.buildManifest(events, { title: 'Fix failing auth test', date: '2026-12-05T09:00:28.990Z', source: 'demo-trace.jsonl' });
  fs.mkdirSync(dir, { recursive: true });
  const tracePath = path.join(dir, 'trace.jsonl');
  const htmlPath = path.join(dir, 'receipt.html');
  const manifestPath = path.join(dir, 'receipt.json');
  fs.writeFileSync(tracePath, events.map(function (e) { return JSON.stringify(e); }).join('\n') + '\n', 'utf8');
  fs.writeFileSync(htmlPath, renderHtml(manifest), 'utf8');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  if (opts.json) console.log(JSON.stringify({ ok: true, dir: dir, trace: tracePath, html: htmlPath, manifest: manifestPath, rootHash: manifest.rootHash }, null, 2));
  else {
    log(opts, '✓ demo receipt created in ' + dir);
    log(opts, '  open      ' + htmlPath);
    log(opts, '  verify    node bin/receipt.js verify --manifest ' + manifestPath + ' --html ' + htmlPath);
  }
}

function help() {
  console.log([
    'agent-receipt v' + VERSION + ' — local, zero-dependency agent trace receipts',
    '',
    'Usage:',
    '  agent-receipt build  --input trace.jsonl [--out receipt.html] [--manifest receipt.json]',
    '  agent-receipt verify --manifest receipt.json [--html receipt.html] [--json]',
    '  agent-receipt demo   [--out ./agent-receipt-demo]',
    '',
    'Trace format: one JSON object per line, e.g.',
    '  {"ts":"2026-12-05T09:00:01Z","actor":"claude-code","tool":"Read","target":"src/app.js","status":"ok","detail":"read 42 lines"}',
    '',
    'Options:',
    '  --title <text>   receipt title',
    '  --date <iso>     receipt date (defaults to event window)',
    '  --quiet, -q      less output',
    '  --json           machine-readable output',
    '  --help, -h       this help',
    '',
    'Note: the hash chain is tamper-evident, not a cryptographic signature.'
  ].join('\n'));
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.version) { console.log(VERSION); return; }
  if (opts.help || !opts._.length) { help(); return; }
  const cmd = opts._[0];
  if (cmd === 'build') build(opts);
  else if (cmd === 'verify') verify(opts);
  else if (cmd === 'demo') demo(opts);
  else fail('unknown command "' + cmd + '" (try --help)');
}

main();
