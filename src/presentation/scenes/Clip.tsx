import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { CLIPS, type Box, type ClipId } from '../clips';
import { at } from './kit';

const url = (id: string, ext: string) => `/presentation/videos/${id}.${ext}`;

/** The part of the 1920×1080 picture that is in view when the box `f` fills it. */
function view(f: Box): Box {
  const k = Math.min(1920 / f.w, 1080 / f.h);
  const w = 1920 / k;
  const h = 1080 / k;
  return {
    x: Math.min(1920 - w, Math.max(0, f.x + f.w / 2 - w / 2)),
    y: Math.min(1080 - h, Math.max(0, f.y + f.h / 2 - h / 2)),
    w,
    h,
  };
}

function zoomTo(f: Box): CSSProperties {
  const v = view(f);
  const k = 1920 / v.w;
  return { transform: `translate(${-v.x * k}px, ${-v.y * k}px) scale(${k})` };
}

/** The whole screen again, small, with the part we moved in on marked: "this is where we are". */
function Mini({ id, box, corner }: { id: ClipId; box: Box; corner: string }) {
  const v = view(box);
  return (
    <div className={`pz-mini is-${corner}`} aria-hidden="true">
      <img src={url(id, 'jpg')} alt="" />
      <i
        style={{
          left: `${(v.x / 1920) * 100}%`,
          top: `${(v.y / 1080) * 100}%`,
          width: `${(v.w / 1920) * 100}%`,
          height: `${(v.h / 1080) * 100}%`,
        }}
      />
    </div>
  );
}

/**
 * Real footage of the game. Plays once and holds its last frame while the presenters talk.
 * Click it to pause; R plays it again.
 */
export function Clip({ id, zoom = true }: { id: ClipId; zoom?: boolean }) {
  const clip = CLIPS[id];
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<'wait' | 'play' | 'none'>('wait');
  const [near, setNear] = useState(false);
  useEffect(() => {
    const v = video.current;
    if (!v || !zoom || !clip.focus) return;
    const tick = () => setNear(v.currentTime >= (clip.focusAt ?? 1.5));
    v.addEventListener('timeupdate', tick);
    return () => v.removeEventListener('timeupdate', tick);
  }, [clip, zoom]);
  return (
    <div className={`pz-clip is-${state}`}>
      <div className="pz-clip-frame" style={near && clip.focus ? zoomTo(clip.focus) : undefined}>
        <img src={url(id, 'jpg')} alt="" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
        <video
          ref={video}
          src={url(id, 'mp4')}
          muted={!clip.sound}
          autoPlay
          playsInline
          preload="auto"
          onPlaying={() => setState('play')}
          onError={() => setState('none')}
          onClick={(e) => {
            const v = e.currentTarget;
            if (v.paused) void v.play();
            else v.pause();
          }}
        />
      </div>
      {near && clip.focus && <Mini id={id} box={clip.focus} corner={clip.mini ?? 'left'} />}
      {state === 'none' && <p className="pz-clip-none">التسجيل ده لسه مش موجود: {id}</p>}
    </div>
  );
}

/** Only one box of the clip, as large as fits in width × height. */
export function Crop({ id, box, width, height }: { id: ClipId; box?: Box; width: number; height: number }) {
  const f = box ?? CLIPS[id].focus ?? { x: 0, y: 0, w: 1920, h: 1080 };
  const k = Math.min(width / f.w, height / f.h);
  return (
    <div className="pz-crop" style={{ width: f.w * k, height: f.h * k }}>
      <div style={{ transform: `scale(${k}) translate(${-f.x}px, ${-f.y}px)`, transformOrigin: '0 0' }}>
        <Clip id={id} zoom={false} />
      </div>
    </div>
  );
}

export interface Part {
  id: ClipId;
  label: string;
  box?: Box;
  /** The line of the recording to read, word for word. Backticks mark code. */
  quote?: string;
  /** What that line shows, in our own words. */
  gist?: string;
}

const coded = (text: string) => text.split('`').map((t, i) => (i % 2 ? <code key={i}>{t}</code> : t));

/** One question, the recorded answers next to each other, and the line that matters in each of them. */
export function Answers({ ask, parts }: { ask: string; parts: Part[] }) {
  return (
    <div className="pz-answers">
      <p className="pz-asked">{coded(ask)}</p>
      {parts.map((p, i) => (
        <figure key={p.id} style={at(0.4 + i * 0.3)}>
          <figcaption>{p.label}</figcaption>
          <Crop id={p.id} box={p.box} width={660} height={350} />
          <blockquote style={at(5.8 + i * 2)}>
            <p>«{coded(p.quote ?? '')}»</p>
            <b>{p.gist}</b>
          </blockquote>
        </figure>
      ))}
    </div>
  );
}

/** Two or three recordings inside the same frame: side by side, or stacked when they are wide. */
export function Group({ parts, stack = false }: { parts: Part[]; stack?: boolean }) {
  const n = parts.length;
  const size = stack ? { width: 1120, height: 750 / n } : { width: 1370 / n, height: 700 };
  return (
    <div className={`pz-group ${stack ? 'is-stack' : ''}`}>
      {parts.map((p, i) => (
        <figure key={p.id} style={at(0.15 + i * 0.3)}>
          <figcaption>{p.label}</figcaption>
          <Crop id={p.id} box={p.box} {...size} />
        </figure>
      ))}
    </div>
  );
}

/** Loads the clips of the next slides ahead of time, so none of them starts with a black frame. */
export function Preload({ ids }: { ids: ClipId[] }) {
  const once = [...new Set(ids)].filter((id) => !CLIPS[id].missing);
  return (
    <div hidden>
      {once.map((id) => (
        <video key={id} src={url(id, 'mp4')} muted preload="auto" />
      ))}
    </div>
  );
}
