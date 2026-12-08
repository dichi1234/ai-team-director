# Standardized Company Protocols & Delivery Cards

Use these concise templates to keep inter-agent communication crisp, auditable, and low-noise.

---

## 0. 《L4 双脑研策简报卡》(Executive Strategy Brief: GM ↔ Codex Astra)

Used in Playbook 0 (**双脑研策 / 顶层立项**) for ideation, literature/competitor comparison, planning, and high-level design audits:

```markdown
[L4_STRATEGY_BRIEF]
- Topic / Question: <Core research, product, or architectural question>
- Evidence Gathered (by GM): <Compact bullet summary + citations / file refs>
- Candidate Ideas / Hypotheses: <1–3 initial directions>
- Ask for Codex Astra:
  1. Critique & Red-Team: expose logical gaps, weak baselines, or non-novel claims
  2. Cross-Compare: contrast alternatives across key dimensions (novelty, rigor, cost, risk)
  3. Phased Plan & Gates: propose concrete milestones and kill/go criteria
```

---

## 1. 《5 行靶子派单卡》(5-Line Target Card: GM → L1 / L3)

Every L1 or L3 dispatch prompt should open with this exact 5-line contract:

```markdown
[TARGET]
1. Goal: <One-sentence measurable objective>
2. Scope: <Exact allowed files/directories — DO NOT edit outside this boundary>
3. Redlines: <What must NEVER be broken or modified>
4. Witness: <Exact command(s) to run for mechanical verification, e.g. pytest / npm test / lint>
5. Lane & Budget: <green | standard | red> | Self-fix max 2 rounds | No recursive sub-agent spawning
```

---

## 2. 《L1 施工 + 机械证人交付卡》(L1 Delivery Card: L1 → L2 / GM)

Require every L1/L3 worker to end its response with:

```markdown
[L1_DELIVERY]
- Initial Plan: <1–3 lines explaining approach after probing files>
- Files Changed: <list of modified/created files> (<+added / -deleted> lines)
- Witness Command: `<exact command>`
- Witness Result: `EXIT <0|non-zero>` — <key 3–8 line output summary>
- Self-Fix Rounds: <0/2 | 1/2 | 2/2>
- Risks / Open Questions: <none or concise bullets>
```

---

## 3. 《L2 异构审计判定卡》(L2 Audit Card: L2 Read-Only → L1 / GM)

Require L2 (`claude-sonnet-5-5` or another heterogeneous read-only auditor) to respond strictly in this format:

```markdown
[L2_AUDIT]
- Verdict: <PASS | FAIL | ESCALATE>
- Findings:
  - [高危] <file:line> — <concrete defect & impact>
  - [中危] <file:line> — <concrete defect & impact>
  - [建议] <file:line> — <optional improvement>
- Next Plan (REQUIRED when Verdict = FAIL):
  1. <Exact file + concrete fix step 1>
  2. <Exact file + concrete fix step 2>
  3. <Re-run mechanical witness command>
```

Rules for L2:
- Never emit `FAIL` without an executable `Next Plan`.
- Never edit files (`permission: "read-only"`).
- Emit `ESCALATE` immediately if requirements contradict each other, redlines are violated, or the architecture itself needs redesign.

---

## 4. 《≤50 行终审 / 熔断压缩包》(≤50-Line Bundle → Codex Astra / GM)

Generated automatically via `scripts/pack-review.mjs --max-lines 50`:

```markdown
# Review Bundle (<=50 lines) | Lane: RED | Diff: +84/-19 (3 files)
## 1. 5-Line Target
<compressed goal, scope, redlines>
## 2. Changed Files & Hotspots
- `src/auth/jwt.ts` (+52/-12) [RED-HIT: auth]
- `tests/jwt.test.ts` (+32/-7)
## 3. Mechanical Witness
- Cmd: `npm test` | Exit: 0 | Summary: 24 passed, 0 failed
## 4. L2 Audit / Escalation Note
- Claude Sonnet: PASS with 1 concurrency note on key rotation cache
## 5. Key Diff Excerpt
<truncated high-signal hunks capped strictly so total bundle <= 50 lines>
```

---

## 5. 《总经理最终判审单》(GM Final Adjudication Card → User)

```markdown
[GM_VERDICT]
- Decision: <APPROVED | REWORK | REJECTED | ESCALATED_TO_BOSS>
- Lane: <🟢 Green | 🟡 Standard | 🔴 Red>
- Evidence Chain:
  - L1 Builder: <worker & model> (<diff stats>, self-fix <x/2>)
  - Mechanical Witness: <PASS/FAIL + command>
  - L2 Heterogeneous Audit: <Claude Sonnet PASS/FAIL or Skipped-Green>
  - L4-Tech Co-Audit: <Codex Astra opinion or N/A>
- Final Reasoning: <2–3 sentences synthesizing why you approved/rejected>
- Next Step: <Merged / Ready to commit / 2 options for Boss>
```
