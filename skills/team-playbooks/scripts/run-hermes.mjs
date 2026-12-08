#!/usr/bin/env node
/**
 * Cross-platform Hermes Agent headless bridge (Windows + Ubuntu/Linux + macOS).
 * Zero external npm dependencies. Wraps `hermes -z` (--oneshot) cleanly with JSON output.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function printHelp() {
  console.log(`AI Team Director — Cross-Platform Hermes Agent Bridge

Usage:
  node run-hermes.mjs --check
  node run-hermes.mjs --cwd "<repo>" [--worktree|-w] [--resume <id|latest>] [--model <m>] [--provider <p>] [--reasoning <r>] [--timeout-ms 600000] --prompt "<instructions>"
`);
}

function findHermesBinary() {
  if (process.env.HERMES_BIN && fs.existsSync(process.env.HERMES_BIN)) {
    return process.env.HERMES_BIN;
  }

  const home = os.homedir();
  const isWin = process.platform === 'win32';
  const candidates = isWin
    ? [
        process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'hermes', 'bin', 'hermes.exe') : '',
        path.join(home, 'AppData', 'Local', 'hermes', 'bin', 'hermes.exe'),
        path.join(home, '.local', 'bin', 'hermes.exe'),
      ]
    : [
        path.join(home, '.local', 'bin', 'hermes'),
        path.join(home, '.hermes', 'bin', 'hermes'),
        '/opt/homebrew/bin/hermes',
        '/usr/local/bin/hermes',
        '/usr/bin/hermes',
      ];

  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }

  const locator = isWin ? 'where.exe' : 'which';
  const probe = spawnSync(locator, ['hermes'], { encoding: 'utf8', windowsHide: true, timeout: 5000 });
  if (probe.status === 0 && probe.stdout) {
    const first = probe.stdout.split(/\r?\n/).map(s => s.trim()).find(Boolean);
    if (first && fs.existsSync(first)) return first;
  }

  return null;
}

function parseArgs(argv) {
  const opts = {
    help: false,
    check: false,
    cwd: '',
    prompt: '',
    worktree: false,
    resume: '',
    model: '',
    provider: '',
    reasoning: '',
    timeoutMs: 600000,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--check') opts.check = true;
    else if (arg === '--worktree' || arg === '-w') opts.worktree = true;
    else if (arg === '--cwd' && i + 1 < argv.length) opts.cwd = argv[++i];
    else if (arg === '--prompt' && i + 1 < argv.length) opts.prompt = argv[++i];
    else if (arg === '--resume' && i + 1 < argv.length) opts.resume = argv[++i];
    else if (arg === '--model' && i + 1 < argv.length) opts.model = argv[++i];
    else if (arg === '--provider' && i + 1 < argv.length) opts.provider = argv[++i];
    else if (arg === '--reasoning' && i + 1 < argv.length) opts.reasoning = argv[++i];
    else if (arg === '--timeout-ms' && i + 1 < argv.length) opts.timeoutMs = Number(argv[++i]) || 600000;
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
if (opts.help) {
  printHelp();
  process.exit(0);
}

const binary = findHermesBinary();

if (!binary) {
  console.log(JSON.stringify({
    ok: false,
    platform: process.platform,
    error: 'Hermes binary not found. Install Hermes Agent or set HERMES_BIN.',
  }, null, 2));
  process.exit(1);
}

if (opts.check) {
  const ver = spawnSync(binary, ['--version'], { encoding: 'utf8', windowsHide: true, timeout: 25000 });
  console.log(JSON.stringify({
    ok: ver.status === 0,
    platform: process.platform,
    binary,
    version: `${ver.stdout || ''}${ver.stderr || ''}`.trim(),
    ...(ver.error ? { error: ver.error.message } : {}),
    ...(ver.signal ? { signal: ver.signal } : {}),
  }, null, 2));
  process.exit(ver.status === 0 ? 0 : 1);
}

if (!opts.prompt.trim()) {
  console.log(JSON.stringify({
    ok: false,
    platform: process.platform,
    binary,
    error: 'Missing --prompt "<instructions>" (or pass --check to verify installation).',
  }, null, 2));
  process.exit(1);
}

const usageFile = path.join(os.tmpdir(), `hermes-usage-${process.pid}-${Date.now()}.json`);
const args = ['--accept-hooks', '--usage-file', usageFile];
if (opts.cwd) args.push('--in', path.resolve(opts.cwd));
if (opts.worktree) args.push('--worktree');
if (opts.resume) args.push('--resume', opts.resume);
if (opts.model) args.push('--model', opts.model);
if (opts.provider) args.push('--provider', opts.provider);
if (opts.reasoning) args.push('--reasoning', opts.reasoning);
args.push('-z', opts.prompt);

const startedAt = Date.now();
const child = spawn(binary, args, {
  cwd: opts.cwd ? path.resolve(opts.cwd) : process.cwd(),
  stdio: ['ignore', 'pipe', 'pipe'],
  windowsHide: true,
});

let stdout = '';
let stderr = '';
let timedOut = false;

child.stdout.on('data', chunk => { stdout += chunk.toString('utf8'); });
child.stderr.on('data', chunk => { stderr += chunk.toString('utf8'); });

const timer = setTimeout(() => {
  timedOut = true;
  child.kill();
}, opts.timeoutMs);

child.on('close', code => {
  clearTimeout(timer);
  let usage = null;
  try {
    if (fs.existsSync(usageFile)) {
      usage = JSON.parse(fs.readFileSync(usageFile, 'utf8'));
      fs.unlinkSync(usageFile);
    }
  } catch {}

  const ok = !timedOut && code === 0;
  console.log(JSON.stringify({
    ok,
    platform: process.platform,
    binary,
    exitCode: code,
    timedOut,
    durationMs: Date.now() - startedAt,
    worktree: opts.worktree,
    text: stdout.trim(),
    stderr: stderr.trim().slice(0, 1000),
    usage,
  }, null, 2));
  process.exit(ok ? 0 : 1);
});
