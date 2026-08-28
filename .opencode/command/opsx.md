---
description: OpenSpec operations — propose, apply, archive, sync, explore, or list changes. Usage: /opsx <action> [args...]
---

# OpenSpec (opsx) — Unified Slash Command

Run OpenSpec workflow operations. The first argument selects the action:

| Action | Description | Example |
|--------|-------------|---------|
| `propose` | Propose a new change with design/specs/tasks | `/opsx propose add-auth` |
| `apply` | Implement tasks from a change | `/opsx apply add-auth` |
| `archive` | Archive a completed change | `/opsx archive add-auth` |
| `sync` | Sync delta specs to main specs | `/opsx sync add-auth` |
| `explore` | Explore/brainstorm before proposing | `/opsx explore idea for auth` |
| `list` | List active changes | `/opsx list` |
| `status` | Show status of a change | `/opsx status add-auth` |

## Behavior

Parse `$ARGUMENTS` to extract:
1. The action (first word: propose, apply, archive, sync, explore, list, status)
2. The change name or description (remaining words)

Then dispatch to the appropriate OpenSpec skill:

- **propose** → Load and follow `openspec-propose` skill
- **apply** → Load and follow `openspec-apply-change` skill
- **archive** → Load and follow `openspec-archive-change` skill
- **sync** → Load and follow `openspec-sync-specs` skill
- **explore** → Load and follow `openspec-explore` skill
- **list** → Run `openspec list --json` and display results
- **status** → Run `openspec status --change "<name>" --json` and display results

If no action is provided, show available actions.
If the action is ambiguous, ask for clarification.
