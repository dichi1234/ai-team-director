#!/usr/bin/env node
/**
 * AI Team Director — Single-Writer Task Ledger, Write-Conflict Guard & Circuit-Breaker Engine.
 * Cross-platform (Windows / macOS / Linux), zero external npm dependencies.
 *
 * Usage:
 *   node ledger.mjs init --ledger <path> --title "<goal>" [--lane green|standard|red] [--target "<text>"]
 *   node ledger.mjs add-task --ledger <path> --id <T1> --title "<desc>" --owner "<worker>" [--lane standard] --paths "src/a.ts,src/b/" [--witness "<cmd>"]
 *   node ledger.mjs delivery --ledger <path> --id <T1> --worker "<worker>" --lines <N> --witness-exit <0|1> [--self-fix-round 0] [--summary "..."]
 *   node ledger.mjs audit --ledger <path> --id <T1> --auditor "<claude-sonnet-5-5>" --verdict <PASS|FAIL|ESCALATE> [--next-plan "..."] [--summary "..."]
 *   node ledger.mjs co-audit --ledger <path> --id <T1> --auditor "<codex::gpt-6.2-astra>" --verdict <PASS|CONCERNS|BLOCK> [--summary "..."]
 *   node ledger.mjs signoff --ledger <path> --id <T1> --verdict <APPROVED|REJECTED|REWORK|ESCALATED> [--note "..."] [--force-override]
 *   node ledger.mjs status --ledger <path> [--markdown]
 */
import fs from 'node:fs';
import path from 'node:path';

const VALID_LANES = new Set(['green', 'standard', 'red']);
const CLOSED_STATUSES = new Set(['APPROVED', 'REJECTED']);
const GREEN_MAX_LINES = 30;
const MAX_SELF_FIX_ROUNDS = 2;
const MAX_AUDIT_REWORK_ROUNDS = 2;

function printHelp() {
  console.log(`AI Team Director — Single-Writer Ledger & Circuit Breaker

Commands:
  init       Initialize a new ledger JSON (+ auto-synced Markdown dashboard)
  add-task   Register a task with strict non-overlapping file/dir write locks
  delivery   Record an L1/L3 delivery, diff size, witness exit code, and self-fix round
  audit      Record an L2 heterogeneous read-only audit (enforces write-verify separation & <=2 rework rounds)
  co-audit   Record an L4 technical co-audit (e.g., codex::gpt-6.2-astra on <=50-line bundle)
  signoff    Record General Manager final adjudication (releases locks on APPROVED/REJECTED)
  status     Print JSON ledger summary (or --markdown dashboard)
`);
}

function parseCli(argv) {
  const command = argv[0];
  const flags = {};
  for (let i = 1; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--help' || token === '-h') {
      flags.help = true;
    } else if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i++;
      }
    }
  }
  return { command, flags };
}

function fail(code, message, details = {}) {
  console.log(JSON.stringify({ ok: false, code, error: message, ...details }, null, 2));
  process.exit(1);
}

function succeed(payload) {
  console.log(JSON.stringify({ ok: true, ...payload }, null, 2));
  process.exit(0);
}

function normalizeScopePath(raw) {
  let cleaned = String(raw || '').trim().replace(/\\/g, '/');
  cleaned = cleaned.replace(/^\.\/+/, '').replace(/\/+/g, '/').replace(/\/$/, '');
  return cleaned || '.';
}

function pathsOverlap(p1, p2) {
  const a = normalizeScopePath(p1).toLowerCase();
  const b = normalizeScopePath(p2).toLowerCase();
  if (a === '.' || a === '*' || b === '.' || b === '*') return true;
  if (a === b) return true;
  if (a.startsWith(`${b}/`) || b.startsWith(`${a}/`)) return true;
  return false;
}

function detectModelFamily(label) {
  const s = String(label || '').toLowerCase();
  if (!s) return 'unknown';
  if (s.includes('claude') || s.includes('anthropic') || s.includes('command code') || s.includes('commandcode')) return 'anthropic';
  if (s.includes('codex') || s.includes('gpt-') || s.includes('openai') || s.includes('o1') || s.includes('o3')) return 'openai';
  if (s.includes('deepseek')) return 'deepseek';
  if (s.includes('gemini') || s.includes('google') || s.includes('antigravity')) return 'google';
  if (s.includes('glm') || s.includes('zhipu')) return 'zhipu';
  if (s.includes('kimi') || s.includes('moonshot')) return 'moonshot';
  if (s.includes('qwen')) return 'qwen';
  if (s.includes('step')) return 'stepfun';
  if (s.includes('hermes')) return 'hermes';
  return `custom:${s.trim()}`;
}

