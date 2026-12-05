'use strict';

const { escapeHtml, safeJson, stats, formatDuration } = require('./core');

function statusClass(status) {
  return status === 'error' ? 'error' : status === 'warn' ? 'warn' : status === 'info' ? 'info' : 'ok';
}

function statusLabel(status) {
  return status === 'error' ? 'ERROR' : status === 'warn' ? 'WARN' : status === 'info' ? 'INFO' : 'OK';
}

function timeLabel(ts) {
  if (!ts) return '--:--:--';
  const d = new Date(ts);
  if (!Number.isFinite(d.getTime())) return String(ts);
  return d.toISOString().slice(11, 19) + 'Z';
}

function renderHtml(manifest) {
  const s = stats(manifest.events);
  const title = escapeHtml(manifest.title || 'Agent trace receipt');
  const date = escapeHtml(manifest.date || s.start || '');
  const source = escapeHtml(manifest.source || 'trace.jsonl');
  const rows = manifest.events.map(function (e, i) {
    const search = [e.actor, e.tool, e.target, e.detail, e.status].join(' ').toLowerCase();
    return '' +
      '<article class="row" data-status="' + escapeHtml(statusClass(e.status)) + '" data-search="' + escapeHtml(search) + '">' +
        '<span class="row__num">' + String(i + 1).padStart(2, '0') + '</span>' +
        '<div class="row__main">' +
          '<div class="row__head">' +
            '<span class="chip">' + escapeHtml(e.tool) + '</span>' +
            '<span class="row__actor">' + escapeHtml(e.actor) + '</span>' +
            '<span class="row__time">' + escapeHtml(timeLabel(e.ts)) + '</span>' +
            '<span class="pill pill--' + escapeHtml(statusClass(e.status)) + '">' + statusLabel(e.status) + '</span>' +
          '</div>' +
          (e.target ? '<p class="row__target">' + escapeHtml(e.target) + '</p>' : '') +
          (e.detail ? '<p class="row__detail">' + escapeHtml(e.detail) + '</p>' : '') +
        '</div>' +
        '<span class="row__hash" title="event hash">' + escapeHtml((manifest.chain[i] || {}).hash || '') + '</span>' +
      '</article>';
  }).join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="generator" content="agent-receipt" />
<title>${title} · Agent Receipt</title>
<style>
  :root{
    --bg:#070807; --panel:#0d100c; --panel2:#11150f; --line:#232a20; --line2:#33402a;
    --txt:#eef2e6; --muted:#8f9b86; --acid:#d4ff3f; --mint:#7ef7d8; --warn:#ffd166; --err:#ff8b7a;
    --mono:ui-monospace,SFMono-Regular,"SF Mono",Menlo,Consolas,"Liberation Mono",monospace;
    --sans:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
  }
  *{box-sizing:border-box}
  html,body{margin:0;padding:0}
  body{background:var(--bg);color:var(--txt);font-family:var(--sans);line-height:1.5;min-height:100vh;
    background-image:radial-gradient(900px 500px at 80% -10%,rgba(212,255,63,.10),transparent 60%),
      radial-gradient(700px 400px at 0% 0%,rgba(126,247,216,.07),transparent 55%);}
  body::before{content:"";position:fixed;inset:0;pointer-events:none;opacity:.05;
    background-image:linear-gradient(rgba(212,255,63,.35) 1px,transparent 1px),linear-gradient(90deg,rgba(212,255,63,.35) 1px,transparent 1px);
    background-size:44px 44px;mask-image:linear-gradient(180deg,#000,transparent 70%)}
  .wrap{max-width:1080px;margin:0 auto;padding:34px 22px 60px;position:relative;z-index:1}
  .top{display:flex;align-items:center;justify-content:space-between;gap:16px;padding-bottom:18px;border-bottom:1px solid var(--line);flex-wrap:wrap}
  .brand{display:flex;align-items:center;gap:12px;font:700 13px/1 var(--mono);letter-spacing:.16em}
  .brand i{width:9px;height:9px;border-radius:50%;background:var(--acid);box-shadow:0 0 16px rgba(212,255,63,.6);display:inline-block}
  .seal{display:inline-flex;align-items:center;gap:8px;font:700 10px/1 var(--mono);letter-spacing:.16em;color:#0a0c07;
    background:var(--acid);border-radius:999px;padding:9px 14px}
  .meta{display:flex;gap:18px;flex-wrap:wrap;font:500 10px/1.4 var(--mono);letter-spacing:.08em;color:var(--muted);margin:18px 0 0}
  .meta b{color:var(--txt);font-weight:600}
  h1{font-size:clamp(30px,5vw,54px);line-height:1.02;letter-spacing:-.045em;margin:30px 0 12px;max-width:18ch}
  .lead{color:var(--muted);max-width:66ch;margin:0 0 26px;font-size:15px}
  .hashcard{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:0 0 22px}
  .hashbox{border:1px solid var(--line);background:linear-gradient(160deg,rgba(255,255,255,.04),rgba(255,255,255,.01));border-radius:14px;padding:16px 16px 14px;min-width:0}
  .hashbox span{display:block;font:600 9px/1 var(--mono);letter-spacing:.18em;color:var(--muted);margin-bottom:10px}
  .hashbox code{display:block;font:600 12px/1.5 var(--mono);color:var(--mint);overflow-wrap:anywhere}
  .hashbox small{display:block;margin-top:8px;font:500 9px/1.5 var(--mono);letter-spacing:.06em;color:var(--muted)}
  .stats{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:0 0 22px}
  .stat{border:1px solid var(--line);border-radius:14px;padding:16px;background:var(--panel)}
  .stat span{display:block;font:600 9px/1 var(--mono);letter-spacing:.16em;color:var(--muted);margin-bottom:10px}
  .stat b{font-size:26px;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
  .stat b small{font:600 10px/1 var(--mono);color:var(--acid);margin-left:6px;letter-spacing:.08em}
  .toolbar{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin:0 0 16px}
  .filters{display:flex;gap:8px;flex-wrap:wrap}
  .filters button{appearance:none;border:1px solid var(--line);background:transparent;color:var(--muted);
    font:600 10px/1 var(--mono);letter-spacing:.12em;padding:10px 12px;border-radius:999px;cursor:pointer;transition:.2s}
  .filters button:hover{color:var(--txt);border-color:var(--line2)}
  .filters button.active{background:var(--acid);border-color:var(--acid);color:#0a0c07}
  .search{appearance:none;border:1px solid var(--line);background:var(--panel);color:var(--txt);
    font:500 12px/1 var(--mono);padding:11px 13px;border-radius:10px;min-width:240px;outline:none}
  .search:focus{border-color:var(--acid);box-shadow:0 0 0 3px rgba(212,255,63,.12)}
  .list{display:flex;flex-direction:column;gap:8px}
  .row{display:grid;grid-template-columns:34px 1fr 0;gap:12px;align-items:start;border:1px solid var(--line);
    border-radius:12px;padding:14px;background:var(--panel);transition:border-color .2s,background .2s}
  .row:hover{border-color:var(--line2);background:var(--panel2)}
  .row__num{font:700 11px/1.6 var(--mono);color:var(--muted);text-align:right}
  .row__main{min-width:0}
  .row__head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
  .chip{font:700 10px/1 var(--mono);letter-spacing:.06em;color:var(--acid);border:1px solid rgba(212,255,63,.28);
    background:rgba(212,255,63,.06);padding:6px 8px;border-radius:6px}
  .row__actor{font:500 10px/1 var(--mono);letter-spacing:.08em;color:var(--muted)}
  .row__time{font:500 10px/1 var(--mono);letter-spacing:.06em;color:var(--muted);margin-left:auto}
  .pill{font:700 9px/1 var(--mono);letter-spacing:.12em;padding:6px 8px;border-radius:999px;border:1px solid var(--line2);color:var(--muted)}
  .pill--ok{color:var(--mint);border-color:rgba(126,247,216,.3);background:rgba(126,247,216,.06)}
  .pill--warn{color:var(--warn);border-color:rgba(255,209,102,.3);background:rgba(255,209,102,.06)}
  .pill--error{color:var(--err);border-color:rgba(255,139,122,.3);background:rgba(255,139,122,.06)}
  .pill--info{color:#9fc7ff;border-color:rgba(159,199,255,.28);background:rgba(159,199,255,.06)}
  .row__target{margin:8px 0 0;font:600 12px/1.5 var(--mono);color:var(--txt);overflow-wrap:anywhere}
  .row__detail{margin:5px 0 0;font-size:13px;line-height:1.6;color:var(--muted)}
  .row__hash{display:none;font:500 9px/1.4 var(--mono);color:var(--line2);overflow-wrap:anywhere}
  .empty{display:none;border:1px dashed var(--line2);border-radius:12px;padding:30px;text-align:center;color:var(--muted);font:500 12px/1.6 var(--mono)}
  .foot{margin-top:28px;padding-top:18px;border-top:1px solid var(--line);display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap;
    font:500 10px/1.7 var(--mono);letter-spacing:.05em;color:var(--muted)}
  .foot b{color:var(--txt)}
  .actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:6px}
  .actions button{appearance:none;border:1px solid var(--line);background:transparent;color:var(--txt);
    font:600 10px/1 var(--mono);letter-spacing:.1em;padding:10px 12px;border-radius:9px;cursor:pointer}
  .actions button:hover{border-color:var(--acid);color:var(--acid)}
  @media(max-width:760px){.hashcard{grid-template-columns:1fr}.stats{grid-template-columns:repeat(2,1fr)}.row__time{margin-left:0}.search{width:100%;min-width:0}}
  @media print{body{background:#fff;color:#111}.seal,.toolbar,.actions,.foot{display:none}.row,.stat,.hashbox{border-color:#ddd;background:#fff}.row__hash{display:block}}
</style>
</head>
<body data-manifest-hash="${escapeHtml(manifest.manifestHash || '')}">
<div class="wrap">
  <header class="top">
    <div class="brand"><i></i>AGENT RECEIPT <span style="color:var(--muted);letter-spacing:.08em">/ ${source}</span></div>
    <span class="seal">✓ HASH-CHAINED</span>
  </header>

  <div class="meta">
    <span>GENERATED <b>${date || '—'}</b></span>
    <span>FORMAT <b>${escapeHtml(manifest.format || 'agent-receipt/1')}</b></span>
    <span>EVENTS <b>${s.events}</b></span>
    <span>WINDOW <b>${formatDuration(s.durationMs)}</b></span>
  </div>

  <h1>${title}</h1>
  <p class="lead">A local, offline receipt of what an AI agent did: tool calls, targets, status and a SHA-256 chain that makes edits detectable. No cloud, no account, no dependencies.</p>

  <div class="hashcard">
    <div class="hashbox">
      <span>ROOT HASH</span>
      <code>${escapeHtml(manifest.rootHash || '')}</code>
      <small>SHA-256 of the full event chain</small>
    </div>
    <div class="hashbox">
      <span>MANIFEST HASH</span>
      <code>${escapeHtml(manifest.manifestHash || '')}</code>
      <small>Recompute with <b>agent-receipt verify</b></small>
    </div>
  </div>

  <div class="stats">
    <div class="stat"><span>// EVENTS</span><b>${s.events}<small>TRACE</small></b></div>
    <div class="stat"><span>// TOOLS</span><b>${s.tools}<small>USED</small></b></div>
    <div class="stat"><span>// WINDOW</span><b style="font-size:20px">${formatDuration(s.durationMs)}</b></div>
    <div class="stat"><span>// ISSUES</span><b>${s.warn + s.error}<small>WARN+ERR</small></b></div>
  </div>

  <div class="toolbar">
    <div class="filters" role="group" aria-label="Filter by status">
      <button class="active" data-filter="all" type="button">ALL</button>
      <button data-filter="ok" type="button">OK ${s.ok}</button>
      <button data-filter="warn" type="button">WARN ${s.warn}</button>
      <button data-filter="error" type="button">ERROR ${s.error}</button>
    </div>
    <input class="search" id="search" type="search" placeholder="Search tool, target, detail…" aria-label="Search events" />
  </div>

  <div class="list" id="list">
${rows}
  </div>
  <div class="empty" id="empty">No events match this filter.</div>

  <div class="actions">
    <button id="download" type="button">DOWNLOAD MANIFEST JSON</button>
    <button onclick="window.print()" type="button">PRINT / SAVE PDF</button>
  </div>

  <footer class="foot">
    <span><b>agent-receipt</b> · zero-dependency · local-first</span>
    <span>Hash chain detects tampering; it is <b>not</b> a cryptographic signature or identity proof.</span>
  </footer>
</div>

<script type="application/json" id="receipt-data">${safeJson(manifest)}</script>
<script>
(function(){
  var data = JSON.parse(document.getElementById('receipt-data').textContent);
  var rows = Array.prototype.slice.call(document.querySelectorAll('.row'));
  var buttons = Array.prototype.slice.call(document.querySelectorAll('[data-filter]'));
  var search = document.getElementById('search');
  var empty = document.getElementById('empty');
  var filter = 'all';

  function apply(){
    var q = (search.value || '').toLowerCase().trim();
    var shown = 0;
    rows.forEach(function(row){
      var okStatus = filter === 'all' || row.getAttribute('data-status') === filter;
      var okSearch = !q || (row.getAttribute('data-search') || '').indexOf(q) !== -1;
      var on = okStatus && okSearch;
      row.style.display = on ? '' : 'none';
      if (on) shown++;
    });
    empty.style.display = shown ? 'none' : 'block';
  }

  buttons.forEach(function(btn){
    btn.addEventListener('click', function(){
      filter = btn.getAttribute('data-filter');
      buttons.forEach(function(b){ b.classList.toggle('active', b === btn); });
      apply();
    });
  });
  search.addEventListener('input', apply);

  document.getElementById('download').addEventListener('click', function(){
    var blob = new Blob([JSON.stringify(data, null, 2)], {type:'application/json'});
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'agent-receipt-manifest.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 1000);
  });
})();
</script>
</body>
</html>`;
}

module.exports = { renderHtml };
