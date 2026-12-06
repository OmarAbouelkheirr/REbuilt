# REBOOT — Technology Stack

REBOOT uses a lean, practical stack focused on development speed, maintainability, and MVP requirements. Libraries are installed only when they provide immediate value.

## 1. Core Stack (Installed & Active)

| Category | Technology | Package(s) |
| --- | --- | --- |
| Language | TypeScript | `typescript` |
| UI | React + Custom CSS | `react`, `react-dom` |
| Build Tool | Vite | `vite`, `@vitejs/plugin-react` |
| 3D Framework | React Three Fiber | `@react-three/fiber` |
| Rendering | Three.js + Drei | `three`, `@react-three/drei` |
| Graphics | WebGL 2 + GLSL | Built-in + `src/render/outlines.ts` |
| State Management | Zustand | `zustand` |
| Simulation | Independent TypeScript Core | `src/sim/` |
| Asset Production | Kiln | `@instruktlabs/kiln` (+ `sharp` for reference crops) |
| Asset Optimization | glTF Transform + Meshoptimizer | `@gltf-transform/*`, `meshoptimizer` |
| Asset Validation | Khronos glTF Validator | `gltf-validator` |
| Testing | Vitest + Playwright | `vitest`, `@playwright/test` |
| Code Quality | ESLint + Prettier | `eslint`, `typescript-eslint`, `prettier` |
| Version Control | Git + GitHub | Local Git workflow (no CI/CD pipelines) |

## 2. Planned Dependencies (Install Only When Implementing Their System)

Do not pre-install these until their corresponding gameplay system is being implemented:

- **EasyStar.js** — unit navigation and grid pathfinding.
- **Chevrotain** — in-game pseudocode parsing.
- **CodeMirror 6** — in-game programming editor.
- **Three.quarks** — particles and visual effects.
- **Howler.js** — audio playback and bus management.
- **Dexie.js** — local IndexedDB save/load persistence.
- **i18next** — localization.
- **React Three Postprocessing** — postprocessing effects and artistic rendering.

## 3. Optional / Deferred Technologies (Not Installed)

Introduce only when a concrete, measured requirement justifies the added dependency:

- **GSAP** — complex UI timeline animations (prefer CSS transitions first).
- **Graphology** — specialized graph library (prefer plain TypeScript adjacency maps first).
- **React Flow** — node-based visual wiring UI.
- **Leva** — runtime debug control panels.
- **three-mesh-bvh** — direct spatial BVH queries (already used internally by `@react-three/drei`; add directly only if custom BVH raycasting is needed).
- **fast-check** — property-based testing.
- **Zod** — runtime schema validation (prefer straightforward TypeScript validators until save/config complexity justifies it).
- **r3f-perf** — R3F performance HUD.
- **Yuka**, **Recast Navigation JS**, **Rapier**, **Blender MCP**, **KTX2 / Basis Universal**, **Spector.js**, **External LLM providers**.

## 4. MCP Servers (Project-Level)

- **`kiln_workspace`** (`@instruktlabs/kiln`): Procedural 3D authoring, GPU rendering, and project revision management.
- **`playwright`** (`@playwright/mcp`): Browser interaction, screenshots, and gameplay E2E testing.
- **`chrome-devtools-mcp`**: Console, network, rendering, and performance debugging (active globally in Antigravity; configured in `.cursor/mcp.json` for Cursor).
