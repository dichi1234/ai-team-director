# AI Team Director

> Turn your Antigravity agent into the **General Manager (总经理)** of a high-efficiency multi-model AI software company — featuring **strict write-verify separation**, **3-lane routing (Green / Standard / Red)**, **programmatic write-conflict locks**, **≤50-line compressed co-audits**, and a **2-round automatic circuit breaker**.

Cross-platform (**Windows / macOS / Ubuntu**) · Zero external npm dependencies · Works out-of-the-box with **Antigravity + Powertools (`agy-powertools_external`)** and optional **Hermes Agent**.

---

## Why v2.0?

Most multi-agent setups fail in one of three ways:
1. **Burning top-tier quota on grunt work** (using expensive frontier reasoning models to write boilerplate).
2. **Self-grading bias** (the same model family writes the code and declares "looks good to me").
3. **Infinite rework loops & write collisions** (agents overwrite each other's files or spin 8 rounds on a broken assumption).

**AI Team Director v2.0** solves all three with institutional governance + programmatic CLI guardrails:
- **General Manager Final Adjudication**: Antigravity (Gemini) owns direction, 5-line target contracts, single-writer ledger, and **Final Sign-off** — never blindly delegating final judgment.
- **Strict Write-Verify Separation (写验分离)**: Whoever writes the code **cannot** be the sole auditor. Every non-trivial change must pass an **orthogonal read-only model family** (default: **Claude Sonnet `claude-sonnet-5-5`**) plus real **Mechanical Witness** (tests/lint/assertions) before GM sign-off.
- **Tiered Model Cost Routing**:
  - **DeepSeek** (or low-cost domestic providers) handles high-volume L1 exploration, scaffolding, and routine coding.
  - **Codex (`gpt-6.1-sol`)** serves as the **on-demand assistant engineer for targeted code edits and code reviews**, acting only upon explicit instructions (**never `gpt-6.2-astra` for routine coding**).
  - **Codex (`gpt-6.2-astra`)** forms the **L4 Dual-Core Executive Brain** with Gemini: strictly reserved for ideation/novelty red-teaming, cross-source literature/material comparison, strategic/experiment planning, **≤50-line compressed review bundles**, and circuit-breaker escalations (**never routine coding**).
- **Programmatic Guardrails (not just prompt wishes)**:
  - `ledger.mjs` blocks overlapping file/directory write claims across active tasks, blocks same-family self-audits, requires an executable `next_plan` on `FAIL`, auto-promotes >30-line Green-lane diffs, and triggers `CIRCUIT_BREAKER` past 2 rounds.
  - `pack-review.mjs` inspects Git diffs, classifies **Green / Standard / Red** lanes automatically, runs Mechanical Witness commands, and guarantees a **strictly ≤50-line** review bundle.

---

## Architecture

```mermaid
flowchart TD
    GM["L4 总经理 · Antigravity (Gemini)\n资料检索 / 想法创新 / 制定计划 / 5行靶子 / 单写台账 / 最终判审"]
    CTO["L4-Tech 研策与协审副总 · Codex (gpt-6.2-astra)\n创新红队挑刺 / 资料深度比对 / 方案规划 / <=50行协审 / 熔断仲裁"]
    L3["L3 执行统筹 / 外派隔离分支\n默认: ledger.mjs 写锁台账直驱\n重型隔离: Hermes (--worktree + SOUL.md)"]
    L2["L2 异构只读审计部 (read-only)\n主力: CommandCode (claude-sonnet-5-5)\n扩展槽: GLM / Kimi / Qwen 强模型"]
    L1["L1 一线施工与辅助修改部\n主力: DeepSeek / 高性价比模型\n按需辅助(明确指令): Codex 6.1-sol (代码审查 + 定向修改)"]

    GM <-->|"双脑研策 / 资料比对 / 定靶与<=50行协审"| CTO
    GM -->|"5行靶子 + 写锁"| L3
    GM -->|"绿道直派"| L1
    L3 -->|"互斥路径派活"| L1
    L1 -->|"<=30行可逆 + 证人全绿直收"| GM
    L1 -->|"初案 + diff + 机械证人"| L2
    L2 -->|"FAIL + next_plan (<=2轮)"| L1
    L2 -->|"PASS -> 报总经理终审"| GM
    L2 -->|"红道 / >2轮熔断 -> <=50行包"| CTO
    CTO -->|"技术协审意见 -> 总经理裁决"| GM
```

---

## Three-Lane Routing & Stop-Loss Rules

| Lane | Trigger Criteria | Execution & Audit Flow | Final Sign-off |
| :--- | :--- | :--- | :--- |
| **🟢 Green Lane (绿道直收)** | Single module, **≤30 changed lines**, reversible, zero sensitive path hits | `GM → L1 → Mechanical Witness PASS` (skips L2 & Codex co-audit) | **GM Final Sign-off** |
| **🟡 Standard Lane (标准闭环)** | >30 lines or multi-file feature / refactor / bugfix | `GM (5-line target) → L1 (self-fix ≤2) → L2 Claude Sonnet (read-only, rework ≤2)` | **GM Final Sign-off** |
| **🔴 Red Lane (红道双审)** | Auth/security, concurrency/transactions, migrations/SQL, infra/deploy, core algorithms, >300L | `GM + Codex upfront contract → L1 → L2 Claude Sonnet → pack-review.mjs (≤50L) → Codex Astra co-audit` | **GM Final Adjudication** |
| **⚡ Circuit Breaker (自动熔断)** | L1 self-fix > 2 rounds, OR L1↔L2 rework > 2 rounds, OR L2 `ESCALATE` | Halt loops → compress ≤50L bundle → `Codex Astra` co-diagnosis → GM redesigns or escalates 2 options to Boss | **GM / Boss Decision** |

> **Solo-by-Default Discipline**: For everyday single questions or small tasks, Antigravity works solo without spawning external models or consuming external quota. Team mode activates only when you invoke a playbook command, name an external worker, or approve a team dispatch.

---

## Trigger Commands (口令速查表)

| Command | Playbook | What Happens |
| :--- | :--- | :--- |
| **「双脑研策」 / 「顶层立项」** | L4 Executive Strategy | Gemini gathers sources/evidence → `codex::gpt-6.2-astra` red-teams novelty, cross-compares materials, and co-designs the plan → GM synthesizes & rules before engineering dispatch. |
| **「分层开发」 / 「公司模式」 / 「流水线开发」** | Flagship Company Delivery | Full 4-tier workflow with 5-line target, `ledger.mjs` write locks, L1 build + witness, L2 `claude-sonnet-5-5` audit, Red-lane Codex Astra co-audit, and GM final verdict. |
| **「压包终审」 / 「红道终审」** | Compressed Co-Audit | Runs `pack-review.mjs` (≤50L) → parallel read-only audit by `claude-sonnet-5-5` + `codex::gpt-6.2-astra` → GM final verdict. |
| **「三方会审」** | Tri-Model Orthogonal Review | Parallel `read-only` review across Codex + Claude Sonnet + DeepSeek → GM deduplicates and rules. |
| **「双盲赛马」** | Dual-Model Blind Bake-Off | Two orthogonal models independently diagnose/design without seeing each other → GM scores & picks winner. |
| **「呼叫 Hermes」** | L3 Isolated Worktree PM | Runs Hermes Agent via `run-hermes.mjs --worktree` with `SOUL.md` memory → routes diff to L2 audit & GM sign-off. |

---

## Bundled Engineering CLI Tools (Zero Dependencies)

All tools live in `skills/team-playbooks/scripts/` and run natively on Node.js 18+ across Windows, macOS, and Linux.

### 1. `ledger.mjs` — Single-Writer Ledger, Write-Conflict Guard & Circuit Breaker
```bash
# Initialize ledger (writes ledger.json + auto-synced ledger.md dashboard)
node skills/team-playbooks/scripts/ledger.mjs init \
  --ledger .ai-team/ledger.json --title "Auth refactor" --lane red

# Register disjoint tasks (automatically REJECTS overlapping paths!)
node skills/team-playbooks/scripts/ledger.mjs add-task \
  --ledger .ai-team/ledger.json --id T1 --title "JWT rotation" \
  --owner "codex::gpt-6.1-sol" --lane red --paths "src/auth/" --witness "npm test"

# Record L1 delivery (auto-promotes green >30L; triggers CIRCUIT_BREAKER if self-fix >2)
node skills/team-playbooks/scripts/ledger.mjs delivery \
  --ledger .ai-team/ledger.json --id T1 --worker "codex::gpt-6.1-sol" \
  --lines 64 --witness-exit 0 --self-fix-round 1

# Record L2 read-only audit (blocks same model family; requires --next-plan on FAIL)
node skills/team-playbooks/scripts/ledger.mjs audit \
  --ledger .ai-team/ledger.json --id T1 --auditor "claude-sonnet-5-5" \
  --verdict PASS --summary "Contract and concurrency verified"

# Record L4 Red-Lane co-audit & GM Final Sign-off (releases write locks)
node skills/team-playbooks/scripts/ledger.mjs co-audit \
  --ledger .ai-team/ledger.json --id T1 --auditor "codex::gpt-6.2-astra" --verdict PASS
node skills/team-playbooks/scripts/ledger.mjs signoff \
  --ledger .ai-team/ledger.json --id T1 --verdict APPROVED --note "Witness + L2 + L4 all green"
```

### 2. `pack-review.mjs` — Diff Analyzer, Lane Classifier & ≤50-Line Bundle Generator
```bash
node skills/team-playbooks/scripts/pack-review.mjs \
  --cwd /path/to/repo \
  --target "Implement token rotation without breaking existing sessions" \
  --l2-note "Claude Sonnet: PASS; verify refresh lock edge case" \
  --witness-cmd "npm test" \
  --max-lines 50
```

### 3. `run-hermes.mjs` — Cross-Platform Hermes Headless Bridge
```bash
node skills/team-playbooks/scripts/run-hermes.mjs --check
node skills/team-playbooks/scripts/run-hermes.mjs --cwd /path/to/repo --worktree --prompt "<5-line target>"
```

---

## Installation & Cross-Platform Setup

### Quick Install (Windows / macOS / Ubuntu)
Clone or copy this repository into your Antigravity plugins directory:
```bash
# macOS / Ubuntu
git clone https://github.com/dichi1234/ai-team-director.git ~/.gemini/config/plugins/ai-team-director

# Windows (PowerShell)
git clone https://github.com/dichi1234/ai-team-director.git "$HOME\.gemini\config\plugins\ai-team-director"
```

### Prerequisites
1. **Antigravity** with **Powertools (`agy-powertools`)** enabled (**Settings → Advanced → External Subagents**).
2. Configure your preferred providers in Powertools (zero hardcoded IDs — resolved dynamically via `external_list_workers`):
   - **OpenAI Codex** (Native Codex Desktop/CLI): `gpt-6.1-sol` (on-demand code review & targeted edits) + `gpt-6.2-astra` (L4 strategy & compressed co-audit)
   - **CommandCode / Anthropic**: `claude-sonnet-5-5` (L2 heterogeneous read-only auditor; note: leave Direct-API `externalWorkerEffort` empty/default in Powertools if Anthropic API rejects legacy `thinking.type.enabled`)
   - **DeepSeek** (or any OpenAI-compatible low-cost provider): `deepseek-flash` / `deepseek-chat` (L1 fast builder)
   - *(Optional)* **Hermes Agent** installed locally for `--worktree` isolated execution
3. **Extensible Compute Pool**: Add any OpenAI/Anthropic-compatible provider (e.g., GLM, Kimi, Qwen, Step, CodeBuddy) in Powertools settings — the plugin discovers them dynamically without code changes.

---

## Self-Test Verification

Run the zero-dependency automated test suite (verifies write-conflict blocking, write-verify separation, circuit breaker triggers, strict ≤50-line bundle enforcement, and open-source privacy hygiene):

```bash
node tests/run-tests.mjs
```

---

## Project Structure

```text
ai-team-director/
├── plugin.json                              # Antigravity plugin manifest (v2.0.0)
├── assets/logo.svg                          # High-contrast plugin icon
├── rules/
│   └── AGENTS.md                            # Always-on governance & routing discipline
├── skills/
│   └── team-playbooks/
│       ├── SKILL.md                         # 5 operational company playbooks
│       ├── references/
│       │   └── protocols.md                 # 5-line target, delivery, audit & sign-off cards
│       └── scripts/
│           ├── ledger.mjs                   # Single-writer ledger, write locks & circuit breaker
│           ├── pack-review.mjs              # 3-lane classifier & <=50-line review packer
│           └── run-hermes.mjs               # Cross-platform Hermes Agent bridge
├── tests/
│   └── run-tests.mjs                        # Automated end-to-end verification suite
├── CHANGELOG.md
├── CONTRIBUTING.md
├── LICENSE                                  # MIT
└── README.md
```

---

## License

[MIT](./LICENSE)
