# Agent Harnesses & MCP Servers (Antigravity & Cursor)

REBOOT shares one single source of truth for rules, skills, and MCP configuration across Antigravity and Cursor.

| Capability | Antigravity | Cursor |
| --- | --- | --- |
| Kiln workspace brief | `AGENTS.md` (Kiln-managed) | `AGENTS.md` / `CLAUDE.md` (Kiln-managed) |
| Persistent project rules | `.agents/rules/*.md` (inline `.cursor/rules/*.mdc`) | `.cursor/rules/*.mdc` (single source of truth) |
| Custom REBOOT workflow skill | `.agents/skills/reboot-asset-workflow/SKILL.md` | `.agents/skills/reboot-asset-workflow/SKILL.md` |
| Kiln skills | `.agents/skills/kiln-*` (Kiln-managed) | `skills/kiln-*` (Kiln-managed) |
| Workspace MCP servers | `.agents/mcp_config.json` (`kiln_workspace`, `playwright`; `chrome-devtools-mcp` global) | `.cursor/mcp.json` (`kiln_workspace`, `playwright`, `chrome-devtools`) |

## Editing Rules

Edit rule text **only** in `.cursor/rules/*.mdc`. Each `.agents/rules/*.md` file sets the Antigravity trigger (`always_on` or `model_decision`) and inlines the matching `.mdc` file so the two harnesses never drift.

## Verification Discipline

Agents working on REBOOT must:
1. Consult project docs (`docs/tech/TECH_STACK.md`, `docs/tech/ARCHITECTURE.md`, `docs/style/STYLE_GUIDE.md`) and official library documentation rather than guessing APIs.
2. Inspect actual rendered outputs (Kiln GPU renders with `materialFaithful: true`, Asset Previewer via Playwright / Chrome DevTools MCP).
3. Run automated verification (`npm run typecheck`, `npm run lint`, `npm run test`, `npm run pipeline:validate`, `npm run build`) before declaring work complete.

## Portability After Cloning

Run `npm install && npm run kiln:repair` after cloning or moving the repository so local Kiln launchers (`kiln.mjs`, `.agents/mcp_config.json`, `.cursor/mcp.json`) match the current machine's Node path. Keep any local credentials or environment variables out of version control.