function readLedger(ledgerPath) {
  if (!ledgerPath) fail('MISSING_LEDGER', 'Missing required --ledger <path>.');
  const abs = path.resolve(ledgerPath);
  if (!fs.existsSync(abs)) {
    fail('LEDGER_NOT_FOUND', `Ledger file not found: ${abs}`);
  }
  try {
    return { abs, data: JSON.parse(fs.readFileSync(abs, 'utf8')) };
  } catch (err) {
    fail('LEDGER_CORRUPT', `Failed to parse ledger JSON: ${err.message}`);
  }
}

function renderMarkdownDashboard(data) {
  const lines = [
    `# AI Team Ledger — ${data.title}`,
    '',
    `- **Default Lane**: \`${data.defaultLane}\` | **Created**: ${data.createdAt} | **Updated**: ${data.updatedAt}`,
  ];
  if (data.target) {
    lines.push(`- **Target**: ${data.target}`);
  }
  lines.push('', '| ID | Task | Lane | Owner | Paths | Status | Witness | L2 Audit | L4 Co-Audit | GM Sign-off |');
  lines.push('| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |');

  for (const t of data.tasks) {
    const lastDel = t.deliveries[t.deliveries.length - 1];
    const lastL2 = t.audits[t.audits.length - 1];
    const lastL4 = t.coAudits[t.coAudits.length - 1];
    const witnessCell = lastDel
      ? `${lastDel.witnessExit === 0 ? 'PASS' : `FAIL(${lastDel.witnessExit})`} (${lastDel.linesChanged}L, fix ${lastDel.selfFixRound}/${MAX_SELF_FIX_ROUNDS})`
      : '—';
    const l2Cell = lastL2
      ? `${lastL2.verdict} (${t.auditReworkRounds}/${MAX_AUDIT_REWORK_ROUNDS})`
      : (t.lane === 'green' ? 'Skip(Green)' : '—');
    const l4Cell = lastL4 ? `${lastL4.verdict}` : (t.lane === 'red' ? 'Pending' : '—');
    const gmCell = t.signoff ? `**${t.signoff.verdict}**` : 'Pending';
    const scopeStr = t.paths.map(p => `\`${p}\``).join(', ');
    lines.push(`| ${t.id} | ${t.title} | ${t.lane} | ${t.owner} | ${scopeStr} | \`${t.status}\` | ${witnessCell} | ${l2Cell} | ${l4Cell} | ${gmCell} |`);
  }

  const breakers = data.tasks.filter(t => t.status === 'CIRCUIT_BREAKER');
  if (breakers.length > 0) {
    lines.push('', '## Circuit Breaker Alerts');
    for (const b of breakers) {
      lines.push(`- **${b.id}** (${b.title}): ${b.circuitBreakerReason || 'Escalated'} — compress to <=50-line bundle via \`pack-review.mjs\` and escalate to L4.`);
    }
  }

  lines.push('');
  return lines.join('\n');
}

