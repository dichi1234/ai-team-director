# Changelog

All notable changes to **AI Team Director** are documented in this file.

## [2.0.0] - 2026-12-08

### Added
- **4-Tier AI Company Governance (`rules/AGENTS.md`)**:
  - Established Antigravity (Gemini) as **General Manager & Final Adjudicator** with solo-by-default discipline and zero-grunt-work command focus in team mode.
  - Enforced **Codex model tiering**: `gpt-6.1-sol` as an instruction-triggered assistant for targeted code edits & code review; `gpt-6.2-astra` paired with Gemini as the **L4 Dual-Core Executive Brain** (ideation & novelty red-teaming, cross-source material comparison, strategic/experiment planning, ≤50-line compressed co-audits, and circuit-breaker arbitration).
  - Prioritized **CommandCode (`claude-sonnet-5-5`)** as the default **L2 Heterogeneous Read-Only Auditor** (`permission: "read-only"`).
  - Introduced **3-Lane Routing** (Green ≤30L fast-track / Standard L1↔L2 loop / Red dual-audit) and **2-Round Automatic Circuit Breaker**.
- **Standardized Company Protocols (`skills/team-playbooks/references/protocols.md`)**:
  - 5-Line Target Card, L1 Delivery + Mechanical Witness Card, L2 Audit + `next_plan` Card, ≤50-Line Review Bundle, and GM Final Adjudication Card.
- **Zero-Dependency Programmatic Guardrail Scripts**:
  - `scripts/ledger.mjs`: Single-writer task ledger + Markdown dashboard + programmatic write-conflict rejection + write-verify separation enforcement + automatic circuit-breaker state machine.
  - `scripts/pack-review.mjs`: Git diff analyzer + automatic Green/Standard/Red classifier + Mechanical Witness capture + guaranteed ≤50-line compressed review bundle generator.
- **Open-Source Readiness**:
  - Automated end-to-end test suite (`tests/run-tests.mjs`), MIT `LICENSE`, `CONTRIBUTING.md`, `.gitignore`, and scrubbed all machine-specific paths/IDs.

### Changed
- Upgraded `skills/team-playbooks/SKILL.md` with **「双脑研策 / 顶层立项」**, **「分层开发 / 公司模式」**, and **「压包终审 / 红道终审」** playbooks alongside enhanced **「三方会审」**, **「双盲赛马」**, and **「呼叫 Hermes」**.
- Polished `scripts/run-hermes.mjs` with `--help` and macOS Homebrew path detection.

## [1.0.0] - Initial Release
- Basic 4-playbook orchestration (`三方会审`, `流水线开发`, `双盲赛马`, `呼叫 Hermes`) and cross-platform `run-hermes.mjs` bridge.
