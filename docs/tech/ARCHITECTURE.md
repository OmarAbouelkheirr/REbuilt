# REBOOT — Project Architecture

REBOOT is structured specifically for this game — lean, readable, and free of premature abstractions or placeholder directories.

## Current Active Layout (`src/`)

```text
src/
├── script/         # REBOOT Script lexer, parser, AST, and interpreter (ZERO React/Three.js imports)
├── sim/            # Independent TypeScript simulation core (ZERO React/Three.js imports)
│                   # FixedTimestepRunner, SimEventBus, SimCommandQueue, pathfinding, core types
├── render/         # Shared rendering utilities used by BOTH Asset Previewer and game:
│                   # camera.ts (isometric auto-framing), gltfLoader.ts (Meshopt),
│                   # lighting.tsx (tokens-driven daylight rig), outlines.ts (charcoal edges)
├── style/          # tokens.json (single source of truth) + typed tokens.ts
├── assets/         # assetManifest.json (generated runtime GLB manifest)
├── world/          # Procedural terrain, placement rules, and settlement layouts
├── game/           # Game entry modules:
│   ├── assistant/  # HUB client bridge, summarizer, profile, proactive hooks, live voice
│   ├── audio/      # SFX, ambience, and pre-generated character voice playback
│   ├── cinematic/  # Opening film and camera runtime
│   ├── content/    # Campaign missions (Ch 1–9), library, work orders, voices, scenario
│   ├── report/     # Learning journal and parent progress report
│   ├── scene/      # 3D scene split into cameras/, city/, effects/, entities/, meshes/
│   ├── sim/        # GameWorld, building defs, AST/fixture grading, work-order runtime
│   └── ui/         # React UI split into concepts/, editors/, fonts/, hud/, kit/, panels/, report/, styles/, terminals/
├── previewer/      # Standalone Isometric 3D Asset Previewer
└── main.tsx        # Entry point
```

The world preview and both provisional settlement layouts share construction checks for slope, road buffers, blocked props, and playable bounds. Footprints add elevation spread and spacing checks.

## Architectural Principles

1. **Build for REBOOT, Not a Generic Engine:** Write direct, readable TypeScript modules tailored to REBOOT's RTS mechanics. Avoid ECS frameworks, generic plugin layers, and empty placeholder directories.
2. **Simulation Isolation:** `src/sim/**` must never import `react`, `react-*`, `three`, or `@react-three/*` (enforced by `eslint.config.js`). `FixedTimestepRunner` separates fixed `20 Hz` simulation ticks from rendering frames.
3. **Shared Previewer & Game Rendering:** Both `src/previewer/` and the future game share `src/render/` and `src/style/tokens.json` so approved assets look identical in-game.
4. **State Discipline:** Use Zustand for UI/session state only; keep per-frame simulation and transform state in TypeScript modules or refs.
5. **Measure Before Optimizing:** Add instancing, spatial partitioning, LOD, or specialized libraries only when real measurements justify them.
6. **Local-Only Architecture:** No backend servers, multiplayer infrastructure, or CI/CD pipelines.