function writeLedger(absPath, data) {
  data.updatedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fs.writeFileSync(absPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  const mdPath = absPath.replace(/\.json$/i, '.md');
  if (mdPath !== absPath) {
    fs.writeFileSync(mdPath, renderMarkdownDashboard(data), 'utf8');
  }
  return mdPath;
}

function findTask(data, id) {
  if (!id) fail('MISSING_TASK_ID', 'Missing required --id <taskId>.');
  const task = data.tasks.find(t => t.id === id);
  if (!task) fail('TASK_NOT_FOUND', `Task '${id}' does not exist in ledger.`);
  return task;
}

const { command, flags } = parseCli(process.argv.slice(2));

if (!command || command === '--help' || command === '-h' || flags.help) {
  printHelp();
  process.exit(0);
}

if (command === 'init') {
  if (!flags.ledger) fail('MISSING_LEDGER', 'Missing --ledger <path>.');
  if (!flags.title) fail('MISSING_TITLE', 'Missing --title "<goal>".');
  const lane = String(flags.lane || 'standard').toLowerCase();
  if (!VALID_LANES.has(lane)) fail('INVALID_LANE', `Lane must be green, standard, or red. Got: ${lane}`);

  const abs = path.resolve(flags.ledger);
  const now = new Date().toISOString();
  const data = {
    schemaVersion: 2,
    title: String(flags.title),
    target: flags.target ? String(flags.target) : '',
    defaultLane: lane,
    createdAt: now,
    updatedAt: now,
    tasks: [],
  };
  const mdPath = writeLedger(abs, data);
  succeed({ command: 'init', ledger: abs, dashboard: mdPath, defaultLane: lane });
}

if (command === 'add-task') {
  const { abs, data } = readLedger(flags.ledger);
  const id = String(flags.id || '').trim();
  const title = String(flags.title || '').trim();
  const owner = String(flags.owner || '').trim();
  const lane = String(flags.lane || data.defaultLane || 'standard').toLowerCase();

  if (!id) fail('MISSING_TASK_ID', 'Missing --id <T1>.');
  if (!title) fail('MISSING_TITLE', 'Missing --title "<description>".');
  if (!owner) fail('MISSING_OWNER', 'Missing --owner "<worker>".');
  if (!VALID_LANES.has(lane)) fail('INVALID_LANE', `Invalid lane: ${lane}`);
  if (data.tasks.some(t => t.id === id)) fail('DUPLICATE_TASK_ID', `Task '${id}' already exists.`);

  const rawPaths = String(flags.paths || '').split(',').map(s => s.trim()).filter(Boolean);
  if (rawPaths.length === 0) {
    fail('MISSING_PATHS', 'Missing --paths "file1,dir2/" to enforce disjoint write ownership.');
  }
  const normalizedPaths = rawPaths.map(normalizeScopePath);

  // Programmatic write-conflict check against all active (non-closed) tasks
  const conflicts = [];
  for (const existing of data.tasks) {
    if (CLOSED_STATUSES.has(existing.status)) continue;
    for (const newP of normalizedPaths) {
      for (const oldP of existing.paths) {
        if (pathsOverlap(newP, oldP)) {
          conflicts.push({ existingTaskId: existing.id, existingOwner: existing.owner, existingPath: oldP, requestedPath: newP });
        }
      }
    }
  }
  if (conflicts.length > 0 && !flags['allow-overlap']) {
    fail('WRITE_CONFLICT', 'Overlapping file/directory write ownership detected with active task(s). Partition disjoint paths or isolate via Hermes --worktree.', { conflicts });
  }

  const task = {
    id,
    title,
    owner,
    ownerFamily: detectModelFamily(owner),
    lane,
    paths: normalizedPaths,
    witnessCmd: flags.witness ? String(flags.witness) : '',
    status: 'IN_PROGRESS',
    auditReworkRounds: 0,
    circuitBreakerReason: null,
    deliveries: [],
    audits: [],
    coAudits: [],
    signoff: null,
    events: [{ at: new Date().toISOString(), type: 'CREATED', lane, owner, paths: normalizedPaths }],
  };
  data.tasks.push(task);
  const mdPath = writeLedger(abs, data);
  succeed({ command: 'add-task', taskId: id, lane, owner, paths: normalizedPaths, dashboard: mdPath });
}

if (command === 'delivery') {
  const { abs, data } = readLedger(flags.ledger);
  const task = findTask(data, flags.id);
  const worker = String(flags.worker || task.owner);
  const linesChanged = Number(flags.lines);
  const witnessExit = Number(flags['witness-exit']);
  const selfFixRound = Number(flags['self-fix-round'] ?? 0);

  if (!Number.isFinite(linesChanged) || linesChanged < 0) {
    fail('INVALID_LINES', 'Pass --lines <non-negative integer>.');
  }
  if (!Number.isFinite(witnessExit)) {
    fail('INVALID_WITNESS_EXIT', 'Pass --witness-exit <exit code integer>.');
  }
  if (!Number.isFinite(selfFixRound) || selfFixRound < 0) {
    fail('INVALID_SELF_FIX_ROUND', 'Pass --self-fix-round <0..N>.');
  }

  let promotedLane = false;
  if (task.lane === 'green' && linesChanged > GREEN_MAX_LINES) {
    task.lane = 'standard';
    promotedLane = true;
    task.events.push({
      at: new Date().toISOString(),
      type: 'LANE_PROMOTED',
      from: 'green',
      to: 'standard',
      reason: `Changed lines (${linesChanged}) exceeded green lane cap (${GREEN_MAX_LINES}).`,
    });
  }

  const record = {
    at: new Date().toISOString(),
    worker,
    workerFamily: detectModelFamily(worker),
    linesChanged,
    witnessExit,
    selfFixRound,
    summary: flags.summary ? String(flags.summary) : '',
  };
  task.deliveries.push(record);

  let circuitBreaker = false;
  if (selfFixRound > MAX_SELF_FIX_ROUNDS) {
    circuitBreaker = true;
    task.status = 'CIRCUIT_BREAKER';
    task.circuitBreakerReason = `L1 self-fix rounds (${selfFixRound}) exceeded limit (${MAX_SELF_FIX_ROUNDS}).`;
  } else if (witnessExit !== 0) {
    task.status = 'NEEDS_L1_FIX';
  } else if (task.lane === 'green') {
    task.status = 'READY_FOR_GM_SIGNOFF';
  } else {
    task.status = 'AWAITING_L2_AUDIT';
  }

  const mdPath = writeLedger(abs, data);
  succeed({
    command: 'delivery',
    taskId: task.id,
    lane: task.lane,
    promotedLane,
    status: task.status,
    circuitBreaker,
    circuitBreakerReason: task.circuitBreakerReason,
    dashboard: mdPath,
  });
}

if (command === 'audit') {
  const { abs, data } = readLedger(flags.ledger);
  const task = findTask(data, flags.id);
  const auditor = String(flags.auditor || '').trim();
  const verdict = String(flags.verdict || '').trim().toUpperCase();
  const nextPlan = String(flags['next-plan'] || '').trim();

  if (!auditor) fail('MISSING_AUDITOR', 'Missing --auditor "<model/worker>".');
  if (!['PASS', 'FAIL', 'ESCALATE'].includes(verdict)) {
    fail('INVALID_VERDICT', `Audit verdict must be PASS, FAIL, or ESCALATE. Got: ${verdict}`);
  }

  const lastDelivery = task.deliveries[task.deliveries.length - 1];
  const writerName = lastDelivery ? lastDelivery.worker : task.owner;
  const writerFamily = detectModelFamily(writerName);
  const auditorFamily = detectModelFamily(auditor);

  // Enforce Write-Verify Separation
  if (!flags['allow-same-family'] && (auditor.toLowerCase() === writerName.toLowerCase() || (writerFamily !== 'unknown' && writerFamily === auditorFamily))) {
    fail('WRITE_VERIFY_VIOLATION', `Heterogeneous audit required: auditor '${auditor}' (${auditorFamily}) matches writer '${writerName}' (${writerFamily}). Use an orthogonal model family such as claude-sonnet-5-5.`);
  }

  if (verdict === 'FAIL' && !nextPlan) {
    fail('MISSING_NEXT_PLAN', 'L2 FAIL verdict requires an executable --next-plan "<steps>" for L1 rework.');
  }

  const auditRecord = {
    at: new Date().toISOString(),
    auditor,
    auditorFamily,
    verdict,
    nextPlan,
    summary: flags.summary ? String(flags.summary) : '',
  };
  task.audits.push(auditRecord);

  let circuitBreaker = false;
  if (verdict === 'ESCALATE') {
    circuitBreaker = true;
    task.status = 'CIRCUIT_BREAKER';
    task.circuitBreakerReason = `L2 auditor (${auditor}) escalated: ${auditRecord.summary || nextPlan || 'requires L4 redesign'}`;
  } else if (verdict === 'FAIL') {
    task.auditReworkRounds += 1;
    if (task.auditReworkRounds > MAX_AUDIT_REWORK_ROUNDS) {
      circuitBreaker = true;
      task.status = 'CIRCUIT_BREAKER';
      task.circuitBreakerReason = `L1<->L2 rework rounds (${task.auditReworkRounds}) exceeded limit (${MAX_AUDIT_REWORK_ROUNDS}).`;
    } else {
      task.status = 'NEEDS_L1_REWORK';
    }
  } else {
    task.status = task.lane === 'red' ? 'AWAITING_L4_CO_AUDIT' : 'READY_FOR_GM_SIGNOFF';
  }

  const mdPath = writeLedger(abs, data);
  succeed({
    command: 'audit',
    taskId: task.id,
    verdict,
    auditReworkRounds: task.auditReworkRounds,
    status: task.status,
    circuitBreaker,
    circuitBreakerReason: task.circuitBreakerReason,
    dashboard: mdPath,
  });
}

if (command === 'co-audit') {
  const { abs, data } = readLedger(flags.ledger);
  const task = findTask(data, flags.id);
  const auditor = String(flags.auditor || 'codex::gpt-6.2-astra').trim();
  const verdict = String(flags.verdict || '').trim().toUpperCase();

  if (!['PASS', 'CONCERNS', 'BLOCK'].includes(verdict)) {
    fail('INVALID_CO_AUDIT_VERDICT', `Co-audit verdict must be PASS, CONCERNS, or BLOCK. Got: ${verdict}`);
  }

  task.coAudits.push({
    at: new Date().toISOString(),
    auditor,
    verdict,
    summary: flags.summary ? String(flags.summary) : '',
  });

  // General Manager always holds final adjudication after L4 co-audit
  task.status = 'READY_FOR_GM_SIGNOFF';
  const mdPath = writeLedger(abs, data);
  succeed({
    command: 'co-audit',
    taskId: task.id,
    auditor,
    verdict,
    status: task.status,
    note: 'Awaiting General Manager final adjudication via signoff.',
    dashboard: mdPath,
  });
}

if (command === 'signoff') {
  const { abs, data } = readLedger(flags.ledger);
  const task = findTask(data, flags.id);
  const verdict = String(flags.verdict || '').trim().toUpperCase();
  const note = String(flags.note || '').trim();
  const force = Boolean(flags['force-override']);

  if (!['APPROVED', 'REJECTED', 'REWORK', 'ESCALATED'].includes(verdict)) {
    fail('INVALID_SIGNOFF', `Sign-off verdict must be APPROVED, REJECTED, REWORK, or ESCALATED. Got: ${verdict}`);
  }

  if (verdict === 'APPROVED' && !force) {
    const lastDelivery = task.deliveries[task.deliveries.length - 1];
    if (!lastDelivery || lastDelivery.witnessExit !== 0) {
      fail('GATE_WITNESS_FAILED', 'Cannot approve task without a passing Mechanical Witness (witnessExit === 0).');
    }
    if (task.lane === 'standard' || task.lane === 'red') {
      const lastL2 = task.audits[task.audits.length - 1];
      if (!lastL2 || lastL2.verdict !== 'PASS') {
        fail('GATE_L2_AUDIT_REQUIRED', `Lane '${task.lane}' requires a passing L2 heterogeneous audit before GM APPROVED sign-off.`);
      }
    }
    if (task.lane === 'red' && task.coAudits.length === 0) {
      fail('GATE_L4_CO_AUDIT_REQUIRED', 'Red lane requires an L4 technical co-audit (e.g., codex::gpt-6.2-astra on <=50-line bundle) before GM APPROVED sign-off.');
    }
  }

  task.signoff = {
    at: new Date().toISOString(),
    adjudicator: 'General Manager (Antigravity)',
    verdict,
    note,
    forceOverride: force,
  };
  task.status = verdict === 'REWORK' ? 'NEEDS_L1_REWORK' : (verdict === 'ESCALATED' ? 'CIRCUIT_BREAKER' : verdict);

  const mdPath = writeLedger(abs, data);
  succeed({
    command: 'signoff',
    taskId: task.id,
    verdict,
    locksReleased: CLOSED_STATUSES.has(task.status),
    status: task.status,
    dashboard: mdPath,
  });
}

if (command === 'status') {
  const { abs, data } = readLedger(flags.ledger);
  if (flags.markdown) {
    console.log(renderMarkdownDashboard(data));
    process.exit(0);
  }
  const activeLocks = data.tasks
    .filter(t => !CLOSED_STATUSES.has(t.status))
    .map(t => ({ taskId: t.id, owner: t.owner, status: t.status, paths: t.paths }));
  succeed({
    command: 'status',
    ledger: abs,
    title: data.title,
    defaultLane: data.defaultLane,
    taskCount: data.tasks.length,
    activeLocks,
    circuitBreakers: data.tasks.filter(t => t.status === 'CIRCUIT_BREAKER').map(t => ({ id: t.id, reason: t.circuitBreakerReason })),
    tasks: data.tasks,
  });
}

fail('UNKNOWN_COMMAND', `Unknown command '${command}'. Run with --help for usage.`);
