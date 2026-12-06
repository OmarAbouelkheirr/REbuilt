#!/usr/bin/env node
// Portable MCP launcher for kiln_workspace with zero hardcoded machine paths.
// Resolves workspace root, program store, and local @instruktlabs/kiln runtime dynamically.

import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
process.env.KILN_WORKSPACE = process.env.KILN_WORKSPACE || root;
process.env.KILN_PROGRAM_STORE = process.env.KILN_PROGRAM_STORE || join(root, '.kiln', 'programs');
process.env.KILN_RENDER = process.env.KILN_RENDER || 'auto';
process.env.KILN_RESULT_DETAIL = process.env.KILN_RESULT_DETAIL || 'lean';

const mcpEntry = join(root, 'node_modules', '@instruktlabs', 'kiln', 'dist', 'mcp-server.mjs');
await import(pathToFileURL(mcpEntry).href);
