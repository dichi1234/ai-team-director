#!/usr/bin/env node
/**
 * AI Team Director — Diff Analyzer, 3-Lane Classifier & <=50-Line Compressed Review Bundle Generator.
 * Cross-platform (Windows / macOS / Linux), zero external npm dependencies.
 *
 * Usage:
 *   node pack-review.mjs --cwd "<repo>" [--base HEAD] [--target "<summary>"] [--l2-note "<summary>"]
 *                        [--witness-cmd "<cmd>"] [--witness-summary "<text>"] [--max-lines 50] [--json] [--out <file>]
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const RED_LANE_PATTERNS = [
  { tag: 'auth', re: /(^|\/)(auth|oauth|jwt|rbac|acl|login|session|permission)/i },
  { tag: 'security', re: /(^|\/)(security|crypto|cipher|secret|token|cert|tls)/i },
  { tag: 'migration', re: /(^|\/)(migration|migrations|schema|prisma|alembic)|\.sql$/i },
  { tag: 'transaction', re: /(transaction|concurrency|mutex|lock|deadlock|ledger)/i },
  { tag: 'payment', re: /(payment|billing|stripe|invoice|wallet|checkout)/i },
  { tag: 'infra', re: /(\.github\/workflows|dockerfile|docker-compose|terraform|k8s|deploy)/i },
  { tag: 'governance', re: /(rules\/AGENTS\.md|plugin\.json|mcp_config\.json|hooks\.json)/i },
];

function printHelp() {
  console.log(`AI Team Director — Compressed Review Bundle Generator (<=50 lines)

Options:
  --cwd <path>             Target git repository (default: current directory)
  --base <ref>             Optional git base ref (default: diff working tree + staged vs HEAD)
  --target <text>          Compressed 5-line target summary
  --target-file <path>     Read target summary from file
  --l2-note <text>         L2 heterogeneous audit note or escalation diagnosis
  --witness-cmd <cmd>      Run mechanical witness command and capture exit code + output tail
  --witness-summary <text> Pre-captured mechanical witness summary (when command already ran)
  --max-lines <N>          Hard line budget for output bundle (default: 50, min: 20)
  --out <path>             Write markdown bundle to file
  --json                   Output structured JSON instead of raw Markdown
  --help                   Show this help
`);
}

function parseArgs(argv) {
  const opts = {
    cwd: process.cwd(),
    base: '',
    target: '',
    targetFile: '',
    l2Note: '',
    witnessCmd: '',
    witnessSummary: '',
    maxLines: 50,
    out: '',
    json: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') opts.help = true;
    else if (a === '--json') opts.json = true;
    else if (a === '--cwd' && i + 1 < argv.length) opts.cwd = argv[++i];
    else if (a === '--base' && i + 1 < argv.length) opts.base = argv[++i];
    else if (a === '--target' && i + 1 < argv.length) opts.target = argv[++i];
    else if (a === '--target-file' && i + 1 < argv.length) opts.targetFile = argv[++i];
    else if (a === '--l2-note' && i + 1 < argv.length) opts.l2Note = argv[++i];
    else if (a === '--witness-cmd' && i + 1 < argv.length) opts.witnessCmd = argv[++i];
    else if (a === '--witness-summary' && i + 1 < argv.length) opts.witnessSummary = argv[++i];
    else if (a === '--max-lines' && i + 1 < argv.length) opts.maxLines = Math.max(20, Number(argv[++i]) || 50);
    else if (a === '--out' && i + 1 < argv.length) opts.out = argv[++i];
  }
  return opts;
}

function runGit(cwd, args) {
  return spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 10 * 1024 * 1024,
  });
}

function hasHeadCommit(cwd) {
  const res = runGit(cwd, ['rev-parse', '--verify', 'HEAD']);
  return res.status === 0;
}

function detectRedTags(filePath) {
  const normalized = String(filePath).replace(/\\/g, '/');
  const tags = [];
  for (const { tag, re } of RED_LANE_PATTERNS) {
    if (re.test(normalized)) tags.push(tag);
  }
  return tags;
}

function collectDiffStats(cwd, baseRef) {
  const headExists = hasHeadCommit(cwd);
  const diffTarget = baseRef ? [baseRef] : (headExists ? ['HEAD'] : ['--cached']);

  const numstatRes = runGit(cwd, ['diff', '--numstat', ...diffTarget]);
  const filesMap = new Map();

  if (numstatRes.status === 0 && numstatRes.stdout) {
    for (const line of numstatRes.stdout.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const parts = line.split('\t');
      if (parts.length < 3) continue;
      const added = parts[0] === '-' ? 0 : Number(parts[0]) || 0;
      const deleted = parts[1] === '-' ? 0 : Number(parts[1]) || 0;
      const file = parts.slice(2).join('\t');
      filesMap.set(file, { file, added, deleted, binary: parts[0] === '-', untracked: false, redTags: detectRedTags(file) });
    }
  }

  // Include untracked files so brand-new files are never hidden from lane classification
  if (!baseRef) {
    const statusRes = runGit(cwd, ['status', '--porcelain']);
    if (statusRes.status === 0 && statusRes.stdout) {
      for (const line of statusRes.stdout.split(/\r?\n/)) {
        if (!line.startsWith('?? ')) continue;
        const rel = line.slice(3).trim().replace(/^"|"$/g, '');
        if (!rel || filesMap.has(rel)) continue;
        const abs = path.join(cwd, rel);
        let added = 0;
        try {
          if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
            const content = fs.readFileSync(abs, 'utf8');
            added = content.length === 0 ? 0 : content.split(/\r?\n/).length;
          }
        } catch {}
        filesMap.set(rel, { file: rel, added, deleted: 0, binary: false, untracked: true, redTags: detectRedTags(rel) });
      }
    }
  }

  const files = Array.from(filesMap.values());
  const added = files.reduce((s, f) => s + f.added, 0);
  const deleted = files.reduce((s, f) => s + f.deleted, 0);
  const totalChangedLines = added + deleted;
  const redLaneHits = files
    .filter(f => f.redTags.length > 0)
    .map(f => ({ file: f.file, tags: f.redTags }));

  const diffRes = runGit(cwd, ['diff', '-U1', '--no-color', ...diffTarget]);
  const rawDiff = diffRes.status === 0 ? (diffRes.stdout || '') : '';

  let laneRecommendation = 'standard';
  let laneReason = 'Multi-file or >30 changed lines; route through L1 <-> L2 heterogeneous audit.';
  if (redLaneHits.length > 0) {
    laneRecommendation = 'red';
    laneReason = `Sensitive red-lane path hit (${redLaneHits.map(h => `${h.file}[${h.tags.join(',')}]`).join('; ')}).`;
  } else if (totalChangedLines > 300) {
    laneRecommendation = 'red';
    laneReason = `Large blast radius (${totalChangedLines} changed lines > 300).`;
  } else if (totalChangedLines <= 30 && files.length <= 2) {
    laneRecommendation = 'green';
    laneReason = `Small reversible diff (${totalChangedLines} <= 30 lines, ${files.length} file(s), zero red-lane hits).`;
  }

  return {
    files,
    added,
    deleted,
    totalChangedLines,
    redLaneHits,
    laneRecommendation,
    laneReason,
    rawDiff,
  };
}

function runWitness(cwd, cmd) {
  const started = Date.now();
  const res = spawnSync(cmd, {
    cwd,
    shell: true,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 60000,
    maxBuffer: 4 * 1024 * 1024,
  });
  const combined = `${res.stdout || ''}\n${res.stderr || ''}`
    .split(/\r?\n/)
    .map(l => l.trimEnd())
    .filter(Boolean);
  const tail = combined.slice(-4).join(' | ').slice(0, 220);
  return {
    cmd,
    exitCode: typeof res.status === 'number' ? res.status : 1,
    durationMs: Date.now() - started,
    tail: tail || '(no output)',
  };
}

function extractCompactDiffLines(rawDiff) {
  if (!rawDiff.trim()) return [];
  const out = [];
  for (const line of rawDiff.split(/\r?\n/)) {
    if (
      line.startsWith('diff --git ') ||
      line.startsWith('@@ ') ||
      (line.startsWith('+') && !line.startsWith('+++')) ||
      (line.startsWith('-') && !line.startsWith('---'))
    ) {
      out.push(line.length > 140 ? `${line.slice(0, 137)}...` : line);
    }
  }
  return out;
}

function buildStrictBundle({ stats, targetText, l2Note, witness, maxLines }) {
  const lines = [];
  lines.push(`# Review Bundle (<=${maxLines}L) | Lane: ${stats.laneRecommendation.toUpperCase()} | Diff: +${stats.added}/-${stats.deleted} (${stats.files.length} files)`);
  lines.push(`- Routing Reason: ${stats.laneReason}`);

  if (targetText) {
    lines.push('## 1. Target');
    for (const tLine of targetText.split(/\r?\n/).map(s => s.trim()).filter(Boolean).slice(0, 5)) {
      lines.push(`- ${tLine.slice(0, 140)}`);
    }
  }

  lines.push('## 2. Changed Files & Hotspots');
  const maxFileLines = Math.min(stats.files.length, 8);
  for (let i = 0; i < maxFileLines; i++) {
    const f = stats.files[i];
    const tagStr = f.redTags.length ? ` [RED:${f.redTags.join(',')}]` : '';
    const newStr = f.untracked ? ' [NEW]' : '';
    lines.push(`- \`${f.file}\` (+${f.added}/-${f.deleted})${newStr}${tagStr}`);
  }
  if (stats.files.length > maxFileLines) {
    lines.push(`- ... (+${stats.files.length - maxFileLines} more files)`);
  }
  if (stats.files.length === 0) {
    lines.push('- (No git diff detected)');
  }

  lines.push('## 3. Mechanical Witness');
  if (witness) {
    lines.push(`- Cmd: \`${witness.cmd}\` | Exit: ${witness.exitCode} | ${witness.tail}`);
  } else {
    lines.push('- (Not attached — pass --witness-cmd or --witness-summary)');
  }

  if (l2Note) {
    lines.push('## 4. L2 Audit / Escalation Note');
    for (const nLine of l2Note.split(/\r?\n/).map(s => s.trim()).filter(Boolean).slice(0, 4)) {
      lines.push(`- ${nLine.slice(0, 150)}`);
    }
  }

  // Reserve exact remaining line budget for Key Diff Excerpt
  const diffLines = extractCompactDiffLines(stats.rawDiff);
  const remaining = maxLines - lines.length;
  if (diffLines.length > 0 && remaining >= 4) {
    lines.push('## 5. Key Diff Excerpt');
    lines.push('```diff');
    // Reserve 1 line for closing fence and optionally 1 line for truncation note
    const availableForDiff = maxLines - lines.length - 1;
    if (diffLines.length <= availableForDiff) {
      lines.push(...diffLines);
    } else {
      const keep = Math.max(1, availableForDiff - 1);
      lines.push(...diffLines.slice(0, keep));
      lines.push(`... (+${diffLines.length - keep} diff lines omitted; inspect cited file:line anchors)`);
    }
    lines.push('```');
  }

  // Final hard guard: guarantee <= maxLines under every circumstance
  if (lines.length > maxLines) {
    const sliced = lines.slice(0, maxLines - 1);
    sliced.push(`... (hard-capped at ${maxLines} lines)`);
    return sliced.join('\n');
  }
  return lines.join('\n');
}

const opts = parseArgs(process.argv.slice(2));
if (opts.help) {
  printHelp();
  process.exit(0);
}

const cwd = path.resolve(opts.cwd);
const checkGit = runGit(cwd, ['rev-parse', '--is-inside-work-tree']);
if (checkGit.status !== 0) {
  console.log(JSON.stringify({ ok: false, error: `Not a git repository: ${cwd}` }, null, 2));
  process.exit(1);
}

let targetText = opts.target;
if (!targetText && opts.targetFile && fs.existsSync(opts.targetFile)) {
  targetText = fs.readFileSync(opts.targetFile, 'utf8');
}

let witness = null;
if (opts.witnessCmd) {
  witness = runWitness(cwd, opts.witnessCmd);
} else if (opts.witnessSummary) {
  witness = { cmd: '(pre-run)', exitCode: 0, durationMs: 0, tail: opts.witnessSummary.slice(0, 220) };
}

const stats = collectDiffStats(cwd, opts.base);
const bundle = buildStrictBundle({
  stats,
  targetText,
  l2Note: opts.l2Note,
  witness,
  maxLines: opts.maxLines,
});
const bundleLineCount = bundle.split('\n').length;

if (opts.out) {
  const outAbs = path.resolve(opts.out);
  fs.mkdirSync(path.dirname(outAbs), { recursive: true });
  fs.writeFileSync(outAbs, `${bundle}\n`, 'utf8');
}

if (opts.json) {
  console.log(JSON.stringify({
    ok: true,
    cwd,
    laneRecommendation: stats.laneRecommendation,
    laneReason: stats.laneReason,
    stats: {
      filesChanged: stats.files.length,
      added: stats.added,
      deleted: stats.deleted,
      totalChangedLines: stats.totalChangedLines,
      redLaneHits: stats.redLaneHits,
    },
    witness,
    maxLines: opts.maxLines,
    bundleLineCount,
    bundle,
  }, null, 2));
} else {
  console.log(bundle);
}
