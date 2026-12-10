# REBOOT trailer (Remotion)

Programmatic edit: every cut, title, transition and effect is code, over footage recorded from the real game.

```
cd trailer
npm install
node capture/capture.mjs all        # needs `npm run dev:game` running; writes public/footage/*.mp4
npx remotion studio src/index.ts    # live preview + timeline scrubbing
npx remotion render src/index.ts Trailer out/reboot-trailer.mp4 --concurrency=2 --offthreadvideo-cache-size-in-bytes=600000000
```

- `src/Trailer.tsx` — the timeline (shot order, times, titles). Change a word or a time here and re-render.
- `src/Clip.tsx` — footage + virtual camera (push-in/pan/zoom), colour grade, blur, whip-pan.
- `src/Title.tsx` — kinetic type: word blur-in, letter drop, slam with echo + shake; icon pills.
- `src/Transitions.tsx` — outline text zoom-through (next shot seen through letters), split screen with glowing divider + badge.
- `src/Fx.tsx` — flash, speed lines, RGB-split glitch, light leak, film grain/vignette, counters, shake.
- `capture/shots.mjs` — how each raw shot is recorded (chapter, keys, camera).

Swap in your own recordings by replacing files in `public/footage/` with the same names (1920×1080).
Music: drop `public/music.mp3` and add `<Audio src={staticFile('music.mp3')} />` in `Trailer.tsx`.
Render needs ~4 GB free RAM; close other heavy apps if it fails with "memory allocation".
