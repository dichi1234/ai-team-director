# Contributing to AI Team Director

Contributions are welcome! Whether you are adding support for a new model tier, refining Red-Lane detection rules, or improving cross-platform scripts, please follow these engineering standards.

## Design Principles
1. **Zero external npm dependencies**: Every script in `skills/team-playbooks/scripts/` must run on stock Node.js 18+ across Windows, macOS, and Ubuntu.
2. **Never hardcode personal paths or provider IDs**: Always resolve providers dynamically via `external_list_workers` and use relative paths or `os.homedir()`.
3. **Strict Write-Verify Separation**: Never weaken read-only L2 audit rules or bypass Mechanical Witness verification gates by default.
4. **Keep `rules/AGENTS.md` lean**: Because `AGENTS.md` is loaded into every conversation when the plugin is enabled, put detailed templates in `skills/team-playbooks/references/` instead of bloating the rule file.

## Running Tests
Before opening a pull request, run the full automated verification suite:

```bash
node tests/run-tests.mjs
```

All functional tests and open-source privacy hygiene checks must pass with exit code `0`.
