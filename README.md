# agent-receipt

[![CI](https://github.com/priyanshkk/agent-receipt/actions/workflows/ci.yml/badge.svg)](https://github.com/priyanshkk/agent-receipt/actions/workflows/ci.yml)
[![release](https://img.shields.io/github/v/release/priyanshkk/agent-receipt)](https://github.com/priyanshkk/agent-receipt/releases)
[![license: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

**Turn AI agent traces into local, tamper-evident HTML receipts.**

One command turns a JSONL trace into a single self-contained HTML receipt with a SHA-256 hash chain, stats, search and a timeline. No cloud, no account, no dependencies.

```bash
node bin/receipt.js demo
# open agent-receipt-demo/receipt.html
```

```text
✓ demo receipt created in agent-receipt-demo
  open      agent-receipt-demo/receipt.html
  verify    node bin/receipt.js verify --manifest agent-receipt-demo/receipt.json --html agent-receipt-demo/receipt.html
```

## Why

AI agents now read files, run shell commands, edit code and call tools. When something goes wrong, the usual answer is *"check the chat log"* — which is long, mutable and impossible to attach to an audit.

`agent-receipt` makes the trace portable:

- **Self-contained HTML** — one file, works offline, prints to PDF.
- **Tamper-evident** — every event is chained with SHA-256; edit one event and verification fails.
- **Zero dependencies** — Node 18+ built-ins only.
- **No network** — traces never leave your machine.
- **Deterministic** — same trace + same options = same root hash.

> The hash chain detects changes. It is **not** a cryptographic signature or proof of identity.

## Install

```bash
git clone https://github.com/priyanshkk/agent-receipt
cd agent-receipt
node bin/receipt.js demo
```

Or install the CLI locally:

```bash
npm install -g .
agent-receipt demo
```

## Use as a GitHub Action

Build and verify a receipt on every agent run, then keep it as a CI artifact:

```yaml
- uses: priyanshkk/agent-receipt@v1
  with:
    trace: trace.jsonl
    out: agent-receipt.html
    manifest: agent-receipt.json
    title: Nightly agent run
    artifact-name: agent-receipt
```

The step fails if the chain does not verify. Read the root hash from
`steps.<id>.outputs.root-hash`. Set `artifact-name: ""` to skip the upload.
A full example lives at [`examples/agent-receipt.yml`](examples/agent-receipt.yml).

## Trace format

One JSON object per line (`.jsonl`):

```json
{"ts":"2026-12-05T09:00:01Z","actor":"claude-code","tool":"Read","target":"src/server.js","status":"ok","detail":"read 214 lines"}
{"ts":"2026-12-05T09:00:07Z","actor":"claude-code","tool":"Edit","target":"src/server.js","status":"ok","detail":"+18 −4 lines"}
{"ts":"2026-12-05T09:00:20Z","actor":"claude-code","tool":"Bash","target":"npm test","status":"error","detail":"1 failing assertion"}
```

| field | required | notes |
| --- | --- | --- |
| `tool` | yes | e.g. `Read`, `Edit`, `Bash`, `search` |
| `ts` | no | ISO timestamp; any extra string is kept |
| `actor` | no | defaults to `agent` |
| `target` | no | file, command or URL |
| `status` | no | `ok` (default), `warn`, `error`, `info` |
| `detail` | no | short human-readable note |

Any extra keys are preserved in the manifest and hashed.

## Commands

### Build

```bash
agent-receipt build --input trace.jsonl --out receipt.html --manifest receipt.json
```

Options: `--title "Fix login bug"`, `--date 2026-12-05T09:00:28Z`, `--quiet`, `--json`.

### Verify

```bash
agent-receipt verify --manifest receipt.json --html receipt.html
```

Exit code `0` = chain + manifest + HTML all match. Exit code `1` = tampered or inconsistent. Add `--json` for CI:

```json
{"ok":true,"events":10,"rootHash":"…","manifestHash":"…","problems":[]}
```

### Demo

```bash
agent-receipt demo --out ./agent-receipt-demo
```

## Use it in CI

```yaml
- run: node bin/receipt.js build --input trace.jsonl --out receipt.html --manifest receipt.json
- run: node bin/receipt.js verify --manifest receipt.json --html receipt.html --json
- uses: actions/upload-artifact@v4
  with:
    name: agent-receipt
    path: |
      receipt.html
      receipt.json
```

## How the chain works

```text
genesis = "000…000"
hash[i] = SHA-256(hash[i-1] + "\n" + canonicalJSON(event[i]))
root    = hash[last]
```

`canonicalJSON` sorts keys recursively, so the same event always hashes the same. The manifest hash covers the title, date, source, events, chain and root.

## Tests

```bash
npm test
```

Covers canonical JSON, deterministic chains, tamper detection, parse errors, manifest hashing, HTML escaping and an end-to-end demo → verify run.

## License

MIT © Priyanshu Kumar
