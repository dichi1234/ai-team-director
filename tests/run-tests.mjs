#!/usr/bin/env node
/**
 * Automated End-to-End Verification Suite for AI Team Director v2.0.
 * Zero external dependencies. Runs on Windows, macOS, and Linux.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_ROOT = path.resolve(__dirname, '..');
const SCRIPTS_DIR = path.join(PLUGIN_ROOT, 'skills', 'team-playbooks', 'scripts');

const LEDGER_SCRIPT = path.join(SCRIPTS_DIR, 'ledger.mjs');
const PACK_SCRIPT = path.join(SCRIPTS_DIR, 'pack-review.mjs');
const HERMES_SCRIPT = path.join(SCRIPTS_DIR, 'run-hermes.mjs');

let passed = 0;
let failed = 0;

function runNode(script, args, cwd = PLUGIN_ROOT) {
  const res = spawnSync(process.execPath, [script, ...args], {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 30000,
  });
  let json = null;
  try {
    json = JSON.parse((res.stdout || '').trim());
  } catch {}
  return { status: res.status, stdout: res.stdout || '', stderr: res.stderr || '', json };
}

function runGit(cwd, args) {
  const res = spawnSync('git', args, { cwd, encoding: 'utf8', windowsHide: true });
  if (res.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${res.stderr}`);
  }
  return res.stdout;
}

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL: ${name}\n  ${err.stack || err.message}`);
  }
}

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-team-director-test-'));

try {
  // ---------------------------------------------------------------------------
  // 1. Plugin Manifest & Open-Source Hygiene Checks
  // ---------------------------------------------------------------------------
  test('plugin.json adheres strictly to Antigravity allowed top-level fields', () => {
    const allowed = new Set([
      'name', 'displayName', 'version', 'description', 'logo',
      'suggestedPrompts', 'author', 'homepage', 'repository', 'disabled',
    ]);
    const manifest = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, 'plugin.json'), 'utf8'));
    for (const key of Object.keys(manifest)) {
      assert.ok(allowed.has(key), `Unexpected top-level field in plugin.json: ${key}`);
    }
    assert.equal(manifest.name, 'ai-team-director');
    assert.equal(manifest.version, '2.0.0');
    assert.ok(Array.isArray(manifest.suggestedPrompts) && manifest.suggestedPrompts.length === 3);
    assert.ok(fs.existsSync(path.join(PLUGIN_ROOT, manifest.logo)), 'logo asset missing');
  });

  test('Open-source privacy hygiene: zero hardcoded user paths or provider IDs', () => {
    const filesToScan = [
      'plugin.json',
      'README.md',
      'CHANGELOG.md',
      'CONTRIBUTING.md',
      'rules/AGENTS.md',
      'skills/team-playbooks/SKILL.md',
      'skills/team-playbooks/references/protocols.md',
      'skills/team-playbooks/scripts/ledger.mjs',
      'skills/team-playbooks/scripts/pack-review.mjs',
      'skills/team-playbooks/scripts/run-hermes.mjs',
    ];
    const forbidden = [
      /C:\\Users\\/i,
      /C:\/Users\//i,
      /\/home\/[a-z0-9_-]+\/\.gemini/i,
      /prov_[0-9a-f]{8,}/i,
      /sk-[a-zA-Z0-9]{20,}/,
    ];
    for (const rel of filesToScan) {
      const content = fs.readFileSync(path.join(PLUGIN_ROOT, rel), 'utf8');
      for (const re of forbidden) {
        assert.ok(!re.test(content), `Forbidden personal/secret pattern ${re} matched in ${rel}`);
      }
    }
  });

  // ---------------------------------------------------------------------------
  // 2. ledger.mjs End-to-End Tests
  // ---------------------------------------------------------------------------
  const ledgerPath = path.join(tmpRoot, '.ai-team', 'ledger.json');

  test('ledger.mjs init creates JSON ledger and Markdown dashboard', () => {
    const r = runNode(LEDGER_SCRIPT, ['init', '--ledger', ledgerPath, '--title', 'Sprint Alpha', '--lane', 'standard']);
    assert.equal(r.status, 0, r.stdout);
    assert.equal(r.json.ok, true);
    assert.ok(fs.existsSync(ledgerPath));
    assert.ok(fs.existsSync(ledgerPath.replace(/\.json$/, '.md')));
  });

  test('ledger.mjs add-task enforces disjoint write locks (blocks exact & parent-dir overlap, allows sibling prefix)', () => {
    const t1 = runNode(LEDGER_SCRIPT, [
      'add-task', '--ledger', ledgerPath, '--id', 'T1', '--title', 'Auth core',
      '--owner', 'codex::gpt-6.1-sol', '--lane', 'red', '--paths', 'src/auth', '--witness', 'npm test',
    ]);
    assert.equal(t1.status, 0, t1.stdout);

    // Must REJECT child path inside src/auth/
    const overlapChild = runNode(LEDGER_SCRIPT, [
      'add-task', '--ledger', ledgerPath, '--id', 'T_BAD1', '--title', 'Overlap child',
      '--owner', 'deepseek-flash', '--lane', 'standard', '--paths', 'src/auth/jwt.ts',
    ]);
    assert.equal(overlapChild.status, 1);
    assert.equal(overlapChild.json.code, 'WRITE_CONFLICT');

    // Must ALLOW non-overlapping sibling name with shared prefix (src/auth-utils.ts)
    const sibling = runNode(LEDGER_SCRIPT, [
      'add-task', '--ledger', ledgerPath, '--id', 'T2', '--title', 'Auth helper utils',
      '--owner', 'deepseek-flash', '--lane', 'green', '--paths', 'src/auth-utils.ts',
    ]);
    assert.equal(sibling.status, 0, sibling.stdout);
  });

  test('ledger.mjs green lane auto-promotes to standard when diff > 30 lines', () => {
    const del = runNode(LEDGER_SCRIPT, [
      'delivery', '--ledger', ledgerPath, '--id', 'T2', '--worker', 'deepseek-flash',
      '--lines', '48', '--witness-exit', '0', '--self-fix-round', '0',
    ]);
    assert.equal(del.status, 0, del.stdout);
    assert.equal(del.json.promotedLane, true);
    assert.equal(del.json.lane, 'standard');
    assert.equal(del.json.status, 'AWAITING_L2_AUDIT');
  });

  test('ledger.mjs enforces Write-Verify Separation (blocks same model family self-audit)', () => {
    const del = runNode(LEDGER_SCRIPT, [
      'delivery', '--ledger', ledgerPath, '--id', 'T1', '--worker', 'codex::gpt-6.1-sol',
      '--lines', '55', '--witness-exit', '0', '--self-fix-round', '1',
    ]);
    assert.equal(del.status, 0, del.stdout);

    // Codex trying to audit Codex -> MUST FAIL
    const badAudit = runNode(LEDGER_SCRIPT, [
      'audit', '--ledger', ledgerPath, '--id', 'T1', '--auditor', 'codex::gpt-6.2-astra',
      '--verdict', 'PASS',
    ]);
    assert.equal(badAudit.status, 1);
    assert.equal(badAudit.json.code, 'WRITE_VERIFY_VIOLATION');
  });

  test('ledger.mjs requires --next-plan on L2 FAIL and triggers CIRCUIT_BREAKER after >2 rework rounds', () => {
    // Missing --next-plan -> MUST FAIL
    const missingPlan = runNode(LEDGER_SCRIPT, [
      'audit', '--ledger', ledgerPath, '--id', 'T2', '--auditor', 'claude-sonnet-5-5',
      '--verdict', 'FAIL',
    ]);
    assert.equal(missingPlan.status, 1);
    assert.equal(missingPlan.json.code, 'MISSING_NEXT_PLAN');

    // Round 1 FAIL -> NEEDS_L1_REWORK
    const f1 = runNode(LEDGER_SCRIPT, [
      'audit', '--ledger', ledgerPath, '--id', 'T2', '--auditor', 'claude-sonnet-5-5',
      '--verdict', 'FAIL', '--next-plan', '1. Guard null input in auth-utils.ts',
    ]);
    assert.equal(f1.status, 0);
    assert.equal(f1.json.status, 'NEEDS_L1_REWORK');
    assert.equal(f1.json.circuitBreaker, false);

    // Round 2 FAIL -> NEEDS_L1_REWORK
    const f2 = runNode(LEDGER_SCRIPT, [
      'audit', '--ledger', ledgerPath, '--id', 'T2', '--auditor', 'claude-sonnet-5-5',
      '--verdict', 'FAIL', '--next-plan', '1. Fix edge case for empty token',
    ]);
    assert.equal(f2.status, 0);
    assert.equal(f2.json.status, 'NEEDS_L1_REWORK');
    assert.equal(f2.json.circuitBreaker, false);

    // Round 3 FAIL -> AUTOMATIC CIRCUIT BREAKER!
    const f3 = runNode(LEDGER_SCRIPT, [
      'audit', '--ledger', ledgerPath, '--id', 'T2', '--auditor', 'claude-sonnet-5-5',
      '--verdict', 'FAIL', '--next-plan', 'Still failing invariants',
    ]);
    assert.equal(f3.status, 0);
    assert.equal(f3.json.circuitBreaker, true);
    assert.equal(f3.json.status, 'CIRCUIT_BREAKER');
  });

  test('ledger.mjs red-lane signoff gate requires L2 PASS + L4 co-audit, then GM signoff releases locks', () => {
    // L2 Claude Sonnet PASS
    const l2Pass = runNode(LEDGER_SCRIPT, [
      'audit', '--ledger', ledgerPath, '--id', 'T1', '--auditor', 'claude-sonnet-5-5',
      '--verdict', 'PASS', '--summary', 'All auth invariants verified',
    ]);
    assert.equal(l2Pass.status, 0);
    assert.equal(l2Pass.json.status, 'AWAITING_L4_CO_AUDIT');

    // Attempting GM APPROVED before L4 co-audit -> MUST FAIL
    const earlySignoff = runNode(LEDGER_SCRIPT, [
      'signoff', '--ledger', ledgerPath, '--id', 'T1', '--verdict', 'APPROVED',
    ]);
    assert.equal(earlySignoff.status, 1);
    assert.equal(earlySignoff.json.code, 'GATE_L4_CO_AUDIT_REQUIRED');

    // L4 Codex Astra co-audit
    const coAudit = runNode(LEDGER_SCRIPT, [
      'co-audit', '--ledger', ledgerPath, '--id', 'T1', '--auditor', 'codex::gpt-6.2-astra',
      '--verdict', 'PASS', '--summary', 'No concurrency hazards',
    ]);
    assert.equal(coAudit.status, 0);
    assert.equal(coAudit.json.status, 'READY_FOR_GM_SIGNOFF');

    // GM Final Adjudication APPROVED
    const gmApprove = runNode(LEDGER_SCRIPT, [
      'signoff', '--ledger', ledgerPath, '--id', 'T1', '--verdict', 'APPROVED', '--note', 'Ship it',
    ]);
    assert.equal(gmApprove.status, 0);
    assert.equal(gmApprove.json.locksReleased, true);

    // Now src/auth/jwt.ts can be assigned cleanly because T1 lock was released!
    const t3 = runNode(LEDGER_SCRIPT, [
      'add-task', '--ledger', ledgerPath, '--id', 'T3', '--title', 'Follow-up auth docs',
      '--owner', 'deepseek-flash', '--lane', 'green', '--paths', 'src/auth/jwt.ts',
    ]);
    assert.equal(t3.status, 0, t3.stdout);
  });

  // ---------------------------------------------------------------------------
  // 3. pack-review.mjs End-to-End Tests on a Real Temp Git Repo
  // ---------------------------------------------------------------------------
  const repoDir = path.join(tmpRoot, 'sample-repo');
  fs.mkdirSync(path.join(repoDir, 'src', 'auth'), { recursive: true });
  runGit(repoDir, ['init']);
  runGit(repoDir, ['config', 'user.email', 'test@example.com']);
  runGit(repoDir, ['config', 'user.name', 'Test User']);
  fs.writeFileSync(path.join(repoDir, 'src', 'math.js'), 'export const add = (a, b) => a + b;\n');
  fs.writeFileSync(path.join(repoDir, 'src', 'auth', 'token.js'), 'export const verify = (t) => Boolean(t);\n');
  runGit(repoDir, ['add', '.']);
  runGit(repoDir, ['commit', '-m', 'init']);

  test('pack-review.mjs classifies small safe change as GREEN lane and captures mechanical witness', () => {
    fs.writeFileSync(path.join(repoDir, 'src', 'math.js'), 'export const add = (a, b) => a + b;\nexport const sub = (a, b) => a - b;\n');
    const r = runNode(PACK_SCRIPT, [
      '--cwd', repoDir,
      '--target', 'Add sub helper to math.js',
      '--witness-cmd', 'node -e "console.log(\'2 tests passed\')"',
      '--json',
    ]);
    assert.equal(r.status, 0, r.stdout);
    assert.equal(r.json.laneRecommendation, 'green');
    assert.equal(r.json.witness.exitCode, 0);
    assert.ok(r.json.bundleLineCount <= 50, `Expected <=50 lines, got ${r.json.bundleLineCount}`);
  });

  test('pack-review.mjs detects RED lane sensitive path and enforces strict <=50-line cap on huge 400-line diff', () => {
    const bigCode = Array.from({ length: 400 }, (_, i) => `export const check_${i} = (t) => t === 'k${i}';`).join('\n') + '\n';
    fs.writeFileSync(path.join(repoDir, 'src', 'auth', 'token.js'), bigCode);

    const r = runNode(PACK_SCRIPT, [
      '--cwd', repoDir,
      '--target', 'Rewrite token validator with strict checks\nKeep API compatible\nZero regressions',
      '--l2-note', 'Claude Sonnet: verify constant-time comparison',
      '--max-lines', '50',
      '--json',
    ]);
    assert.equal(r.status, 0, r.stdout);
    assert.equal(r.json.laneRecommendation, 'red');
    assert.ok(r.json.stats.redLaneHits.length >= 1);
    assert.ok(r.json.bundleLineCount <= 50, `Hard line cap violated: ${r.json.bundleLineCount} > 50`);
    assert.equal(r.json.bundle.split('\n').length, r.json.bundleLineCount);
  });

  // ---------------------------------------------------------------------------
  // 4. run-hermes.mjs CLI Sanity Check
  // ---------------------------------------------------------------------------
  test('run-hermes.mjs --help exits cleanly with usage guide', () => {
    const r = runNode(HERMES_SCRIPT, ['--help']);
    assert.equal(r.status, 0);
    assert.ok(r.stdout.includes('Hermes Agent Bridge'));
  });
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
