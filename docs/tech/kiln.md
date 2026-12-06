# Kiln Integration & Technical Notes

REBOOT uses [Kiln](https://github.com/instruktlabs/kiln) (`@instruktlabs/kiln`) installed directly as a local project devDependency in `node_modules/@instruktlabs/kiln`.

## Workspace Setup & Portability

- **Self-contained runtime:** `@instruktlabs/kiln` lives inside `node_modules/` — no external global `kiln-install` directory is required.
- **Portable MCP launcher:** `scripts/kiln-mcp-launcher.mjs` resolves `KILN_WORKSPACE`, `KILN_PROGRAM_STORE`, and the Kiln MCP server entry dynamically relative to the repository root.
- **Moving or cloning the repo:** Run `npm install` followed by `npm run kiln:repair` (`npx --offline --no -- kiln-init . --repair`) so Kiln-generated local launchers (`kiln.mjs`, `.agents/mcp_config.json`, `.cursor/mcp.json`) match the current machine's Node path.
- **Independent Kiln project:** `reboot` (created and updated via `npm run style:sync`). Always pass `projectId: "reboot"` on MCP calls and `--project reboot` on CLI calls.

## Do Not Edit Kiln-Managed Files

Kiln manages and hash-checks:
`AGENTS.md`, `CLAUDE.md`, `START.md`, `kiln.mjs`, `agy.mjs`, `.kiln/AGENTS.md`, `.kiln/START.md`, `.kiln/workspace.json`, `skills/kiln-*`, `.agents/skills/kiln-*`.

## GPU Rendering & Known Limitations

- Kiln defaults to `KILN_RENDER=auto` (starts the local Dawn/WebGPU render service on demand at `http://127.0.0.1:8000`).
- Verify `viewFidelity.materialFaithful: true` in render receipts before judging materials or lighting. If a machine lacks a compatible Vulkan/D3D12 WebGPU adapter or `webgpu` postinstall native binary, Kiln falls back to CPU rasterization (geometry/base-color only); in that case, always perform final material and lighting review in the standalone **REBOOT Asset Previewer** (`npm run preview:app`), which renders with full Three.js WebGL2 + ACESFilmic lighting!
- Kiln limits: 60 s build deadline, 16 MiB GLB cap, 512 MiB Node heap per evaluation.
- Kiln's legacy GLB exporter does not support skinning or morph targets; skinned/rigged character models from external packs can be imported directly via `npm run asset:import-pack` (which preserves skinning and animations end-to-end).
