import { cpSync, mkdirSync, renameSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { defineConfig, type BuildEnvironmentOptions, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import gameAssets from './src/game/content/gameAssets.json' with { type: 'json' };

/**
 * T7: models under /models/review/ or named wip-* are not yet Game Ready (Gate 2 pending).
 * Prototype game builds may ship them; a release build (REBOOT_RELEASE=1) refuses to.
 */
function unapprovedGameAssets(): string[] {
  const urls = [
    ...Object.values(gameAssets.buildings),
    ...Object.values(gameAssets.props),
    ...Object.values(gameAssets.characters),
    ...Object.values(gameAssets.environment),
    ...Object.values(gameAssets.film),
  ];
  return urls.filter((u) => u.includes('/models/review/') || /\/wip-/.test(u));
}

/** T5: the game build ships only the runtime assets the game uses, not the previewer's review models. */
function copyGameAssets(outDir: string): Plugin {
  return {
    name: 'reboot-copy-game-assets',
    apply: 'build',
    buildStart() {
      const unapproved = unapprovedGameAssets();
      if (unapproved.length === 0) return;
      if (process.env.REBOOT_RELEASE === '1') {
        throw new Error(
          `Release build blocked: ${unapproved.length} game assets are not Game Ready:\n${unapproved.join('\n')}`,
        );
      }
      this.warn(
        `Prototype build: ${unapproved.length} game assets are UNAPPROVED (awaiting Gate 2). Set REBOOT_RELEASE=1 to enforce Game Ready only.`,
      );
    },
    closeBundle() {
      const urls = [
        ...Object.values(gameAssets.buildings),
        ...Object.values(gameAssets.props),
        ...Object.values(gameAssets.characters),
        ...Object.values(gameAssets.environment),
        ...Object.values(gameAssets.film),
      ];
      for (const url of urls) {
        const dest = resolve(outDir, `.${url}`);
        mkdirSync(dirname(dest), { recursive: true });
        cpSync(resolve('public', `.${url}`), dest);
      }
      cpSync(resolve('public', `.${gameAssets.textures}`), resolve(outDir, `.${gameAssets.textures}`), {
        recursive: true,
      });
      // Game builds disable publicDir, so runtime audio and VFX must be copied explicitly.
      cpSync(resolve('public', 'assets', 'audio'), resolve(outDir, 'assets', 'audio'), { recursive: true });
      cpSync(resolve('public', 'assets', 'vfx'), resolve(outDir, 'assets', 'vfx'), { recursive: true });
      // Two public addresses: the landing page at / and the game at /play.
      renameSync(resolve(outDir, 'landing.html'), resolve(outDir, 'index.html'));
      renameSync(resolve(outDir, 'game.html'), resolve(outDir, 'play.html'));
      cpSync(resolve('public', '_headers'), resolve(outDir, '_headers'));
    },
  };
}

export default defineConfig(({ mode }) => {
  const isGame = mode === 'game';
  const manualChunks = (id: string): string | undefined => {
    if (!id.includes('node_modules')) return undefined;
    if (id.includes('three/examples') || id.includes('three\\examples')) return 'vendor-three-addons';
    if (id.includes('/three/') || id.includes('\\three\\')) return 'vendor-three';
    if (id.includes('@react-three')) return 'vendor-r3f';
    if (id.includes('react-dom') || id.includes('/react/') || id.includes('\\react\\')) return 'vendor-react';
    return undefined;
  };
  const build: BuildEnvironmentOptions = isGame
    ? {
        outDir: 'dist-game',
        chunkSizeWarningLimit: 900,
        rollupOptions: {
          input: { game: resolve('game.html'), landing: resolve('landing.html') },
          output: { manualChunks },
        },
      }
    : {
        chunkSizeWarningLimit: 900,
        rollupOptions: {
          input: {
            main: resolve('index.html'),
            game: resolve('game.html'),
            presentation: resolve('presentation.html'),
            landing: resolve('landing.html'),
          },
          output: { manualChunks },
        },
      };
  return {
    plugins: [
      react(),
      {
        name: 'reboot-block-media',
        apply: 'build',
        writeBundle(options) {
          if (options.dir)
            cpSync(resolve('node_modules/blockly/media'), resolve(options.dir, 'blockly-media'), {
              recursive: true,
            });
        },
      },
      ...(isGame ? [copyGameAssets('dist-game')] : []),
    ],
    cacheDir: './.kiln/tmp/vite',
    publicDir: isGame ? false : 'public',
    // Only the real pages are dependency-scan entries. Without this, Vite also scans every HTML file
    // in the tree, including the extension pages inside the presentation's browser profile.
    optimizeDeps: {
      entries: ['index.html', 'game.html', 'presentation.html', 'landing.html'],
    },
    server: {
      port: 5173,
      open: false,
      // The presentation browser keeps its profile in .kiln/tmp. Watching it reloads the page on every profile write.
      watch: { ignored: ['**/.kiln/**'] },
    },
    build,
  };
});
