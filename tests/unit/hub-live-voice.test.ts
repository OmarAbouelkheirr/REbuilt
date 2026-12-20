import { describe, expect, it } from 'vitest';
import { replyTone, type ChatMessage } from '../../src/game/assistant/assistantBridge';
import { finishedReplies, type ReplyTracker } from '../../src/game/assistant/live/chatVoice';
import { INPUT_RATE, micLevel, Resampler } from '../../src/game/assistant/live/liveListener';
import { base64ToPcm, liveTokenEndpoint, pcmToBase64 } from '../../src/game/assistant/live/liveSession';
import { speakableReply } from '../../src/game/assistant/live/speakable';

describe('liveTokenEndpoint', () => {
  it('derives the http endpoint from the assistant socket url', () => {
    expect(liveTokenEndpoint('ws://127.0.0.1:8787/ws')).toBe('http://127.0.0.1:8787/api/live-token');
    expect(liveTokenEndpoint('wss://ai.example.dev/ws?x=1')).toBe('https://ai.example.dev/api/live-token');
  });

  it('falls back to the local server on a bad url', () => {
    expect(liveTokenEndpoint('not a url')).toBe('http://127.0.0.1:8787/api/live-token');
  });
});

it('chooses a supportive delivery for setbacks and a clear delivery for spoken questions', () => {
  expect(replyTone('مش فاهم الغلط فين')).toBe('encourage');
  expect(replyTone('Explain this', undefined, true)).toBe('encourage');
  expect(replyTone('اشرح التكرار')).toBe('explain');
  expect(replyTone('Tell me a joke')).toBe('playful');
  expect(replyTone('What now?')).toBe('neutral');
});

describe('PCM helpers', () => {
  it('shows silence, quiet speech and full-scale negative peaks on the mic meter', () => {
    expect(micLevel(Int16Array.of(0, 1))).toBe(0);
    expect(micLevel(Int16Array.of(328))).toBeCloseTo(1 / 3);
    expect(micLevel(Int16Array.of(0, -32768))).toBe(1);
  });

  it('round-trips 16-bit samples through base64', () => {
    const pcm = new Int16Array([0, 1, -1, 32767, -32768, 1234]);
    expect(Array.from(base64ToPcm(pcmToBase64(pcm)))).toEqual(Array.from(pcm));
  });

  it('encodes a view without the rest of its buffer', () => {
    const whole = new Int16Array([9, 9, 5, 6, 9]);
    expect(Array.from(base64ToPcm(pcmToBase64(whole.subarray(2, 4))))).toEqual([5, 6]);
  });
});

describe('Resampler', () => {
  it('turns 48 kHz into 16 kHz with no drift across chunks', () => {
    const r = new Resampler(48000);
    let total = 0;
    for (let i = 0; i < 375; i++) total += r.push(new Float32Array(128).fill(0.5)).length;
    // 375 * 128 samples at 48 kHz = 1 s.
    expect(Math.abs(total - INPUT_RATE)).toBeLessThanOrEqual(1);
  });

  it('keeps 16 kHz input as is and clamps to Int16', () => {
    const r = new Resampler(16000);
    r.push(new Float32Array([0]));
    const out = r.push(new Float32Array([1, -1, 2, -2]));
    expect(Array.from(out)).toEqual([0, 32767, -32768, 32767]);
  });
});

describe('speakableReply', () => {
  it('points at code instead of reading it', () => {
    const text = 'Use a loop:\n```python\nfor i in range(3):\n    move()\n```\nThen run it.';
    expect(speakableReply(text)).toBe('Use a loop: Take a look at the code below. Then run it.');
  });

  it('uses Arabic for an Arabic reply', () => {
    expect(speakableReply('جرب ده:\n```\nmove()\n```')).toContain('بص على الكود اللي تحت.');
  });

  it('drops markdown marks', () => {
    expect(speakableReply('## Tip\n- **Run** the `rover`\n- see [docs](http://x)')).toBe('Tip Run the rover see docs');
  });

  it('caps long replies at a sentence end', () => {
    const long = 'This is a sentence. '.repeat(80);
    const out = speakableReply(long);
    expect(out.length).toBeLessThanOrEqual(700);
    expect(out.endsWith('.')).toBe(true);
  });
});

describe('finishedReplies', () => {
  const on = { hubVoice: true, hubChatVoice: false };
  const user = (id: string): ChatMessage => ({ id, role: 'user', text: 'hi' });
  const reply = (id: string, streaming: boolean, text = 'Hello there'): ChatMessage => ({
    id,
    role: 'assistant',
    text,
    streaming,
  });
  const fresh = (): ReplyTracker => ({ pending: new Map(), nextVoiced: false });

  it('speaks the reply to a spoken question once it finishes', () => {
    const t = fresh();
    t.nextVoiced = true;
    expect(finishedReplies(t, [user('u'), reply('a', true, '')], on)).toEqual([]);
    expect(finishedReplies(t, [user('u'), reply('a', false)], on).map((m) => m.id)).toEqual(['a']);
    // Never twice.
    expect(finishedReplies(t, [user('u'), reply('a', false)], on)).toEqual([]);
  });

  it('keeps typed questions silent unless the player opted in', () => {
    const t = fresh();
    finishedReplies(t, [user('u'), reply('a', true)], on);
    expect(finishedReplies(t, [user('u'), reply('a', false)], on)).toEqual([]);
    const t2 = fresh();
    finishedReplies(t2, [user('u'), reply('a', true)], on);
    expect(finishedReplies(t2, [user('u'), reply('a', false)], { hubVoice: true, hubChatVoice: true })).toHaveLength(1);
  });

  it('never reads old history, errors, or anything with HUB voice off', () => {
    const t = fresh();
    expect(finishedReplies(t, [user('u'), reply('old', false)], { hubVoice: true, hubChatVoice: true })).toEqual([]);
    t.nextVoiced = true;
    finishedReplies(t, [reply('e', true)], on);
    expect(finishedReplies(t, [{ ...reply('e', false), error: true }], on)).toEqual([]);
    t.nextVoiced = true;
    finishedReplies(t, [reply('m', true)], on);
    expect(finishedReplies(t, [reply('m', false)], { hubVoice: false, hubChatVoice: true })).toEqual([]);
  });

  it('marks only the next reply as spoken', () => {
    const t = fresh();
    t.nextVoiced = true;
    finishedReplies(t, [reply('a', true)], on);
    finishedReplies(t, [reply('a', false), reply('b', true)], on);
    expect(finishedReplies(t, [reply('a', false), reply('b', false)], on)).toEqual([]);
  });
});
