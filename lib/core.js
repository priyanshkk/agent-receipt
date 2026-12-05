/**
 * agent-receipt core
 * Pure Node built-ins. No network. No dependencies.
 * "Verified" means a local SHA-256 hash chain over the events, not a signature.
 */
'use strict';

const crypto = require('node:crypto');

const GENESIS = '0'.repeat(64);
const STATUSES = new Set(['ok', 'warn', 'error', 'info']);

function sha256(input) {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

/** Deterministic JSON: sorted keys at every depth. */
function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  return '{' + Object.keys(value).sort().map(function (k) {
    return JSON.stringify(k) + ':' + canonical(value[k]);
  }).join(',') + '}';
}

function normalizeEvent(raw, line) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('line ' + line + ': event must be a JSON object');
  }
  const tool = typeof raw.tool === 'string' ? raw.tool.trim() : '';
  if (!tool) throw new Error('line ' + line + ': "tool" is required');
  const ts = typeof raw.ts === 'string' && raw.ts.trim() ? raw.ts.trim() : '';
  const status = typeof raw.status === 'string' && STATUSES.has(raw.status.toLowerCase())
    ? raw.status.toLowerCase() : 'ok';
  const out = {
    ts: ts,
    actor: typeof raw.actor === 'string' ? raw.actor.trim() : 'agent',
    tool: tool,
    target: typeof raw.target === 'string' ? raw.target.trim() : '',
    status: status,
    detail: typeof raw.detail === 'string' ? raw.detail.trim() : ''
  };
  for (const key of Object.keys(raw)) {
    if (!(key in out)) out[key] = raw[key];
  }
  return out;
}

function parseTrace(text) {
  const events = [];
  text.split(/\r?\n/).forEach(function (lineText, i) {
    const line = i + 1;
    if (!lineText.trim()) return;
    let raw;
    try {
      raw = JSON.parse(lineText);
    } catch (err) {
      throw new Error('line ' + line + ': invalid JSON (' + err.message + ')');
    }
    events.push(normalizeEvent(raw, line));
  });
  if (!events.length) throw new Error('trace has no events');
  return events;
}

/** Recompute a SHA-256 hash chain. Returns { chain, rootHash }. */
function hashChain(events) {
  let prev = GENESIS;
  const chain = events.map(function (event, i) {
    const hash = sha256(prev + '\n' + canonical(event));
    const row = { index: i + 1, prev: prev, hash: hash };
    prev = hash;
    return row;
  });
  return { chain: chain, rootHash: prev };
}

function verifyChain(events, chain, rootHash) {
  if (!Array.isArray(chain)) return false;
  const recomputed = hashChain(events);
  if (recomputed.rootHash !== rootHash) return false;
  return recomputed.chain.every(function (row, i) {
    const given = chain[i];
    return !!given && given.index === row.index && given.prev === row.prev && given.hash === row.hash;
  });
}

function manifestHash(manifest) {
  const clone = Object.assign({}, manifest);
  delete clone.manifestHash;
  return sha256(canonical(clone));
}

function buildManifest(events, options) {
  options = options || {};
  const chainResult = hashChain(events);
  const manifest = {
    format: 'agent-receipt/1',
    title: typeof options.title === 'string' && options.title.trim() ? options.title.trim() : 'Agent trace receipt',
    date: typeof options.date === 'string' && options.date.trim() ? options.date.trim() : '',
    source: typeof options.source === 'string' && options.source.trim() ? options.source.trim() : 'trace.jsonl',
    events: events,
    chain: chainResult.chain,
    rootHash: chainResult.rootHash
  };
  manifest.manifestHash = manifestHash(manifest);
  return manifest;
}

function stats(events) {
  const tools = new Set();
  const actors = new Set();
  let ok = 0, warn = 0, error = 0;
  events.forEach(function (e) {
    tools.add(e.tool);
    actors.add(e.actor);
    if (e.status === 'error') error++;
    else if (e.status === 'warn') warn++;
    else ok++;
  });
  let start = null, end = null;
  const times = events.map(function (e) { return Date.parse(e.ts); }).filter(Number.isFinite);
  if (times.length) {
    start = new Date(Math.min.apply(null, times)).toISOString();
    end = new Date(Math.max.apply(null, times)).toISOString();
  }
  const durationMs = start && end ? Date.parse(end) - Date.parse(start) : 0;
  return {
    events: events.length,
    tools: tools.size,
    actors: actors.size,
    ok: ok, warn: warn, error: error,
    start: start, end: end, durationMs: durationMs
  };
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function safeJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '--';
  if (ms < 1000) return ms + 'ms';
  if (ms < 60000) return (ms / 1000).toFixed(1) + 's';
  return Math.floor(ms / 60000) + 'm ' + Math.round((ms % 60000) / 1000) + 's';
}

module.exports = {
  GENESIS, sha256, canonical, normalizeEvent, parseTrace, hashChain, verifyChain,
  manifestHash, buildManifest, stats, escapeHtml, safeJson, formatDuration
};
